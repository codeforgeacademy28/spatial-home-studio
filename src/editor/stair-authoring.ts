import type { StairConnection, StairFlight, StairLanding } from "../domain/building";

/**
 * Split the longest eligible stair flight at a riser boundary and insert an
 * intermediate landing. The split is proportional to riser count, so each
 * resulting run retains the original flight's run-per-riser ratio.
 *
 * This creates a collinear intermediate landing; it does not yet route a
 * switchback or quarter-turn flight.
 */
export function splitLongestStairFlight(stair: StairConnection, fromElevation = 0): Pick<StairConnection, "flights" | "landings"> {
  const flights: readonly StairFlight[] = stair.flights?.length
    ? stair.flights
    : [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
  const candidates = flights
    .map((flight, index) => ({ flight, index, length: Math.hypot(flight.end[0] - flight.start[0], flight.end[1] - flight.start[1]) }))
    .filter(item => item.flight.riserCount >= 2 && Number.isFinite(item.length) && item.length > 1e-6)
    .sort((a, b) => b.length - a.length || a.index - b.index);
  const candidate = candidates[0];
  if (!candidate) throw new Error("No stair flight has enough risers to split; each flight needs at least two risers.");

  const { flight, index, length } = candidate;
  const firstRisers = Math.floor(flight.riserCount / 2);
  const secondRisers = flight.riserCount - firstRisers;
  const fraction = firstRisers / flight.riserCount;
  const center = [
    Number((flight.start[0] + (flight.end[0] - flight.start[0]) * fraction).toFixed(10)),
    Number((flight.start[1] + (flight.end[1] - flight.start[1]) * fraction).toFixed(10)),
  ] as const;
  const first: StairFlight = { ...flight, end: center, riserCount: firstRisers };
  const second: StairFlight = { ...flight, start: center, riserCount: secondRisers };
  const firstRun = length * fraction;
  const secondRun = length * (1 - fraction);
  if (firstRun + 1e-7 < first.riserCount * flight.treadDepth || secondRun + 1e-7 < second.riserCount * flight.treadDepth) {
    throw new Error("The selected flight does not have enough run for two valid flights at its current tread depth.");
  }

  const precedingRisers = flights.slice(0, index).reduce((sum, item) => sum + item.riserCount, 0);
  const precedingRise = flights.slice(0, index).reduce((sum, item) => sum + item.riserCount * item.riserHeight, 0);
  const landing: StairLanding = {
    center,
    width: stair.width + 0.1,
    depth: stair.width + 0.1,
    elevation: fromElevation + precedingRise + firstRisers * flight.riserHeight,
    riserIndex: precedingRisers + firstRisers,
  };
  const nextFlights = [...flights.slice(0, index), first, second, ...flights.slice(index + 1)];
  const nextLandings = [...(stair.landings ?? []), landing].sort((a, b) => a.riserIndex - b.riserIndex);
  return { flights: nextFlights, landings: nextLandings };
}


/**
 * Rotate the flight immediately after an intermediate landing by a quarter
 * turn. The landing remains fixed; both endpoints rotate around its centre,
 * preserving flight length, riser count and tread/run ratio.
 *
 * The opening remains a conservative axis-aligned rectangle. It is expanded
 * to contain all rotated flight footprints and landing rectangles; this is
 * not an exact polygonal slab subtraction.
 */
export function turnStairFlightAtLanding(
  stair: StairConnection,
  riserIndex: number,
  direction: "left" | "right",
): Pick<StairConnection, "flights" | "landings" | "openingBounds"> {
  const flights: readonly StairFlight[] = stair.flights?.length
    ? stair.flights
    : [{ start: stair.start, end: stair.end, riserCount: stair.riserCount, treadDepth: stair.treadDepth, riserHeight: stair.riserHeight }];
  let cumulative = 0;
  const landing = (stair.landings ?? []).find(item => item.riserIndex === riserIndex);
  if (!landing) throw new Error(`No intermediate landing exists at riser ${riserIndex}.`);
  const flightIndex = flights.findIndex(flight => {
    cumulative += flight.riserCount;
    return cumulative === riserIndex;
  });
  if (flightIndex < 0 || flightIndex >= flights.length - 1) throw new Error("The selected landing has no outgoing flight to turn.");
  const angle = direction === "left" ? Math.PI / 2 : -Math.PI / 2;
  const rotate = (point: readonly [number, number]): [number, number] => {
    const dx = point[0] - landing.center[0], dz = point[1] - landing.center[1];
    return [
      Number((landing.center[0] + dx * Math.cos(angle) - dz * Math.sin(angle)).toFixed(10)),
      Number((landing.center[1] + dx * Math.sin(angle) + dz * Math.cos(angle)).toFixed(10)),
    ];
  };
  const outgoing = flights[flightIndex + 1];
  const nextFlight: StairFlight = { ...outgoing, start: rotate(outgoing.start), end: rotate(outgoing.end) };
  const nextFlights = flights.map((flight, index) => index === flightIndex + 1 ? nextFlight : { ...flight });
  const points: [number, number][] = [];
  for (const flight of nextFlights) {
    const dx = flight.end[0] - flight.start[0], dz = flight.end[1] - flight.start[1];
    const length = Math.hypot(dx, dz);
    if (length <= 1e-9) throw new Error("Cannot calculate the turned stair footprint for a degenerate flight.");
    const px = -dz / length * stair.width / 2, pz = dx / length * stair.width / 2;
    points.push(
      [flight.start[0] + px, flight.start[1] + pz], [flight.start[0] - px, flight.start[1] - pz],
      [flight.end[0] + px, flight.end[1] + pz], [flight.end[0] - px, flight.end[1] - pz],
    );
  }
  for (const item of stair.landings ?? []) {
    points.push(
      [item.center[0] - item.width / 2, item.center[1] - item.depth / 2],
      [item.center[0] + item.width / 2, item.center[1] + item.depth / 2],
    );
  }
  const xs = points.map(point => point[0]), zs = points.map(point => point[1]);
  const [oldMinX, oldMinZ, oldMaxX, oldMaxZ] = stair.openingBounds;
  return {
    flights: nextFlights,
    landings: (stair.landings ?? []).map(item => ({ ...item, center: [...item.center] as [number, number] })),
    openingBounds: [
      Math.min(oldMinX, ...xs), Math.min(oldMinZ, ...zs),
      Math.max(oldMaxX, ...xs), Math.max(oldMaxZ, ...zs),
    ],
  };
}

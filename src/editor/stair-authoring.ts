import type { StairConnection, StairFlight, StairLanding } from "../domain/building";

/**
 * Split the longest eligible stair flight at a riser boundary and insert an
 * intermediate landing. The split is proportional to riser count, so each
 * resulting run retains the original flight's run-per-riser ratio.
 *
 * This creates a collinear intermediate landing; it does not yet route a
 * switchback or quarter-turn flight.
 */
export function splitLongestStairFlight(stair: StairConnection): Pick<StairConnection, "flights" | "landings"> {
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
  const minRun = Math.max(first.riserCount, second.riserCount) * flight.treadDepth;
  const firstRun = length * fraction;
  const secondRun = length * (1 - fraction);
  if (firstRun + 1e-7 < first.riserCount * flight.treadDepth || secondRun + 1e-7 < second.riserCount * flight.treadDepth) {
    throw new Error("The selected flight does not have enough run for two valid flights at its current tread depth.");
  }

  const precedingRisers = flights.slice(0, index).reduce((sum, item) => sum + item.riserCount, 0);
  const landing: StairLanding = {
    center,
    width: stair.width + 0.1,
    depth: stair.width + 0.1,
    elevation: (stair.flights?.[0]?.riserHeight ?? stair.riserHeight) * 0 + precedingRisers * stair.riserHeight + firstRisers * flight.riserHeight,
    riserIndex: precedingRisers + firstRisers,
  };
  const nextFlights = [...flights.slice(0, index), first, second, ...flights.slice(index + 1)];
  const nextLandings = [...(stair.landings ?? []), landing].sort((a, b) => a.riserIndex - b.riserIndex);
  return { flights: nextFlights, landings: nextLandings };
}

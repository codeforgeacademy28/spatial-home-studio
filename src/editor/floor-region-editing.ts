import type { RoomBoundaryRegion } from "../domain/building";

export type FloorRegionRing = RoomBoundaryRegion["outer"];

/**
 * Returns a detached, immutable region collection with one additional
 * disconnected floor island. Geometry validation is deliberately delegated
 * to the canonical building edit command before the result is committed.
 */
export function appendFloorRegion(
  regions: readonly RoomBoundaryRegion[],
  outer: FloorRegionRing,
): RoomBoundaryRegion[] {
  return [
    ...cloneFloorRegions(regions),
    { outer: cloneRing(outer), holes: [] },
  ];
}

/**
 * Adds a courtyard/void ring to an existing floor region. The caller must
 * provide the intended parent explicitly; containment is never guessed.
 */
export function appendFloorRegionHole(
  regions: readonly RoomBoundaryRegion[],
  regionIndex: number,
  hole: FloorRegionRing,
): RoomBoundaryRegion[] {
  assertRegionIndex(regions, regionIndex);
  return regions.map((region, index) => index === regionIndex
    ? { ...cloneRegion(region), holes: [...region.holes.map(cloneRing), cloneRing(hole)] }
    : cloneRegion(region));
}

/** Removes a specific hole without changing any other region or ring. */
export function removeFloorRegionHole(
  regions: readonly RoomBoundaryRegion[],
  regionIndex: number,
  holeIndex: number,
): RoomBoundaryRegion[] {
  assertRegionIndex(regions, regionIndex);
  const region = regions[regionIndex];
  if (!Number.isInteger(holeIndex) || holeIndex < 0 || holeIndex >= region.holes.length) {
    throw new RangeError(`Unknown floor hole index: ${holeIndex}`);
  }
  return regions.map((item, index) => index === regionIndex
    ? { ...cloneRegion(item), holes: item.holes.filter((_, current) => current !== holeIndex).map(cloneRing) }
    : cloneRegion(item));
}

/** Removes one disconnected floor region by its explicit index. */
export function removeFloorRegion(
  regions: readonly RoomBoundaryRegion[],
  regionIndex: number,
): RoomBoundaryRegion[] {
  assertRegionIndex(regions, regionIndex);
  return regions.filter((_, index) => index !== regionIndex).map(cloneRegion);
}

function assertRegionIndex(regions: readonly RoomBoundaryRegion[], index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= regions.length) {
    throw new RangeError(`Unknown floor region index: ${index}`);
  }
}

function cloneRing(ring: FloorRegionRing): FloorRegionRing {
  return ring.map(([x, z]) => [x, z] as const);
}

function cloneRegion(region: RoomBoundaryRegion): RoomBoundaryRegion {
  return { outer: cloneRing(region.outer), holes: region.holes.map(cloneRing) };
}

function cloneFloorRegions(regions: readonly RoomBoundaryRegion[]): RoomBoundaryRegion[] {
  return regions.map(cloneRegion);
}

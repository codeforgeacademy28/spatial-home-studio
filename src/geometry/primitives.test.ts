import { describe, expect, it } from "vitest";
import {
  classifySegmentIntersection,
  distancePointToSegment,
  pointInRing,
  pointOnSegment,
  signedRingArea,
  validateSimpleRing,
  type Point2,
} from "./primitives";

const tol = { linear: 1e-8, area: 1e-10 };
const p = (x: number, y: number): Point2 => ({ x, y });

describe("deterministic planar geometry primitives", () => {
  it("computes signed area and respects winding", () => {
    const ccw = [p(0, 0), p(4, 0), p(4, 3), p(0, 3)];
    expect(signedRingArea(ccw)).toBe(12);
    expect(signedRingArea([...ccw].reverse())).toBe(-12);
  });

  it("classifies proper crossings, endpoint touches and collinear overlaps", () => {
    expect(classifySegmentIntersection(
      { a: p(0, 0), b: p(4, 4) },
      { a: p(0, 4), b: p(4, 0) }, tol,
    )).toBe("cross");
    expect(classifySegmentIntersection(
      { a: p(0, 0), b: p(2, 0) },
      { a: p(2, 0), b: p(3, 1) }, tol,
    )).toBe("touch");
    expect(classifySegmentIntersection(
      { a: p(0, 0), b: p(4, 0) },
      { a: p(2, 0), b: p(6, 0) }, tol,
    )).toBe("overlap");
  });

  it("accepts a simple rectangular room boundary", () => {
    const result = validateSimpleRing([p(0, 0), p(5, 0), p(5, 4), p(0, 4)], tol);
    expect(result.valid).toBe(true);
    expect(result.signedArea).toBe(20);
    expect(result.errors).toEqual([]);
  });

  it("rejects a bow-tie self-intersecting ring", () => {
    const result = validateSimpleRing([p(0, 0), p(4, 4), p(0, 4), p(4, 0)], tol);
    expect(result.valid).toBe(false);
    expect(result.errors.some(error => error.includes("intersect"))).toBe(true);
  });

  it("rejects repeated adjacent vertices and near-zero area", () => {
    const result = validateSimpleRing([p(0, 0), p(0, 0), p(2, 0)], tol);
    expect(result.valid).toBe(false);
    expect(result.errors.some(error => error.includes("degenerate"))).toBe(true);
  });

  it("distinguishes inside, outside and boundary points", () => {
    const ring = [p(0, 0), p(5, 0), p(5, 5), p(0, 5)];
    expect(pointInRing(p(2, 2), ring, tol)).toBe("inside");
    expect(pointInRing(p(8, 2), ring, tol)).toBe("outside");
    expect(pointInRing(p(5, 2), ring, tol)).toBe("boundary");
  });

  it("rejects degenerate segments instead of guessing", () => {
    expect(() => classifySegmentIntersection(
      { a: p(1, 1), b: p(1, 1) },
      { a: p(0, 0), b: p(2, 2) }, tol,
    )).toThrow(/degenerate segment/);
  });
  it("preserves signed area and ring classification at large translated coordinates", () => {
    const offset = 1_000_000_000;
    const translated = [
      p(offset, -offset), p(offset + 4, -offset),
      p(offset + 4, -offset + 3), p(offset, -offset + 3),
    ];
    expect(signedRingArea(translated)).toBe(12);
    expect(signedRingArea([...translated].reverse())).toBe(-12);
    expect(validateSimpleRing(translated, tol)).toMatchObject({
      valid: true, signedArea: 12, errors: [],
    });
    expect(pointInRing(p(offset + 2, -offset + 1), translated, tol)).toBe("inside");
    expect(pointInRing(p(offset + 5, -offset + 1), translated, tol)).toBe("outside");
  });

});


describe("dimensionally consistent segment tolerances", () => {
  it("applies linear tolerance as a perpendicular distance on long segments", () => {
    const longEdge = { a: p(0, 0), b: p(10, 0) };
    expect(pointOnSegment(longEdge.a, longEdge.b, p(5, 5e-9), tol)).toBe(true);
    expect(pointOnSegment(longEdge.a, longEdge.b, p(5, 2e-8), tol)).toBe(false);
    expect(classifySegmentIntersection(longEdge, { a: p(5, 5e-9), b: p(5, 1) }, tol)).toBe("touch");
    expect(classifySegmentIntersection(longEdge, { a: p(5, 2e-8), b: p(5, 1) }, tol)).toBe("none");
  });

  it("uses the same physical boundary tolerance for point-in-ring classification", () => {
    const ring = [p(0, 0), p(10, 0), p(10, 5), p(0, 5)];
    expect(pointInRing(p(5, 5e-9), ring, tol)).toBe("boundary");
    expect(pointInRing(p(5, 2e-8), ring, tol)).toBe("inside");
  });

  it("rejects invalid tolerances when the shared point predicate is called directly", () => {
    expect(() => pointOnSegment(p(0, 0), p(1, 0), p(0.5, 0), { linear: -1, area: 0 }))
      .toThrow(/finite and non-negative/);
  });
});


describe("Euclidean finite-segment tolerance", () => {
  it("uses circular endpoint caps instead of a coordinate-wise expanded box", () => {
    const diagonal = { a: p(0, 0), b: p(10, 10) };
    const within = p(-0.6e-8, -0.6e-8);
    const beyond = p(-0.8e-8, -0.8e-8);

    expect(distancePointToSegment(within, diagonal)).toBeLessThan(tol.linear);
    expect(pointOnSegment(diagonal.a, diagonal.b, within, tol)).toBe(true);
    expect(distancePointToSegment(beyond, diagonal)).toBeGreaterThan(tol.linear);
    expect(pointOnSegment(diagonal.a, diagonal.b, beyond, tol)).toBe(false);
  });

  it("uses Euclidean distance for a degenerate segment endpoint", () => {
    expect(pointOnSegment(p(0, 0), p(0, 0), p(0.6e-8, 0.6e-8), tol)).toBe(true);
    expect(pointOnSegment(p(0, 0), p(0, 0), p(0.8e-8, 0.8e-8), tol)).toBe(false);
  });

  it("does not classify a point outside a diagonal ring corner as boundary", () => {
    const ring = [p(0, 0), p(10, 0), p(10, 10), p(0, 10)];
    expect(pointInRing(p(-0.6e-8, -0.6e-8), ring, tol)).toBe("boundary");
    expect(pointInRing(p(-0.8e-8, -0.8e-8), ring, tol)).toBe("outside");
  });

  it("does not classify a diagonal endpoint near-miss as a segment touch", () => {
    const host = { a: p(0, 0), b: p(10, 10) };
    expect(classifySegmentIntersection(
      host,
      { a: p(-0.6e-8, -0.6e-8), b: p(-0.6e-8, -1) },
      tol,
    )).toBe("touch");
    expect(classifySegmentIntersection(
      host,
      { a: p(-0.8e-8, -0.8e-8), b: p(-0.8e-8, -1) },
      tol,
    )).toBe("none");
  });
});

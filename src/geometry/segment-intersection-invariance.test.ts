import { describe, expect, it } from "vitest";
import { classifySegmentIntersection, type Segment2 } from "./primitives";

const tolerance = { linear: 1e-8, area: 1e-10 };
const point = (x: number, y: number) => ({ x, y });
const reverse = (segment: Segment2): Segment2 => ({ a: segment.b, b: segment.a });

const variants = (first: Segment2, second: Segment2) => [
  [first, second],
  [reverse(first), second],
  [first, reverse(second)],
  [reverse(first), reverse(second)],
  [second, first],
  [reverse(second), first],
  [second, reverse(first)],
  [reverse(second), reverse(first)],
] as const;

describe("segment relation permutation invariance", () => {
  const cases: { name: string; first: Segment2; second: Segment2; expected: string }[] = [
    {
      name: "proper transverse crossing",
      first: { a: point(0, 0), b: point(4, 4) },
      second: { a: point(0, 4), b: point(4, 0) },
      expected: "cross",
    },
    {
      name: "endpoint-only contact",
      first: { a: point(0, 0), b: point(2, 0) },
      second: { a: point(2, 0), b: point(3, 1) },
      expected: "touch",
    },
    {
      name: "collinear partial overlap",
      first: { a: point(0, 0), b: point(4, 0) },
      second: { a: point(2, 0), b: point(6, 0) },
      expected: "overlap",
    },
    {
      name: "one collinear segment contained in another",
      first: { a: point(0, 0), b: point(8, 0) },
      second: { a: point(2, 0), b: point(5, 0) },
      expected: "overlap",
    },
    {
      name: "parallel near miss beyond tolerance",
      first: { a: point(0, 0), b: point(8, 0) },
      second: { a: point(2, 2e-8), b: point(6, 2e-8) },
      expected: "none",
    },
  ];

  for (const fixture of cases) {
    it(`keeps ${fixture.name} invariant under endpoint and argument permutations`, () => {
      for (const [first, second] of variants(fixture.first, fixture.second)) {
        expect(classifySegmentIntersection(first, second, tolerance)).toBe(fixture.expected);
      }
    });
  }

  it("keeps tolerance-band contact distinct from a beyond-tolerance near miss", () => {
    const host = { a: point(0, 0), b: point(10, 0) };
    const within = { a: point(3, 0.5e-8), b: point(7, 0.5e-8) };
    const beyond = { a: point(3, 2e-8), b: point(7, 2e-8) };
    expect(classifySegmentIntersection(host, within, tolerance)).not.toBe("none");
    expect(classifySegmentIntersection(host, beyond, tolerance)).toBe("none");
    expect(classifySegmentIntersection(within, host, tolerance)).toBe(
      classifySegmentIntersection(host, within, tolerance),
    );
  });
});

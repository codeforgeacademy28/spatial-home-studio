import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateOpeningSchedule, openingScheduleToCsv } from "./opening-quantities";

describe("deterministic hosted opening schedule", () => {
  it("schedules authored doors and windows with stable geometric totals", () => {
    const schedule = calculateOpeningSchedule(demoBuilding);
    expect(schedule.rows).toEqual([...schedule.rows].sort((a, b) => a.storeyId.localeCompare(b.storeyId) || a.kind.localeCompare(b.kind) || a.openingId.localeCompare(b.openingId)));
    expect(schedule.totals.doorCount).toBe(demoBuilding.openings.filter(item => item.kind === "door").length);
    expect(schedule.totals.windowCount).toBe(demoBuilding.openings.filter(item => item.kind === "window").length);
    expect(schedule.totals.totalAreaM2).toBeCloseTo(schedule.rows.reduce((sum, row) => sum + row.widthM * row.heightM, 0));
    expect(schedule.rows.every(row => row.headHeightM === row.sillHeightM + row.heightM)).toBe(true);
  });

  it("rejects missing hosts, duplicate IDs and openings outside host wall limits", () => {
    const missingHost = { ...demoBuilding, openings: [{ ...demoBuilding.openings[0], hostWallId: "missing" }] };
    expect(() => calculateOpeningSchedule(missingHost)).toThrow(/missing host wall/);
    const duplicate = { ...demoBuilding, openings: [demoBuilding.openings[0], { ...demoBuilding.openings[0] }] };
    expect(() => calculateOpeningSchedule(duplicate)).toThrow(/duplicated/);
    const outOfBounds = { ...demoBuilding, openings: [{ ...demoBuilding.openings[0], offset: 99 }] };
    expect(() => calculateOpeningSchedule(outOfBounds)).toThrow(/exceeds its host wall/);
  });

  it("exports stable escaped CSV and discloses geometric area basis", () => {
    const openings = demoBuilding.openings.map((item, index) => index === 0 ? { ...item, id: 'front,"door"' } : item);
    const schedule = calculateOpeningSchedule({ ...demoBuilding, openings });
    const csv = openingScheduleToCsv(schedule);
    expect(csv).toContain('"front,""door"""');
    expect(csv).toContain("authored-hosted-opening-rectangle");
    expect(csv).toContain("TOTALS");
    expect(csv).toContain("PRELIMINARY_NOT_VALIDATED");
    expect(csv).toContain("PRELIMINARY_NOT_FOR_CONSTRUCTION");
    expect(csv).toContain("not construction-certified");
    expect(csv).toContain("GEOMETRY_DISCLAIMER");
    const reversedInput = calculateOpeningSchedule({ ...demoBuilding, openings: [...openings].reverse() });
    expect(openingScheduleToCsv(reversedInput)).toBe(csv);
  });
});

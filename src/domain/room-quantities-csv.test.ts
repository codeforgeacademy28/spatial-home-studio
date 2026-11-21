import { describe, expect, it } from "vitest";
import { demoBuilding } from "./building";
import { calculateRoomAreaSchedule } from "./room-quantities";
import { roomAreaScheduleToCsv } from "./room-quantities-csv";

describe("room area schedule CSV", () => {
  it("exports stable headers, rows, totals and area-basis disclosure", () => {
    const csv = roomAreaScheduleToCsv(calculateRoomAreaSchedule(demoBuilding));
    expect(csv).toContain("REPORT STATUS,PRELIMINARY_NOT_VALIDATED");
    expect(csv).toContain("REPORT LABEL,PRELIMINARY_NOT_FOR_CONSTRUCTION");
    expect(csv).toContain("ENGINEERING DISCLAIMER");
    expect(csv).toContain("GEOMETRY DISCLAIMER");
    expect(csv).toContain("Room ID,Room,Storey ID,Regions,Courtyard holes,Net floor area (m²),Boundary perimeter (m)");
    expect(csv).toContain("g-room-east,Ground east room,ground,1,0,40.000,26.000");
    expect(csv).toContain("TOTAL,All rooms,,4,0,128.000,92.000");
    expect(csv).toContain("AREA BASIS,Authored plan polygons; outer areas minus courtyard holes");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("quotes commas, quotes and newlines in room names", () => {
    const schedule = calculateRoomAreaSchedule({
      levels: demoBuilding.levels.slice(0, 1),
      rooms: [{ id: "r", levelId: "ground", name: 'Kitchen, "north"\nwing', boundary: [[0, 0], [2, 0], [2, 2], [0, 2]] }],
    });
    expect(roomAreaScheduleToCsv(schedule)).toContain('"Kitchen, ""north""\nwing"');
  });
});

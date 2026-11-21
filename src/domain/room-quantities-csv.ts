import type { RoomAreaSchedule } from "./room-quantities";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Serialize a geometric room-area schedule as stable UTF-8-compatible CSV text. */
export function roomAreaScheduleToCsv(schedule: RoomAreaSchedule): string {
  const lines = [
    ["REPORT STATUS", ENGINEERING_STATUS],
    ["REPORT LABEL", "PRELIMINARY_NOT_FOR_CONSTRUCTION"],
    ["ENGINEERING DISCLAIMER", ENGINEERING_DISCLAIMER],
    ["GEOMETRY DISCLAIMER", GEOMETRY_DISCLAIMER],
    [],
    ["Room ID", "Room", "Storey ID", "Regions", "Courtyard holes", "Net floor area (m²)", "Boundary perimeter (m)"],
    ...schedule.rows.map(row => [
      row.roomId, row.roomName, row.levelId, row.regionCount, row.holeCount,
      row.floorArea.toFixed(3), row.boundaryPerimeter.toFixed(3),
    ]),
    [],
    ["TOTAL", "All rooms", "", schedule.totals.regionCount, schedule.totals.holeCount,
      schedule.totals.floorArea.toFixed(3), schedule.totals.boundaryPerimeter.toFixed(3)],
    ["AREA BASIS", "Authored plan polygons; outer areas minus courtyard holes", "", "", "", "", ""],
  ];
  return lines.map(line => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

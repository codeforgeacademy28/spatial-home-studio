import type { BuildingModel } from "./building";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";

export interface OpeningScheduleRow {
  openingId: string;
  kind: "door" | "window";
  storeyId: string;
  hostWallId: string;
  widthM: number;
  heightM: number;
  sillHeightM: number;
  headHeightM: number;
  areaM2: number;
}

export interface OpeningSchedule {
  units: "m";
  areaUnits: "m²";
  basis: "authored-hosted-opening-rectangle";
  rows: readonly OpeningScheduleRow[];
  totals: {
    doorCount: number;
    windowCount: number;
    doorAreaM2: number;
    windowAreaM2: number;
    totalAreaM2: number;
  };
}

/** Create a deterministic hosted door/window schedule from authored model geometry. */
export function calculateOpeningSchedule(building: BuildingModel): OpeningSchedule {
  const walls = new Map(building.walls.map(wall => [wall.id, wall]));
  const ids = new Set<string>();
  const rows = building.openings.map(opening => {
    if (!opening.id.trim() || ids.has(opening.id)) throw new Error(`Opening ID is empty or duplicated: ${opening.id}`);
    ids.add(opening.id);
    const wall = walls.get(opening.hostWallId);
    if (!wall) throw new Error(`Opening ${opening.id} references missing host wall ${opening.hostWallId}`);
    const wallLength = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]);
    const values = [opening.offset, opening.width, opening.sillHeight, opening.height, wallLength, wall.height];
    if (!values.every(Number.isFinite) || opening.offset < 0 || opening.width <= 0 || opening.sillHeight < 0 || opening.height <= 0 ||
        opening.offset + opening.width > wallLength + 1e-8 || opening.sillHeight + opening.height > wall.height + 1e-8) {
      throw new Error(`Opening ${opening.id} has invalid dimensions or exceeds its host wall`);
    }
    const areaM2 = opening.width * opening.height;
    return {
      openingId: opening.id,
      kind: opening.kind,
      storeyId: wall.levelId,
      hostWallId: wall.id,
      widthM: opening.width,
      heightM: opening.height,
      sillHeightM: opening.sillHeight,
      headHeightM: opening.sillHeight + opening.height,
      areaM2,
    };
  }).sort((a, b) => a.storeyId.localeCompare(b.storeyId) || a.kind.localeCompare(b.kind) || a.openingId.localeCompare(b.openingId));
  const doors = rows.filter(row => row.kind === "door");
  const windows = rows.filter(row => row.kind === "window");
  const sum = (items: readonly OpeningScheduleRow[]) => items.reduce((total, row) => total + row.areaM2, 0);
  return {
    units: "m",
    areaUnits: "m²",
    basis: "authored-hosted-opening-rectangle",
    rows,
    totals: {
      doorCount: doors.length,
      windowCount: windows.length,
      doorAreaM2: sum(doors),
      windowAreaM2: sum(windows),
      totalAreaM2: sum(rows),
    },
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Stable, locale-independent CSV with the geometric schedule basis disclosed. */
export function openingScheduleToCsv(schedule: OpeningSchedule): string {
  const header = ["opening_id", "kind", "storey_id", "host_wall_id", "width_m", "height_m", "sill_height_m", "head_height_m", "opening_area_m2", "area_basis"];
  const rows = [
    ["REPORT_STATUS", ENGINEERING_STATUS].map(csvCell).join(","),
    ["REPORT_LABEL", "PRELIMINARY_NOT_FOR_CONSTRUCTION"].map(csvCell).join(","),
    ["ENGINEERING_DISCLAIMER", ENGINEERING_DISCLAIMER].map(csvCell).join(","),
    ["GEOMETRY_DISCLAIMER", GEOMETRY_DISCLAIMER].map(csvCell).join(","),
    ...schedule.rows.map(row => [
    row.openingId, row.kind, row.storeyId, row.hostWallId,
    row.widthM.toFixed(3), row.heightM.toFixed(3), row.sillHeightM.toFixed(3),
    row.headHeightM.toFixed(3), row.areaM2.toFixed(3), schedule.basis,
  ].map(csvCell).join(","))];
  rows.push(["TOTALS", "", "", "", "", "", "", "", schedule.totals.totalAreaM2.toFixed(3), schedule.basis].map(csvCell).join(","));
  rows.push(["DOORS", schedule.totals.doorCount, "", "", "", "", "", "", schedule.totals.doorAreaM2.toFixed(3), schedule.basis].map(csvCell).join(","));
  rows.push(["WINDOWS", schedule.totals.windowCount, "", "", "", "", "", "", schedule.totals.windowAreaM2.toFixed(3), schedule.basis].map(csvCell).join(","));
  return [header.map(csvCell).join(","), ...rows].join("\n");
}

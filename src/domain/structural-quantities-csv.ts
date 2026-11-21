import type { StructuralQuantitySchedule } from "./structural-model";

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Stable metric CSV for preliminary structural prism volumes; this is not a certified BOQ. */
export function structuralQuantityScheduleToCsv(schedule: StructuralQuantitySchedule): string {
  const lines = [
    ["element_id", "element_kind", "level_id", "geometric_volume_m3"].join(","),
    ...schedule.rows.map(row => [
      escapeCsv(row.elementId),
      escapeCsv(row.kind),
      escapeCsv(row.levelId),
      row.volume.toFixed(3),
    ].join(",")),
    ["TOTAL", "all", "", schedule.totals.volume.toFixed(3)].join(","),
  ];
  return lines.join("\r\n") + "\r\n";
}

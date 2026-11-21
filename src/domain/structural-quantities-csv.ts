import type { StructuralQuantitySchedule } from "./structural-model";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Stable metric CSV for primitive prism volumes and explicitly assigned material
 * density estimates. Missing material mass is blank and excluded from knownMassKg;
 * this is not a complete or certified BOQ.
 */
export function structuralQuantityScheduleToCsv(schedule: StructuralQuantitySchedule): string {
  const lines = [
    ["report_status", ENGINEERING_STATUS],
    ["report_label", "PRELIMINARY_NOT_FOR_CONSTRUCTION"],
    ["report_label", "PRELIMINARY_NOT_FOR_CONSTRUCTION"],
    ["engineering_disclaimer", ENGINEERING_DISCLAIMER],
    ["geometry_disclaimer", GEOMETRY_DISCLAIMER],
    ["element_id", "element_kind", "level_id", "geometric_volume_m3", "material_id", "density_kg_m3", "estimated_mass_kg"].join(","),
    ...schedule.rows.map(row => [
      escapeCsv(row.elementId),
      escapeCsv(row.kind),
      escapeCsv(row.levelId),
      row.volume.toFixed(3),
      row.materialId === null ? "" : escapeCsv(row.materialId),
      row.densityKgPerM3 === null ? "" : row.densityKgPerM3.toFixed(3),
      row.massKg === null ? "" : row.massKg.toFixed(3),
    ].join(",")),
    ["TOTAL", "all", "", schedule.totals.volume.toFixed(3), "", "", schedule.totals.knownMassKg.toFixed(3)].join(","),
    ["UNASSIGNED_MATERIAL", "", "", "", "", "", String(schedule.totals.elementsWithoutMaterial)].join(","),
  ];
  return lines.join("\r\n") + "\r\n";
}

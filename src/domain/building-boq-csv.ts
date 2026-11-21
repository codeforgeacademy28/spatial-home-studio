import type { BuildingBoq } from "./building-systems";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS, GEOMETRY_DISCLAIMER } from "./engineering-status";

function csvCell(value: string): string {
  const first = value[0];
  const negativeNumber = first === "-" && Number.isFinite(Number(value));
  const formulaLeading = first === "=" || first === "+" || first === "@" || first === "\t" || first === "\r";
  const safe = formulaLeading || (first === "-" && !negativeNumber) ? "'" + value : value;
  const needsQuotes = safe.includes('"') || safe.includes(",") || safe.includes("\r") || safe.includes("\n");
  return needsQuotes ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Auditable preliminary BOQ CSV. Every line retains basis, source IDs and rate provenance. */
export function buildingBoqToCsv(boq: BuildingBoq): string {
  const rows = [
    ["report_status", ENGINEERING_STATUS],
    ["report_label", "PRELIMINARY_NOT_FOR_CONSTRUCTION"],
    ["engineering_disclaimer", ENGINEERING_DISCLAIMER],
    ["geometry_disclaimer", GEOMETRY_DISCLAIMER],
    ["currency", boq.currency],
    ["priced_subtotal", String(boq.pricedSubtotal)],
    ["unpriced_line_count", String(boq.unpricedLineCount)],
    [],
    ["item_id", "discipline", "item", "unit", "quantity", "measurement_basis", "source_element_ids", "material_id", "rate_per_unit", "currency", "amount", "rate_source", "pricing_status", "engineering_status"],
    ...boq.lines.map(line => [
      line.id, line.discipline, line.item, line.unit, String(line.quantity), line.basis,
      line.sourceElementIds.join(";"), line.materialId ?? "", line.ratePerUnit === null ? "" : String(line.ratePerUnit),
      boq.currency, line.amount === null ? "" : String(line.amount), line.rateSource ?? "",
      line.amount === null ? "UNPRICED" : "PRICED_WITH_SOURCED_RATE", "PRELIMINARY_NOT_VALIDATED",
    ]),
    [],
    ["exclusions"],
    ...boq.exclusions.map(exclusion => [exclusion]),
  ];
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

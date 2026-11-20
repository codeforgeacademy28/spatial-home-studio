import type { BuildingBoq } from "./building-systems";

function csvCell(value: string): string {
  // Prefix spreadsheet formula-leading text to prevent CSV formula injection.
  const safe = /^[=+@\\t\\r]/.test(value) || (value.startsWith("-") && !/^-?\\d+(?:\\.\\d+)?$/.test(value))
    ? "'" + value : value;
  return /[",\\r\\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Auditable preliminary BOQ CSV. Every line retains basis, source IDs and rate provenance. */
export function buildingBoqToCsv(boq: BuildingBoq): string {
  const rows = [
    ["report_status", "PRELIMINARY_NOT_FOR_CONSTRUCTION"],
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

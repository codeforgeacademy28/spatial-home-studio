export type DxfImportedEntity =
  | { kind: "line"; layer: string; start: readonly [number, number]; end: readonly [number, number] }
  | { kind: "line3d"; layer: string; start: readonly [number, number, number]; end: readonly [number, number, number] }
  | { kind: "polyline"; layer: string; closed: boolean; points: readonly (readonly [number, number])[] };

export interface DxfImportResult {
  version: string;
  units: "m";
  sourceBuildingId?: string;
  entities: readonly DxfImportedEntity[];
  warnings: readonly string[];
}

interface Pair { code: number; value: string }

function pairsFrom(source: string): Pair[] {
  if (!source || source.length > 50_000_000) throw new Error("DXF input is empty or exceeds 50 MB");
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (lines.length % 2) throw new Error("DXF group-code stream must contain code/value pairs");
  return lines.reduce<Pair[]>((all, _, i) => {
    if (i % 2) return all;
    const text = lines[i].trim();
    if (!/^-?\d+$/.test(text)) throw new Error("Invalid DXF group code at line " + (i + 1));
    const code = Number(text);
    if (!Number.isSafeInteger(code) || code < 0 || code > 1071) throw new Error("Unsupported DXF group code " + text);
    all.push({ code, value: lines[i + 1].trim() });
    return all;
  }, []);
}

function single(fields: readonly Pair[], code: number, label: string): string {
  const found = fields.filter(item => item.code === code);
  if (found.length !== 1) throw new Error("DXF " + label + " must occur exactly once");
  return found[0].value;
}

function finite(value: string, label: string): number {
  const result = Number(value);
  if (!Number.isFinite(result)) throw new Error("DXF " + label + " must be finite");
  return result;
}

/** Strict metric AC1015 subset reader. Unsupported entities fail closed. */
export function parseMetricDxf(source: string, maxCoordinateMagnitudeM = 1e9): DxfImportResult {
  if (!Number.isFinite(maxCoordinateMagnitudeM) || maxCoordinateMagnitudeM <= 0) throw new Error("Coordinate limit must be positive and finite");
  const input = pairsFrom(source);
  const sections: { name: string; fields: Pair[] }[] = [];
  let active: { name: string; fields: Pair[] } | undefined;
  for (let i = 0; i < input.length; i++) {
    const item = input[i];
    if (item.code === 0 && item.value === "SECTION") {
      if (active || input[i + 1]?.code !== 2) throw new Error("Invalid DXF SECTION framing");
      active = { name: input[++i].value, fields: [] };
      sections.push(active);
    } else if (item.code === 0 && item.value === "ENDSEC") {
      if (!active) throw new Error("DXF ENDSEC without SECTION");
      active = undefined;
    } else if (active) active.fields.push(item);
  }
  if (active) throw new Error("DXF section is not terminated");
  const header = sections.find(section => section.name === "HEADER");
  const entitiesSection = sections.find(section => section.name === "ENTITIES");
  if (!header || !entitiesSection) throw new Error("DXF must contain HEADER and ENTITIES sections");
  let version: string | undefined;
  let units: string | undefined;
  for (let i = 0; i < header.fields.length; i++) {
    const item = header.fields[i];
    if (item.code === 9 && item.value === "$ACADVER") version = header.fields[i + 1]?.value;
    if (item.code === 9 && item.value === "$INSUNITS") {
      if (units !== undefined) throw new Error("DXF $INSUNITS is duplicated");
      const next = header.fields[i + 1];
      if (next?.code !== 70) throw new Error("DXF $INSUNITS must use group code 70");
      units = next.value;
    }
  }
  if (version !== "AC1015") throw new Error("DXF version must be AC1015");
  if (units !== "6") throw new Error("DXF $INSUNITS must explicitly declare metres (6)");
  const provenance = input.filter(item => item.code === 999).map(item => item.value);
  const sourceIdLine = provenance.find(value => value.startsWith("Source building ID: "));
  const sourceBuildingId = sourceIdLine?.slice("Source building ID: ".length);
  const entities: DxfImportedEntity[] = [];
  const fields = entitiesSection.fields;
  for (let i = 0; i < fields.length;) {
    if (fields[i].code === 999) { i++; continue; }
    if (fields[i].code !== 0) throw new Error("Unexpected data between DXF entities");
    const type = fields[i++].value;
    const start = i;
    while (i < fields.length && fields[i].code !== 0) i++;
    const entity = fields.slice(start, i);
    const layer = single(entity, 8, type + " layer");
    const coord = (code: number, label: string) => {
      const value = finite(single(entity, code, label), label);
      if (Math.abs(value) > maxCoordinateMagnitudeM) throw new Error("DXF " + label + " exceeds coordinate limit");
      return value;
    };
    if (type === "LINE") {
      const a2: [number, number] = [coord(10, "LINE start X"), coord(20, "LINE start Y")];
      const b2: [number, number] = [coord(11, "LINE end X"), coord(21, "LINE end Y")];
      const optionalZ = (code: number, label: string) => {
        const matches = entity.filter(item => item.code === code);
        if (matches.length > 1) throw new Error("DXF " + label + " must occur at most once");
        if (!matches.length) return 0;
        const value = finite(matches[0].value, label);
        if (Math.abs(value) > maxCoordinateMagnitudeM) throw new Error("DXF " + label + " exceeds coordinate limit");
        return value;
      };
      const z1 = optionalZ(30, "LINE start Z"), z2 = optionalZ(31, "LINE end Z");
      if (Math.hypot(b2[0] - a2[0], b2[1] - a2[1], z2 - z1) <= 1e-12) throw new Error("DXF LINE must have non-zero length");
      if (z1 === 0 && z2 === 0) entities.push({ kind: "line", layer, start: a2, end: b2 });
      else entities.push({ kind: "line3d", layer, start: [a2[0], a2[1], z1], end: [b2[0], b2[1], z2] });
    } else if (type === "LWPOLYLINE") {
      const count = Number(single(entity, 90, "polyline vertex count"));
      const flags = Number(single(entity, 70, "polyline flags"));
      if (!Number.isInteger(count) || count < 2 || count > 1_000_000) throw new Error("Invalid DXF polyline vertex count");
      if (!Number.isInteger(flags) || (flags & ~1) !== 0) throw new Error("Unsupported DXF polyline flags");
      const points: [number, number][] = [];
      for (let j = 0; j < entity.length; j++) if (entity[j].code === 10) {
        if (entity[j + 1]?.code !== 20) throw new Error("DXF polyline vertex is missing Y");
        points.push([finite(entity[j].value, "polyline X"), finite(entity[j + 1].value, "polyline Y")]);
        if (Math.abs(points.at(-1)![0]) > maxCoordinateMagnitudeM || Math.abs(points.at(-1)![1]) > maxCoordinateMagnitudeM) throw new Error("DXF polyline coordinate exceeds limit");
      }
      if (points.length !== count) throw new Error("DXF polyline vertex count does not match coordinates");
      if ((flags & 1) && count < 3) throw new Error("Closed DXF polyline requires at least three vertices");
      entities.push({ kind: "polyline", layer, closed: (flags & 1) === 1, points });
    } else throw new Error("Unsupported DXF entity type: " + type + "; import aborted to prevent data loss");
  }
  return { version, units: "m", ...(sourceBuildingId ? { sourceBuildingId } : {}), entities,
    warnings: ["Imported geometry does not guarantee BIM semantics or persistent element identity.", "LINE and LWPOLYLINE geometry is preserved, including non-zero LINE elevations; no IFC/BIM semantics are reconstructed."] };
}

export function compareDxfGeometry(expected: readonly DxfImportedEntity[], actual: readonly DxfImportedEntity[], toleranceM = 1e-6) {
  if (!Number.isFinite(toleranceM) || toleranceM < 0) throw new Error("Comparison tolerance must be finite and non-negative");
  const issues: string[] = [];
  if (expected.length !== actual.length) issues.push("Entity count differs");
  const remaining = [...actual];
  let maximumCoordinateErrorM = 0;
  for (const source of expected) {
    const index = remaining.findIndex(candidate => candidate.kind === source.kind && candidate.layer === source.layer &&
      (source.kind === "line" || source.kind === "line3d" ||
        (candidate.kind === "polyline" && candidate.closed === source.closed && candidate.points.length === source.points.length)));
    if (index < 0) { issues.push("Missing matching entity on layer " + source.layer); continue; }
    const candidate = remaining.splice(index, 1)[0];
    const a = source.kind === "line" || source.kind === "line3d" ? [source.start, source.end] : source.points;
    const b = candidate.kind === "line" || candidate.kind === "line3d" ? [candidate.start, candidate.end] : candidate.points;
    if (a.length !== b.length) { issues.push("Vertex count differs on layer " + source.layer); continue; }
    const dimensions = source.kind === "line3d" ? 3 : 2;
    for (let j = 0; j < a.length; j++) for (let axis = 0; axis < dimensions; axis++) maximumCoordinateErrorM = Math.max(maximumCoordinateErrorM, Math.abs(a[j][axis] - b[j][axis]));
  }
  if (remaining.length) issues.push("Unexpected DXF entities remain");
  if (maximumCoordinateErrorM > toleranceM) issues.push("Coordinate error exceeds tolerance");
  return { equal: issues.length === 0, maximumCoordinateErrorM, issues };
}

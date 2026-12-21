export const octaves = [125, 250, 500, 1000, 2000, 4000] as const;
export type Spectrum = readonly [number, number, number, number, number, number];
export const speechBands = [500, 1000, 2000, 4000] as const;
// Design weights for averaging speech-band metrics, not standardized STI weights.
export const weights = [0.15, 0.25, 0.35, 0.25] as const;
export type Band = 0 | 1 | 2 | 3;

function base(name: string, alpha: Spectrum, reference = "Planning assumption") {
  return { name, alpha, reference };
}

// Reference keys from https://github.com/LCAV/pyroomacoustics/blob/master/pyroomacoustics/data/materials.json
// Use only 125–4000 Hz. Verify actual construction and mounting before use.
export const surfaces = {
  treated: base(
    "Treated ceiling (effective)",
    [0.25, 0.45, 0.65, 0.65, 0.65, 0.65],
    "Ceiling-only reference scenario",
  ),
  concrete: base("Bare concrete / plaster", [0.02, 0.03, 0.05, 0.05, 0.05, 0.05]),
  brick: base("Painted brick", [0.01, 0.01, 0.02, 0.02, 0.03, 0.04]),
  tile: base("Ceramic tile", [0.01, 0.01, 0.01, 0.02, 0.02, 0.02]),
  single: base("Single glazing", [0.08, 0.04, 0.03, 0.03, 0.02, 0.02], "glass_3mm"),
  double: base("Double glazing", [0.1, 0.07, 0.05, 0.03, 0.02, 0.02], "double_glazing_10mm"),
  woodDoor: base("Solid wood door", [0.14, 0.1, 0.06, 0.08, 0.1, 0.1], "wooden_door"),
  carpet: base(
    "Thin carpet on concrete",
    [0.02, 0.04, 0.08, 0.2, 0.35, 0.4],
    "Thin carpet, cemented to concrete",
  ),
  hardwood: base("Hardwood floor", [0.15, 0.11, 0.1, 0.07, 0.06, 0.07]),
  board: base("Whiteboard / blackboard", [0.03, 0.03, 0.03, 0.04, 0.04, 0.05]),
};
export type Surface = keyof typeof surfaces;

// All DIY coefficients and USD/m² prices are editable planning assumptions.
// A replacement covers the base. 'none' always inherits the local substrate.
function panel(name: string, usd: number, alpha: Spectrum) {
  return { ...base(name, alpha), usd };
}
export const treatments = {
  none: { name: "Leave bare", usd: 0, alpha: null },
  pet_felt_12mm: panel("12 mm PET felt", 6, [0.03, 0.06, 0.15, 0.35, 0.62, 0.75]),
  pet_felt_24mm: panel("24 mm polyester board", 11, [0.06, 0.15, 0.38, 0.68, 0.85, 0.9]),
  diy_mineral_wool_50mm: panel(
    "50 mm fabric-wrapped timber-frame mineral wool",
    16,
    [0.17, 0.5, 0.85, 0.95, 0.95, 0.93],
  ),
  thick_curtain: panel("Heavy pleated curtain", 8, [0.07, 0.18, 0.38, 0.53, 0.63, 0.65]),
  ceiling_cloud: panel("Suspended mineral wool cloud", 22, [0.38, 0.72, 0.92, 0.95, 0.95, 0.93]),
};
export type Treatment = keyof typeof treatments;
export type Prices = Record<Treatment, number>;
export const defaultPrices = Object.fromEntries(
  Object.entries(treatments).map(([key, value]) => [key, value.usd]),
) as Prices;

// Equivalent area per seated student (m² Sabins), approximate ranges from
// the project brief, pending independent validation. Excludes desks.
export const studentArea = {
  light: [0.25, 0.32, 0.4, 0.45],
  winter: [0.35, 0.42, 0.5, 0.55],
} as const;

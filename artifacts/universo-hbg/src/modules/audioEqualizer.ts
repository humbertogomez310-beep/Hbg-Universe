export const EQ_BANDS = [
  "60Hz",
  "170Hz",
  "310Hz",
  "600Hz",
  "1kHz",
  "3kHz",
  "6kHz",
  "12kHz",
  "14kHz",
  "16kHz",
] as const;

export const EQ_FREQUENCIES = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000] as const;

export type EqualizerBand = (typeof EQ_BANDS)[number];
export type EqualizerFilterType = "lowshelf" | "peaking" | "highshelf";

export interface EqualizerFilterConfiguration {
  band: EqualizerBand;
  frequency: number;
  type: EqualizerFilterType;
  q: number;
}

const MIN_VALUE = 0;
const MAX_VALUE = 100;
const FLAT_VALUE = 50;
const MAX_GAIN_DB = 12;

export function normalizeEqualizerValues(input: unknown): Record<EqualizerBand, number> {
  const source = typeof input === "object" && input !== null && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};

  return Object.fromEntries(EQ_BANDS.map((band) => {
    const value = source[band];
    const normalized = typeof value === "number" && Number.isFinite(value)
      ? Math.max(MIN_VALUE, Math.min(MAX_VALUE, value))
      : FLAT_VALUE;
    return [band, normalized];
  })) as Record<EqualizerBand, number>;
}

export function equalizerValueToGainDb(value: number): number {
  const safeValue = Number.isFinite(value)
    ? Math.max(MIN_VALUE, Math.min(MAX_VALUE, value))
    : FLAT_VALUE;
  return ((safeValue - FLAT_VALUE) / FLAT_VALUE) * MAX_GAIN_DB;
}

export function getEqualizerFilterConfiguration(index: number): EqualizerFilterConfiguration {
  if (!Number.isInteger(index) || index < 0 || index >= EQ_BANDS.length) {
    throw new RangeError("Equalizer band index is out of range");
  }

  const type: EqualizerFilterType = index === 0
    ? "lowshelf"
    : index === EQ_BANDS.length - 1
      ? "highshelf"
      : "peaking";

  return {
    band: EQ_BANDS[index],
    frequency: EQ_FREQUENCIES[index],
    type,
    q: type === "peaking" ? 1 : 0.7,
  };
}

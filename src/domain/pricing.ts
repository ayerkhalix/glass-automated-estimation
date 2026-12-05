import type { Pricing } from "./model";

export const maximumPrice = 100_000_000_000;

export function validCents(value: number | undefined): value is number {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= maximumPrice;
}

export function halfUp(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) throw new RangeError("Rounding denominator must be positive.");
  const positive = numerator >= 0n;
  const magnitude = positive ? numerator : -numerator;
  const rounded = (magnitude * 2n + denominator) / (denominator * 2n);
  const result = Number(rounded) * (positive ? 1 : -1);
  if (!Number.isSafeInteger(result)) throw new RangeError("Price exceeds the supported precision.");
  return result;
}

export function percentOf(base: number, percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 1000) return 0;
  const [significand, exponent = "0"] = String(percent).split("e");
  const [whole, decimals = ""] = significand.split(".");
  const coefficient = BigInt(whole + decimals);
  const scale = decimals.length + 2 - Number(exponent);
  return halfUp(BigInt(base) * coefficient, 10n ** BigInt(scale));
}

export function priceBreakdown(base: number, pricing: Pricing) {
  const contingency = percentOf(base, pricing.contingency);
  const fabrication = percentOf(base, pricing.fabrication);
  const markup = percentOf(base, pricing.markup);
  return { base, contingency, fabrication, markup, subtotal: base + contingency + fabrication + markup };
}

export function allocate(total: number, weights: bigint[]): number[] {
  const sum = weights.reduce((result, weight) => result + weight, 0n);
  if (!sum) return weights.map(() => 0);
  let used = 0;
  let cumulative = 0n;
  return weights.map(weight => {
    cumulative += weight;
    const threshold = halfUp(BigInt(total) * cumulative, sum);
    const share = threshold - used;
    used = threshold;
    return share;
  });
}

import { exchangeRates } from './config';

export const MOCK_ASSET_DECIMALS: Record<'MOCK_USDT' | 'MOCK_ETH', number> = {
  MOCK_USDT: 2,
  MOCK_ETH: 6,
};

export type MockAsset = keyof typeof MOCK_ASSET_DECIMALS;

function powerOfTen(decimals: number): bigint {
  return 10n ** BigInt(decimals);
}

/**
 * Converts a whole number of tokens into integer minor units of the asset.
 *
 * The division floors on purpose: the service must never credit more asset than
 * the rate allows, and integer maths keeps the value exact. The minimum
 * conversion guard in the service stops a floor of zero from creating dust.
 */
export function tokensToMinorUnits(tokens: number, asset: MockAsset, rate = exchangeRates[asset]): number {
  const decimals = MOCK_ASSET_DECIMALS[asset];
  const minor = (BigInt(tokens) * powerOfTen(decimals)) / BigInt(rate);
  return Number(minor);
}

/** Formats integer minor units as a fixed place decimal string. */
export function formatMinorUnits(minor: number, asset: MockAsset): string {
  const decimals = MOCK_ASSET_DECIMALS[asset];
  const negative = minor < 0;
  const digits = String(Math.abs(minor)).padStart(decimals + 1, '0');
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals);
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function displayAsset(minor: number, asset: MockAsset): string {
  return `${formatMinorUnits(minor, asset)} ${asset}`;
}

/** Parses a fixed place decimal string back into integer minor units. */
export function minorUnitsFromString(value: string, asset: MockAsset): number {
  const decimals = MOCK_ASSET_DECIMALS[asset];
  const [whole, fraction = ''] = value.split('.');
  const padded = `${whole}${fraction.padEnd(decimals, '0').slice(0, decimals)}`;
  return Number(padded);
}

/** Token values are always integers; this only exists to make the rule explicit. */
export function isTokenAmount(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

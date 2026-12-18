// Decimal-safe money helpers. All money maths in the backend uses decimal.js,
// never floating point. Values are converted to strings at the SQL boundary.
import { Decimal } from 'decimal.js';

export const D = Decimal.clone({ precision: 30, rounding: Decimal.ROUND_HALF_UP });

export type MoneyInput = string | number | Decimal;

export function dec(value: MoneyInput): Decimal {
  return new D(value ?? 0);
}

/** Round to 2 decimals (paise) and return a fixed string, e.g. "1234.50". */
export function money(value: MoneyInput): string {
  return dec(value).toDecimalPlaces(2).toFixed(2);
}

/** Round to 2 decimals and return a JS number for JSON responses. */
export function moneyNum(value: MoneyInput): number {
  return Number(money(value));
}

export function sumMoney(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>((total, value) => total.plus(dec(value)), new D(0));
}

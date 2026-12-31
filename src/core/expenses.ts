import {
  currencyDigits,
  parseAmount,
  splitByWeight,
} from "./money";
import type { Rows } from "./rows";
import { isIsoDate } from "./trips";

export type SplitMode = "equal" | "shares" | "exact";

/**
 * Accepts locale comma decimals (e.g. "12,50" -> "12.50") while stripping
 * thousands separators (e.g. "1,200.50" or "1,000" -> "1200.50" / "1000").
 */
export function normalizeAmountText(text: string, digits: number): string {
  const compact = text.replace(/\s+/g, "");
  if (!compact) return "";
  if (compact.includes(",") && !compact.includes(".")) {
    const singleComma = /^(\d*),(\d+)$/.exec(compact);
    if (singleComma && digits > 0 && singleComma[2].length <= digits) {
      return `${singleComma[1]}.${singleComma[2]}`;
    }
  }
  return compact.replace(/,/g, "");
}

export function parsePositiveAmountInput(
  text: string,
  digits: number,
): number | null {
  return parseAmount(normalizeAmountText(text, digits), digits);
}

export function formatMinor(minor: number, currency: string): string {
  const digits = currencyDigits(currency);
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const divisor = 10 ** digits;
  const formatted = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(abs / divisor);
  return `${sign}${formatted}`;
}

export function minorToInput(minor: number, digits: number): string {
  const abs = Math.abs(Math.trunc(minor));
  if (digits === 0) return String(abs);
  const str = String(abs).padStart(digits + 1, "0");
  const whole = str.slice(0, str.length - digits);
  const frac = str.slice(str.length - digits);
  return `${whole}.${frac}`;
}

/** Parses non-negative amount input; empty string becomes 0. Returns null when invalid. */
export function parseNonNegativeAmount(
  text: string,
  digits: number,
): number | null {
  const cleaned = normalizeAmountText(text, digits);
  if (cleaned === "") return 0;
  if (/^0(?:\.0*)?$/.test(cleaned)) return 0;
  return parseAmount(cleaned, digits);
}

export function computeEqualSplit(
  amountMinor: number,
  selectedIds: string[],
): Record<string, number> {
  if (amountMinor <= 0 || selectedIds.length === 0) return {};
  const weights: Record<string, number> = {};
  for (const id of selectedIds) weights[id] = 1;
  return splitByWeight(amountMinor, weights);
}

export function computeSharesSplit(
  amountMinor: number,
  sharesById: Record<string, number>,
): Record<string, number> {
  if (amountMinor <= 0) return {};
  const weights: Record<string, number> = {};
  for (const [id, share] of Object.entries(sharesById)) {
    if (Number.isInteger(share) && share > 0) weights[id] = share;
  }
  return splitByWeight(amountMinor, weights);
}

export function computeExactSplit(
  amountMinor: number,
  exactTextById: Record<string, string>,
  digits: number,
): {
  split: Record<string, number>;
  leftMinor: number;
  invalidIds: string[];
} {
  const split: Record<string, number> = {};
  const invalidIds: string[] = [];
  let sum = 0;

  for (const [id, text] of Object.entries(exactTextById)) {
    const val = parseNonNegativeAmount(text, digits);
    if (val === null) {
      invalidIds.push(id);
    } else {
      if (val > 0) split[id] = val;
      sum += val;
    }
  }

  return {
    split,
    leftMinor: amountMinor - sum,
    invalidIds,
  };
}

export type ExpenseFormInput = {
  title: string;
  amountText: string;
  spentOn: string;
  paidBy: string;
  splitMode: SplitMode;
  equalSelectedIds: string[];
  sharesById: Record<string, number>;
  exactTextById: Record<string, string>;
};

export type ExpenseValidationResult = {
  ok: boolean;
  amountMinor: number | null;
  split: Record<string, number>;
  leftMinor: number;
  errors: Partial<
    Record<"amount" | "title" | "spentOn" | "paidBy" | "split", string>
  >;
};

export function validateExpenseForm(
  input: ExpenseFormInput,
  currency: string,
): ExpenseValidationResult {
  const digits = currencyDigits(currency);
  const errors: ExpenseValidationResult["errors"] = {};

  const amountMinor = parsePositiveAmountInput(input.amountText, digits);
  if (amountMinor === null) {
    errors.amount =
      digits === 0
        ? "Enter a whole number amount greater than 0."
        : `Enter an amount with up to ${digits} decimal places.`;
  }

  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    errors.title = "Enter a title for this expense.";
  } else if (trimmedTitle.length > 80) {
    errors.title = "Title must be 80 characters or fewer.";
  }

  if (!isIsoDate(input.spentOn)) {
    errors.spentOn = "Choose a valid date.";
  }

  if (!input.paidBy) {
    errors.paidBy = "Choose who paid.";
  }

  const target = amountMinor ?? 0;
  let split: Record<string, number> = {};
  let leftMinor = 0;

  if (input.splitMode === "equal") {
    split = computeEqualSplit(target, input.equalSelectedIds);
    if (input.equalSelectedIds.length === 0) {
      errors.split = "Select at least one person to split with.";
    }
  } else if (input.splitMode === "shares") {
    split = computeSharesSplit(target, input.sharesById);
    const totalShares = Object.values(input.sharesById).reduce(
      (s, v) => s + (Number.isInteger(v) && v > 0 ? v : 0),
      0,
    );
    if (totalShares === 0) {
      errors.split = "Give at least one person 1 or more shares.";
    }
  } else {
    const exact = computeExactSplit(target, input.exactTextById, digits);
    split = exact.split;
    leftMinor = exact.leftMinor;
    if (exact.invalidIds.length > 0) {
      errors.split = "Enter valid amounts for every person.";
    } else if (amountMinor !== null && exact.leftMinor !== 0) {
      errors.split =
        exact.leftMinor > 0
          ? `${formatMinor(exact.leftMinor, currency)} left to assign.`
          : `${formatMinor(-exact.leftMinor, currency)} over the total.`;
    }
  }

  if (
    !errors.split &&
    amountMinor !== null &&
    Object.values(split).reduce((a, b) => a + b, 0) !== amountMinor
  ) {
    errors.split = "Split must add up to the total amount.";
  }

  return {
    ok: Object.keys(errors).length === 0,
    amountMinor,
    split,
    leftMinor,
    errors,
  };
}

export function tripExpenseTotal(expenses: Rows["expenses"][]): number {
  let total = 0;
  for (const e of expenses) {
    if (!e.deleted_at && e.kind === "expense") total += e.amount;
  }
  return total;
}

export function balanceSentence(
  balanceMinor: number,
  currency: string,
): { text: string; tone: "good" | "danger" | "neutral" } {
  if (balanceMinor > 0) {
    return {
      text: `You get back ${formatMinor(balanceMinor, currency)}`,
      tone: "good",
    };
  }
  if (balanceMinor < 0) {
    return {
      text: `You owe ${formatMinor(-balanceMinor, currency)}`,
      tone: "danger",
    };
  }
  return { text: "Settled up", tone: "neutral" };
}

export function groupExpenses(expenses: Rows["expenses"][]): {
  expenseGroups: { date: string; items: Rows["expenses"][] }[];
  payments: Rows["expenses"][];
} {
  const byDate = new Map<string, Rows["expenses"][]>();
  const payments: Rows["expenses"][] = [];

  for (const item of expenses) {
    if (item.deleted_at) continue;
    if (item.kind === "payment") {
      payments.push(item);
      continue;
    }
    const bucket = byDate.get(item.spent_on);
    if (bucket) bucket.push(item);
    else byDate.set(item.spent_on, [item]);
  }

  const dates = [...byDate.keys()].sort((a, b) => b.localeCompare(a));
  const expenseGroups = dates.map((date) => ({
    date,
    items: (byDate.get(date) ?? []).sort((a, b) =>
      a.title.localeCompare(b.title),
    ),
  }));
  payments.sort(
    (a, b) =>
      b.spent_on.localeCompare(a.spent_on) || a.title.localeCompare(b.title),
  );

  return { expenseGroups, payments };
}

export function expensesUsingPerson(
  expenses: Rows["expenses"][],
  personId: string,
): Rows["expenses"][] {
  return expenses.filter(
    (e) =>
      !e.deleted_at &&
      (e.paid_by === personId ||
        Object.prototype.hasOwnProperty.call(e.split, personId)),
  );
}

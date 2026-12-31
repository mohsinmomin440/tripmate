import type { Rows } from "./rows";

/** Digits after the decimal point: INR 2, JPY 0, KWD 3. */
export function currencyDigits(currency: string): number {
  return (
    new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

/** "1,250.5" becomes 125050. Null when it is not a valid positive amount. */
export function parseAmount(text: string, digits: number): number | null {
  const match = /^(\d{1,12})(?:\.(\d*))?$/.exec(text.replace(/[,\s]/g, ""));
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return null;
  const value = Number(match[1] + fraction.padEnd(digits, "0"));
  return value > 0 && value <= 1_000_000_000_000 ? value : null;
}

/** Splits by weight and loses nothing: leftover units go to the largest remainders. */
export function splitByWeight(
  amount: number,
  weights: Record<string, number>,
): Record<string, number> {
  const ids = Object.keys(weights)
    .filter((id) => weights[id] > 0)
    .sort();
  const total = ids.reduce((sum, id) => sum + weights[id], 0);
  if (total === 0) return {};
  // BigInt, because amount x weight can pass the safe integer limit.
  const parts = ids.map((id) => {
    const product = BigInt(amount) * BigInt(weights[id]);
    return {
      id,
      share: Number(product / BigInt(total)),
      rest: Number(product % BigInt(total)),
    };
  });
  let left = amount - parts.reduce((sum, part) => sum + part.share, 0);
  parts.sort((a, b) => b.rest - a.rest || (a.id < b.id ? -1 : 1));
  for (const part of parts)
    if (left > 0) {
      part.share += 1;
      left -= 1;
    }
  return Object.fromEntries(parts.map((part) => [part.id, part.share]));
}

type Expense = Pick<
  Rows["expenses"],
  "amount" | "paid_by" | "split" | "deleted_at"
>;

/** Positive: the person gets money back. Negative: the person owes. */
export function balances(expenses: Expense[]): Record<string, number> {
  const result: Record<string, number> = {};
  const add = (id: string, value: number) => {
    result[id] = (result[id] ?? 0) + value;
  };
  for (const expense of expenses) {
    if (expense.deleted_at) continue;
    add(expense.paid_by, expense.amount);
    for (const [id, share] of Object.entries(expense.split)) add(id, -share);
  }
  return result;
}

export type Transfer = { from: string; to: string; amount: number };

/** At most (people - 1) transfers. Short, but not always the shortest possible. */
export function settle(balance: Record<string, number>): Transfer[] {
  const open = Object.entries(balance).filter(([, value]) => value !== 0);
  const transfers: Transfer[] = [];
  while (open.length > 1) {
    open.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    const debtor = open[0];
    const creditor = open[open.length - 1];
    const amount = Math.min(-debtor[1], creditor[1]);
    if (amount <= 0) break; // Balances that do not add up to zero.
    transfers.push({ from: debtor[0], to: creditor[0], amount });
    debtor[1] += amount;
    creditor[1] -= amount;
    for (const entry of [debtor, creditor]) {
      if (entry[1] === 0) open.splice(open.indexOf(entry), 1);
    }
  }
  return transfers;
}

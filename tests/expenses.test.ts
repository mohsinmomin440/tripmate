import { describe, expect, it } from "vitest";
import {
  balanceSentence,
  computeEqualSplit,
  computeExactSplit,
  computeSharesSplit,
  expensesUsingPerson,
  formatMinor,
  groupExpenses,
  minorToInput,
  normalizeAmountText,
  parsePositiveAmountInput,
  tripExpenseTotal,
  validateExpenseForm,
} from "../src/core/expenses";
import { balances, settle } from "../src/core/money";
import type { Rows } from "../src/core/rows";

const TRIP = "11111111-1111-4111-8111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("expenses core", () => {
  it("formats INR, JPY, and KWD minor units accurately", () => {
    expect(formatMinor(125050, "INR")).toBe("₹1,250.50");
    expect(formatMinor(500, "JPY")).toBe("¥500");
    expect(formatMinor(1500, "KWD")).toBe("KWD\u00a01.500");
    expect(minorToInput(125050, 2)).toBe("1250.50");
    expect(minorToInput(500, 0)).toBe("500");
    expect(minorToInput(1500, 3)).toBe("1.500");
  });

  it("splits ₹100 equally among 3 and balances add up to zero", () => {
    const split = computeEqualSplit(10000, [A, B, C]);
    expect(split).toEqual({ [A]: 3334, [B]: 3333, [C]: 3333 });
    expect(Object.values(split).reduce((x, y) => x + y, 0)).toBe(10000);

    const list: Rows["expenses"][] = [
      {
        id: "11111111-0000-4000-8000-000000000001",
        trip_id: TRIP,
        kind: "expense",
        title: "Dinner",
        amount: 10000,
        paid_by: A,
        split,
        spent_on: "2027-01-10",
        deleted_at: null,
      },
    ];
    const bal = balances(list);
    expect(Object.values(bal).reduce((x, y) => x + y, 0)).toBe(0);
    expect(bal).toEqual({ [A]: 6666, [B]: -3333, [C]: -3333 });

    const transfers = settle(bal);
    expect(transfers).toHaveLength(2);
    const afterPayments = balances([
      ...list,
      ...transfers.map((t, i) => ({
        id: `11111111-0000-4000-8000-00000000001${i}`,
        trip_id: TRIP,
        kind: "payment" as const,
        title: "Pay",
        amount: t.amount,
        paid_by: t.from,
        split: { [t.to]: t.amount },
        spent_on: "2027-01-10",
        deleted_at: null,
      })),
    ]);
    expect(Object.values(afterPayments).every((v) => v === 0)).toBe(true);
  });

  it("validates shares and exact splits with remaining balance", () => {
    expect(computeSharesSplit(900, { [A]: 2, [B]: 1, [C]: 0 })).toEqual({
      [A]: 600,
      [B]: 300,
    });

    const exact = computeExactSplit(10000, { [A]: "60", [B]: "25.5" }, 2);
    expect(exact.leftMinor).toBe(1450);
    expect(exact.split).toEqual({ [A]: 6000, [B]: 2550 });

    const badExact = validateExpenseForm(
      {
        title: "Taxi",
        amountText: "100",
        spentOn: "2027-01-10",
        paidBy: A,
        splitMode: "exact",
        equalSelectedIds: [],
        sharesById: {},
        exactTextById: { [A]: "60", [B]: "25.5" },
      },
      "INR",
    );
    expect(badExact.ok).toBe(false);
    expect(badExact.leftMinor).toBe(1450);
    expect(badExact.errors.split).toMatch(/left to assign/i);

    const goodExact = validateExpenseForm(
      {
        title: "Taxi",
        amountText: "100",
        spentOn: "2027-01-10",
        paidBy: A,
        splitMode: "exact",
        equalSelectedIds: [],
        sharesById: {},
        exactTextById: { [A]: "60", [B]: "40" },
      },
      "INR",
    );
    expect(goodExact.ok).toBe(true);
    expect(goodExact.split).toEqual({ [A]: 6000, [B]: 4000 });
  });

  it("computes balance sentences, trip totals excluding payments, grouping, and person usage", () => {
    expect(balanceSentence(34000, "INR")).toEqual({
      text: "You get back ₹340.00",
      tone: "good",
    });
    expect(balanceSentence(-34000, "INR")).toEqual({
      text: "You owe ₹340.00",
      tone: "danger",
    });
    expect(balanceSentence(0, "INR")).toEqual({
      text: "Settled up",
      tone: "neutral",
    });

    const rows: Rows["expenses"][] = [
      {
        id: "e1",
        trip_id: TRIP,
        kind: "expense",
        title: "Hotel",
        amount: 30000,
        paid_by: A,
        split: { [A]: 15000, [B]: 15000 },
        spent_on: "2027-01-10",
        deleted_at: null,
      },
      {
        id: "p1",
        trip_id: TRIP,
        kind: "payment",
        title: "B paid A",
        amount: 15000,
        paid_by: B,
        split: { [A]: 15000 },
        spent_on: "2027-01-11",
        deleted_at: null,
      },
    ];

    expect(tripExpenseTotal(rows)).toBe(30000);
    const grouped = groupExpenses(rows);
    expect(grouped.expenseGroups).toHaveLength(1);
    expect(grouped.payments).toHaveLength(1);
    expect(expensesUsingPerson(rows, B).map((e) => e.id)).toEqual(["e1", "p1"]);
    expect(expensesUsingPerson(rows, C)).toEqual([]);
  });

  it("handles locale comma decimals and grouping commas consistently", () => {
    expect(normalizeAmountText("12,50", 2)).toBe("12.50");
    expect(normalizeAmountText("1,200.50", 2)).toBe("1200.50");
    expect(normalizeAmountText("1,000", 2)).toBe("1000");
    expect(parsePositiveAmountInput("33,34", 2)).toBe(3334);
    expect(parsePositiveAmountInput("1,250", 3)).toBe(1250);
    expect(parsePositiveAmountInput("500", 0)).toBe(500);
    const exact = computeExactSplit(10000, { [A]: "66,67", [B]: "33,33" }, 2);
    expect(exact.leftMinor).toBe(0);
    expect(exact.split).toEqual({ [A]: 6667, [B]: 3333 });
  });
});

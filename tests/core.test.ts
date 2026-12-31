import { expect, it } from "vitest";
import {
  balances,
  currencyDigits,
  parseAmount,
  settle,
  splitByWeight,
} from "../src/core/money";
import { dateOfDay, dayCount, moveStop } from "../src/core/plan";
it("amounts", () => {
  expect([
    currencyDigits("INR"),
    currencyDigits("JPY"),
    currencyDigits("KWD"),
  ]).toEqual([2, 0, 3]);
  expect(parseAmount("1,250.5", 2)).toBe(125050);
  expect(parseAmount("0.29", 2)).toBe(29);
  for (const t of ["", "0", "-5", "1.234", "abc", "1.2.3"])
    expect(parseAmount(t, 2)).toBeNull();
  expect(parseAmount("500", 0)).toBe(500);
});
it("split loses nothing", () => {
  expect(splitByWeight(10000, { a: 1, b: 1, c: 1 })).toEqual({
    a: 3334,
    b: 3333,
    c: 3333,
  });
  expect(splitByWeight(100, { a: 2, b: 1, c: 0 })).toEqual({ a: 67, b: 33 });
  for (let i = 1; i < 500; i++) {
    const s = splitByWeight(i * 7919, {
      a: (i % 5) + 1,
      b: i % 3,
      c: i % 7,
      d: 1,
    });
    expect(Object.values(s).reduce((x, y) => x + y, 0)).toBe(i * 7919);
  }
  const big = splitByWeight(1e12, { a: 99999, b: 1 });
  expect(big.a + big.b).toBe(1e12);
});
it("settles to zero", () => {
  const e = (
    amount: number,
    paid_by: string,
    split: Record<string, number>,
  ) => ({ amount, paid_by, split, deleted_at: null });
  const list = [
    e(300, "a", { a: 100, b: 100, c: 100 }),
    e(90, "b", { a: 30, b: 30, c: 30 }),
  ];
  const b = balances(list);
  expect(b).toEqual({ a: 170, b: -40, c: -130 });
  const t = settle(b);
  expect(t).toEqual([
    { from: "c", to: "a", amount: 130 },
    { from: "b", to: "a", amount: 40 },
  ]);
  const after = balances([
    ...list,
    ...t.map((x) => e(x.amount, x.from, { [x.to]: x.amount })),
  ]);
  expect(Object.values(after).every((v) => v === 0)).toBe(true);
});
it("dates and moves", () => {
  expect(dayCount("2027-03-27", "2027-03-29")).toBe(3);
  expect(dateOfDay("2027-02-27", 3)).toBe("2027-03-01");
  const s = (id: string, position: number) => ({ id, position }) as never;
  expect(moveStop([s("a", 1), s("b", 2)], "x", 2, 1)).toEqual([
    { id: "x", day: 2, position: 1.5 },
  ]);
  expect(moveStop([], "x", null, 0)[0].position).toBe(1);
  expect(moveStop([s("a", 1)], "x", 1, 0)[0].position).toBe(0);
  expect(moveStop([s("a", 1), s("b", 1)], "x", 1, 1)).toHaveLength(3);
});

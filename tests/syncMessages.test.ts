import { describe, expect, it } from "vitest";
import {
  describeFailedRow,
  explainSyncError,
  nextBackoffMs,
  syncStatusText,
} from "../src/core/syncMessages";

describe("syncMessages", () => {
  it("translates known Postgres/RLS refusal codes into plain language", () => {
    expect(explainSyncError("person_in_use")).toContain("used in an expense");
    expect(explainSyncError("P0001: owner_only")).toContain("trip owner");
    expect(explainSyncError("unknown_person")).toContain("not on the trip");
    expect(explainSyncError("bad_split")).toContain("add up");
    expect(explainSyncError("owner_stays")).toContain("cannot leave");
    expect(explainSyncError("trip_missing")).toContain("deleted");
    expect(explainSyncError("not_your_account")).toContain("own link");
    expect(explainSyncError("fixed_column")).toContain("Discard it");
    expect(explainSyncError("invite_invalid")).toContain("invalid");
    expect(explainSyncError("name_taken")).toContain("already took");
  });

  it("produces expected status lines across guest, offline, syncing, failed, and synced states", () => {
    expect(
      syncStatusText({
        mode: "guest",
        isOnline: false,
        syncing: false,
        waitingCount: 3,
        failedCount: 0,
      }),
    ).toBe("Saved on this phone");

    expect(
      syncStatusText({
        mode: "user",
        isOnline: true,
        syncing: true,
        waitingCount: 1,
        failedCount: 0,
      }),
    ).toBe("Syncing...");

    expect(
      syncStatusText({
        mode: "user",
        isOnline: false,
        syncing: false,
        waitingCount: 2,
        failedCount: 0,
      }),
    ).toBe("Offline · 2 changes waiting");

    expect(
      syncStatusText({
        mode: "user",
        isOnline: true,
        syncing: false,
        waitingCount: 0,
        failedCount: 1,
      }),
    ).toBe("1 change could not be saved");

    expect(
      syncStatusText({
        mode: "user",
        isOnline: true,
        syncing: false,
        waitingCount: 0,
        failedCount: 0,
      }),
    ).toBe("Up to date");
  });

  it("uses 5s -> 15s -> 1m -> 5m exponential backoff steps", () => {
    expect(nextBackoffMs(1)).toBe(5_000);
    expect(nextBackoffMs(2)).toBe(15_000);
    expect(nextBackoffMs(3)).toBe(60_000);
    expect(nextBackoffMs(4)).toBe(300_000);
    expect(nextBackoffMs(10)).toBe(300_000);
  });

  it("describes failed rows cleanly", () => {
    expect(
      describeFailedRow("expenses", {
        id: "e1",
        trip_id: "t1",
        title: "Dinner",
        amount: 100,
        paid_by: "p1",
        split_kind: "equal",
        split: { p1: 100 },
        spent_on: "2026-06-01",
        is_payment: false,
        deleted_at: null,
      }),
    ).toBe("Expense: Dinner");
  });
});

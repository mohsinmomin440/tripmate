import { deleteDatabaseSync, openDatabaseSync } from "expo-sqlite";
import type { Db } from "./store";

export type ManagedDb = Db & { close: () => void };

export function dbFileName(userId: string | null): string {
  return userId ? `user-${userId}.db` : "guest.db";
}

/** One file per user, so accounts and guest trips can never mix. */
export function openDb(userId: string | null): ManagedDb {
  const db = openDatabaseSync(dbFileName(userId));
  db.execSync("pragma journal_mode = wal");
  return {
    all: (sql, ...params) =>
      db.getAllSync<Record<string, unknown>>(sql, params),
    run: (sql, ...params) => void db.runSync(sql, params),
    transaction: (work) => db.withTransactionSync(work),
    close: () => db.closeSync(),
  };
}

export function deleteDb(userId: string | null): void {
  deleteDatabaseSync(dbFileName(userId));
}

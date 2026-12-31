import { mergeRow, same } from "../core/merge";
import { KINDS, schemas, tripIdOf, type Kind, type Rows } from "../core/rows";

/** The small part of SQLite the app needs. expo-sqlite in the app, node:sqlite in tests. */
export interface Db {
  all(
    sql: string,
    ...params: (string | number | null)[]
  ): Record<string, unknown>[];
  run(sql: string, ...params: (string | number | null)[]): void;
  transaction(work: () => void): void;
}

export type Entry<K extends Kind = Kind> = {
  data: Rows[K];
  base: Rows[K] | null; // server copy the local edit started from; null: no edit waiting
  rev: number; // 0: the server has never confirmed this row
  seq: number; // counts local edits
  error: string | null;
};

export type ServerRow<K extends Kind = Kind> = { data: Rows[K]; rev: number };

export class Store {
  private listeners = new Set<() => void>();
  private cache = new Map<string, unknown[]>();

  constructor(private db: Db) {
    db.run(`create table if not exists rows (
      kind text not null, id text not null, trip_id text not null,
      data text not null, base text, rev integer not null default 0,
      seq integer not null default 0, error text,
      primary key (kind, id)) strict`);
    db.run("create index if not exists rows_trip on rows (trip_id, kind)");
    db.run(
      "create table if not exists meta (key text primary key, value text not null) strict",
    );
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Several writes, one transaction, one screen update. */
  batch(work: () => void): void {
    this.db.transaction(work);
    this.cache.clear();
    this.listeners.forEach((listener) => listener());
  }

  /** The same array until something changes, as useSyncExternalStore requires. */
  list<K extends Kind>(kind: K, tripId?: string): Rows[K][] {
    const key = `${kind}:${tripId ?? ""}`;
    const cached = this.cache.get(key);
    if (cached) return cached as Rows[K][];
    const found = tripId
      ? this.db.all(
          "select data from rows where kind = ? and trip_id = ?",
          kind,
          tripId,
        )
      : this.db.all("select data from rows where kind = ?", kind);
    const rows = found
      .map((row) => parseRow(kind, row.data))
      .filter((row) => !row.deleted_at);
    this.cache.set(key, rows);
    return rows;
  }

  get<K extends Kind>(kind: K, id: string): Entry<K> | null {
    const [row] = this.db.all(
      "select * from rows where kind = ? and id = ?",
      kind,
      id,
    );
    return row ? toEntry(kind, row) : null;
  }

  /** Every change made on this phone goes through here. */
  save<K extends Kind>(kind: K, value: Rows[K]): void {
    const data = schemas[kind].parse(value) as Rows[K];
    const old = this.get(kind, data.id);
    if (old && same(old.data, data)) return;
    const base = old && old.rev > 0 ? (old.base ?? old.data) : null;
    this.write(kind, {
      data,
      base,
      rev: old?.rev ?? 0,
      seq: (old?.seq ?? 0) + 1,
      error: null,
    });
  }

  waiting(): { kind: Kind; id: string }[] {
    const rows = this.db.all(
      "select kind, id from rows where (rev = 0 or base is not null) and error is null order by rowid",
    ) as { kind: Kind; id: string }[];
    return rows.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  }

  failed(): number {
    return Number(
      this.db.all("select count(*) as n from rows where error is not null")[0]
        .n,
    );
  }

  failedRows(): { kind: Kind; entry: Entry }[] {
    return this.db
      .all("select * from rows where error is not null order by rowid")
      .map((row) => {
        const kind = row.kind as Kind;
        return { kind, entry: toEntry(kind, row) };
      });
  }

  /** Revert a failed or unpushed local edit back to the server base (or remove if never pushed). */
  discard(kind: Kind, id: string): void {
    const entry = this.get(kind, id);
    if (!entry) return;
    if (entry.rev > 0 && entry.base !== null) {
      this.write(kind, {
        data: entry.base,
        base: null,
        rev: entry.rev,
        seq: entry.seq + 1,
        error: null,
      });
      return;
    }
    if (entry.rev === 0) {
      // The server never had this trip, so nothing inside it can be sent either.
      if (kind === "trips") return this.dropTrip(id);
      this.db.run("delete from rows where kind = ? and id = ?", kind, id);
      return;
    }
    this.db.run(
      "update rows set error = null where kind = ? and id = ?",
      kind,
      id,
    );
  }

  /** A row from the server: keeps the parts edited here and not sent yet. */
  receive<K extends Kind>(kind: K, server: ServerRow<K>): void {
    const old = this.get(kind, server.data.id);
    if (old && old.rev >= server.rev) return;
    this.rebase(kind, old, old?.base ?? null, server);
  }

  /** The server accepted `sent`. Edits made while it was on its way stay waiting. */
  confirm<K extends Kind>(kind: K, sent: Rows[K], server: ServerRow<K>): void {
    this.rebase(kind, this.get(kind, sent.id), sent, server);
  }

  reject(kind: Kind, id: string, error: string): void {
    this.db.run(
      "update rows set error = ? where kind = ? and id = ?",
      error,
      kind,
      id,
    );
  }

  dropTrip(tripId: string): void {
    this.db.run("delete from rows where trip_id = ?", tripId);
    this.db.run(
      "delete from meta where key in (?, ?)",
      `cursor:${tripId}`,
      `me:${tripId}`,
    );
  }

  /** Small values: "cursor:<trip>", "me:<trip>", cached routes and weather. */
  getMeta(key: string): string | null {
    const [row] = this.db.all("select value from meta where key = ?", key);
    return row ? String(row.value) : null;
  }

  setMeta(key: string, value: string): void {
    this.db.run("insert or replace into meta values (?, ?)", key, value);
  }

  /** Everything up to this rev has been fetched. */
  cursor(tripId: string): number {
    return Number(this.getMeta(`cursor:${tripId}`) ?? 0);
  }

  setCursor(tripId: string, rev: number): void {
    this.setMeta(`cursor:${tripId}`, String(rev));
  }

  private rebase<K extends Kind>(
    kind: K,
    old: Entry<K> | null,
    from: Rows[K] | null,
    server: ServerRow<K>,
  ): void {
    const data =
      old && from ? mergeRow(kind, from, old.data, server.data) : server.data;
    const clean = same(data, server.data);
    this.write(kind, {
      data,
      base: clean ? null : server.data,
      rev: server.rev,
      seq: old?.seq ?? 0,
      error: null,
    });
  }

  private write<K extends Kind>(kind: K, entry: Entry<K>): void {
    this.db.run(
      "insert or replace into rows (kind, id, trip_id, data, base, rev, seq, error) values (?, ?, ?, ?, ?, ?, ?, ?)",
      kind,
      entry.data.id,
      tripIdOf(entry.data),
      JSON.stringify(entry.data),
      entry.base && JSON.stringify(entry.base),
      entry.rev,
      entry.seq,
      entry.error,
    );
  }
}

const parseRow = <K extends Kind>(kind: K, json: unknown): Rows[K] =>
  schemas[kind].parse(JSON.parse(String(json))) as Rows[K];

const toEntry = <K extends Kind>(
  kind: K,
  row: Record<string, unknown>,
): Entry<K> => ({
  data: parseRow(kind, row.data),
  base: row.base === null ? null : parseRow(kind, row.base),
  rev: Number(row.rev),
  seq: Number(row.seq),
  error: row.error === null ? null : String(row.error),
});

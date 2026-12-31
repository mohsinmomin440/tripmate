import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { schemas, type Kind, type Rows } from "../core/rows";
import type { ServerRow } from "./store";
import type { Remote, Sent } from "./sync";

const PAGE = 500;
const revSchema = z.object({ rev: z.number().int() });
const clockSchema = z.array(
  z.object({ trip_id: z.string(), rev: z.number().int() }),
);

const parse = <K extends Kind>(kind: K, row: unknown): ServerRow<K> => ({
  data: schemas[kind].parse(row) as Rows[K], // Zod drops `rev` from the data
  rev: revSchema.parse(row).rev,
});

/**
 * Codes the database will repeat for the same row: 22xxx bad value, 23xxx
 * constraint, 42501 not allowed, P0001 raised by our own triggers.
 * Everything else (offline, timeout, server error) is worth trying again.
 */
const isFinal = (error: PostgrestError) =>
  /^(22|23|42501|P0001)/.test(error.code ?? "");

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async insert<K extends Kind>(kind: K, row: Rows[K]): Promise<Sent<K>> {
      const { data, error } = await client
        .from(kind)
        .insert(row)
        .select()
        .single();
      if (!error) return { type: "ok", row: parse(kind, data) };
      if (error.code === "23505") return { type: "stale" };
      if (isFinal(error)) return { type: "refused", reason: error.message };
      throw error;
    },
    async update<K extends Kind>(
      kind: K,
      row: Rows[K],
      rev: number,
    ): Promise<Sent<K>> {
      const { data, error } = await client
        .from(kind)
        .update(row)
        .eq("id", row.id)
        .eq("rev", rev)
        .select()
        .maybeSingle();
      if (error) {
        if (isFinal(error)) return { type: "refused", reason: error.message };
        throw error;
      }
      return data ? { type: "ok", row: parse(kind, data) } : { type: "stale" };
    },
    async get<K extends Kind>(kind: K, id: string) {
      const { data, error } = await client
        .from(kind)
        .select()
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data ? parse(kind, data) : null;
    },
    async clocks() {
      const { data, error } = await client
        .from("trip_clock")
        .select("trip_id, rev");
      if (error) throw error;
      return clockSchema.parse(data);
    },
    async changes<K extends Kind>(
      kind: K,
      tripId: string,
      after: number,
      upTo: number,
    ) {
      const rows: ServerRow<K>[] = [];
      for (let from = after; ;) {
        const { data, error } = await client
          .from(kind)
          .select()
          .eq(kind === "trips" ? "id" : "trip_id", tripId)
          .gt("rev", from)
          .lte("rev", upTo)
          .order("rev")
          .limit(PAGE);
        if (error) throw error;
        const page = data.map((row) => parse(kind, row));
        rows.push(...page);
        if (page.length < PAGE) return rows;
        from = page[page.length - 1].rev;
      }
    },
  };
}

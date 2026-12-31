import { z } from "zod";
import {
  INVITE_CODE_REGEX,
  invitePreviewSchema,
  type InvitePreview,
} from "../../core/invites";
import { supabase } from "../../lib/supabase";

function requireSupabase() {
  if (!supabase) {
    throw new Error("Sharing requires an account build with Supabase set up.");
  }
  return supabase;
}

export async function createTripInvite(tripId: string): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.rpc("create_invite", { target: tripId });
  if (error) throw error;
  return z.string().regex(INVITE_CODE_REGEX).parse(data);
}

export async function fetchInvitePreview(
  code: string,
): Promise<InvitePreview | null> {
  const client = requireSupabase();
  const { data, error } = await client.rpc("get_invite", { invite: code });
  if (error) throw error;
  if (data === null) return null;
  return invitePreviewSchema.parse(data);
}

export async function joinTripWithInvite(
  code: string,
  choice: { personId: string } | { newName: string },
): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.rpc("join_trip", {
    invite: code,
    person: "personId" in choice ? choice.personId : null,
    new_name: "newName" in choice ? choice.newName.trim() : null,
  });
  if (error) throw error;
  return z.uuid().parse(data);
}

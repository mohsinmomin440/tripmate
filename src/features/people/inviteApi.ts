import * as Crypto from "expo-crypto";
import type { InvitePreview } from "../../core/invites";
import {
  createInvite,
  inviteCodeFrom,
  joinTrip,
  previewInvite,
} from "../../data/firestoreInvites";
import { requireAccount } from "../../lib/firebase";

export async function createTripInvite(tripId: string): Promise<string> {
  const { db, user } = requireAccount();
  const code = inviteCodeFrom(Crypto.getRandomBytes(10));
  return createInvite(db, user.uid, tripId, code);
}

export async function fetchInvitePreview(
  code: string,
): Promise<InvitePreview | null> {
  const { db, user } = requireAccount();
  return previewInvite(db, user.uid, code);
}

export async function joinTripWithInvite(
  code: string,
  choice: { personId: string } | { newName: string },
): Promise<string> {
  const { db, user } = requireAccount();
  return joinTrip(
    db,
    user.uid,
    code,
    "personId" in choice
      ? choice
      : { newId: Crypto.randomUUID(), newName: choice.newName },
  );
}

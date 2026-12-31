import { z } from "zod";

export const INVITE_CODE_REGEX = /^[2-9A-HJ-NP-Z]{10}$/;

export const INVITE_SHARE_BASE_URL =
  "https://mohsinmomin440.github.io/tripmate/invite/#";

export const invitePreviewSchema = z.object({
  trip_id: z.uuid(),
  name: z.string().trim().min(1),
  start_date: z.iso.date(),
  end_date: z.iso.date(),
  joined: z.boolean(),
  free_people: z.array(
    z.object({
      id: z.uuid(),
      name: z.string().trim().min(1),
    }),
  ),
});

export type InvitePreview = z.infer<typeof invitePreviewSchema>;

/** Accepts a bare 10-char code, tripmate://join/CODE, or invite/#CODE URL. */
export function parseInviteCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate) return null;

  const hashIdx = candidate.indexOf("#");
  if (hashIdx !== -1) {
    candidate = candidate.slice(hashIdx + 1);
  } else {
    const joinMatch = /\/join\/([^/?#]+)/i.exec(candidate);
    if (joinMatch) {
      candidate = joinMatch[1];
    }
  }

  const normalized = candidate.replace(/[\s-]+/g, "").toUpperCase();
  return INVITE_CODE_REGEX.test(normalized) ? normalized : null;
}

export function buildInviteShareMessage(tripName: string, code: string): string {
  return (
    `Join "${tripName}" on TripMate:\n` +
    `${INVITE_SHARE_BASE_URL}${code}\n\n` +
    `Or open TripMate -> Join trip and enter code: ${code}`
  );
}

export function explainInviteError(rawError: unknown): string {
  const message =
    rawError instanceof Error
      ? rawError.message
      : typeof rawError === "string"
        ? rawError
        : rawError &&
            typeof rawError === "object" &&
            "message" in rawError &&
            typeof rawError.message === "string"
          ? rawError.message
          : "";
  const lower = message.toLowerCase();
  if (lower.includes("invite_invalid")) {
    return "This invite code is invalid or has expired.";
  }
  if (lower.includes("name_taken")) {
    return "Someone already took that name. Pick another or add yourself as a new person.";
  }
  if (lower.includes("sign_in_first")) {
    return "Sign in with GitHub first to join this trip.";
  }
  if (lower.includes("owner_only")) {
    return "Only the trip owner can create invite links.";
  }
  if (lower.includes("owner_stays")) {
    return "The trip owner cannot leave or be removed.";
  }
  if (lower.includes("person_in_use")) {
    return "You are part of an expense on this trip. Ask the owner to update or delete those expenses first.";
  }
  if (
    lower.includes("network") ||
    lower.includes("fetch") ||
    lower.includes("timeout")
  ) {
    return "Could not reach the server. Check your internet connection and try again.";
  }
  return message || "Something went wrong with the invite.";
}

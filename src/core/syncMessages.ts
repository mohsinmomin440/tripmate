import type { Kind, Rows } from "./rows";

const REFUSAL_MESSAGES: Record<string, string> = {
  person_in_use:
    "This person is used in an expense. Change or delete those expenses first.",
  unknown_person: "This expense uses someone who is not on the trip anymore.",
  bad_split: "The split shares do not add up to the expense amount.",
  owner_only: "Only the trip owner can make this change.",
  owner_stays: "The trip owner cannot leave or be removed.",
  trip_missing: "This trip was deleted or you no longer have access to it.",
  not_your_account: "You can only change your own link on this trip.",
  fixed_column:
    "This change cannot be applied. Discard it to restore the saved copy.",
  invite_invalid: "This invite link is invalid or has expired.",
  name_taken: "Someone already took that name on the trip.",
  too_many_people: "An expense can be split between at most 30 people.",
  not_allowed:
    "The server refused this change. Discard it to restore the saved copy.",
  sign_in_first: "Sign in first to continue.",
};

export const SYNC_BACKOFF_DELAYS_MS = [5_000, 15_000, 60_000, 300_000] as const;

export function nextBackoffMs(failures: number): number {
  if (failures <= 1) return SYNC_BACKOFF_DELAYS_MS[0];
  const idx = Math.min(failures - 1, SYNC_BACKOFF_DELAYS_MS.length - 1);
  return SYNC_BACKOFF_DELAYS_MS[idx];
}

export function explainSyncError(rawError: string | null | undefined): string {
  const text = (rawError ?? "").trim();
  if (!text) return "The server refused this change.";
  const lower = text.toLowerCase();
  for (const [code, message] of Object.entries(REFUSAL_MESSAGES)) {
    if (lower.includes(code)) return message;
  }
  if (
    lower.includes("network") ||
    lower.includes("fetch") ||
    lower.includes("timeout")
  ) {
    return "No connection to the server. Your edit is safe and will retry.";
  }
  return text.length > 160 ? `${text.slice(0, 157)}...` : text;
}

export function describeFailedRow<K extends Kind>(
  kind: K,
  data: Rows[K],
): string {
  switch (kind) {
    case "trips":
      return `Trip: ${(data as Rows["trips"]).name}`;
    case "people":
      return `Person: ${(data as Rows["people"]).name}`;
    case "stops":
      return `Stop: ${(data as Rows["stops"]).name}`;
    case "expenses":
      return `Expense: ${(data as Rows["expenses"]).title}`;
  }
}

export type SyncStatusInput = {
  mode: "guest" | "user" | null;
  isOnline: boolean;
  syncing: boolean;
  waitingCount: number;
  failedCount: number;
};

export function syncStatusText(input: SyncStatusInput): string {
  if (input.mode !== "user") {
    return "Saved on this phone";
  }
  if (input.failedCount > 0) {
    return input.failedCount === 1
      ? "1 change could not be saved"
      : `${input.failedCount} changes could not be saved`;
  }
  if (!input.isOnline) {
    if (input.waitingCount > 0) {
      return input.waitingCount === 1
        ? "Offline · 1 change waiting"
        : `Offline · ${input.waitingCount} changes waiting`;
    }
    return "Offline";
  }
  if (input.syncing) {
    return "Syncing...";
  }
  if (input.waitingCount > 0) {
    return input.waitingCount === 1
      ? "1 change waiting"
      : `${input.waitingCount} changes waiting`;
  }
  return "Up to date";
}

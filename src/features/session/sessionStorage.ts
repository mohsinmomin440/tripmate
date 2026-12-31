import "expo-sqlite/localStorage/install";
import { z } from "zod";

const SESSION_KEY = "tripmate.session.v1";
const INVITE_KEY = "tripmate.pending_invite.v1";

const storedSessionSchema = z.object({
  mode: z.enum(["guest", "user"]),
  userId: z.string().nullable(),
  userName: z.string().nullable(),
});

export type StoredSession = z.infer<typeof storedSessionSchema>;

const inviteCodeSchema = z.string().regex(/^[2-9A-HJ-NP-Z]{10}$/);

export function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = storedSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors; in-memory state stays intact.
  }
}

export function readPendingInvite(): string | null {
  try {
    const raw = localStorage.getItem(INVITE_KEY);
    if (!raw) return null;
    const parsed = inviteCodeSchema.safeParse(raw.toUpperCase());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writePendingInvite(code: string | null): void {
  try {
    if (!code) {
      localStorage.removeItem(INVITE_KEY);
      return;
    }
    const clean = code.trim().toUpperCase();
    const parsed = inviteCodeSchema.safeParse(clean);
    if (parsed.success) {
      localStorage.setItem(INVITE_KEY, parsed.data);
    }
  } catch {
    // Ignore storage errors.
  }
}

import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Kind, Rows } from "../../core/rows";
import { deleteDb, openDb, type ManagedDb } from "../../data/db";
import { importGuestTrips } from "../../data/importGuest";
import { Store } from "../../data/store";
import { supabase } from "../../lib/supabase";
import { signInWithGitHub } from "../auth/signIn";
import {
  readPendingInvite,
  readStoredSession,
  writePendingInvite,
  writeStoredSession,
} from "./sessionStorage";

export type SessionMode = "guest" | "user" | null;

type SessionCore = {
  mode: SessionMode;
  userId: string | null;
  userName: string | null;
  store: Store | null;
};

type SessionState = SessionCore & {
  ready: boolean;
  hasSupabase: boolean;
  pendingImportCount: number;
  pendingInviteCode: string | null;
  enterAsGuest: () => void;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  confirmImportGuestTrips: () => number;
  declineImportGuestTrips: () => void;
  deleteAccount: () => Promise<void>;
  setPendingInviteCode: (code: string | null) => void;
  pendingChangesCount: () => number;
};

const SessionContext = createContext<SessionState | null>(null);

function extractUserName(user: {
  user_metadata?: Record<string, unknown>;
  email?: string;
}): string | null {
  const meta = user.user_metadata ?? {};
  const candidate =
    typeof meta.full_name === "string"
      ? meta.full_name
      : typeof meta.name === "string"
        ? meta.name
        : typeof meta.user_name === "string"
          ? meta.user_name
          : typeof user.email === "string"
            ? user.email.split("@")[0]
            : null;
  return candidate ? candidate.trim().slice(0, 40) || null : null;
}

type SessionInternal = SessionCore & {
  db: ManagedDb | null;
};

function initSession(): SessionInternal {
  const saved = readStoredSession();
  if (saved?.mode === "guest") {
    const db = openDb(null);
    return {
      db,
      mode: "guest",
      userId: null,
      userName: null,
      store: new Store(db),
    };
  }
  if (saved?.mode === "user" && saved.userId) {
    const db = openDb(saved.userId);
    return {
      db,
      mode: "user",
      userId: saved.userId,
      userName: saved.userName,
      store: new Store(db),
    };
  }
  return {
    db: null,
    mode: null,
    userId: null,
    userName: null,
    store: null,
  };
}

function safeCloseDb(db: ManagedDb | null) {
  if (!db) return;
  try {
    db.close();
  } catch {
    // Ignore already-closed db handles.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [core, setCore] = useState<SessionInternal>(initSession);
  const dbRef = useRef<ManagedDb | null>(null);
  const [pendingImportCount, setPendingImportCount] = useState(0);
  const [pendingInviteCode, setPendingInviteState] = useState<string | null>(
    () => readPendingInvite(),
  );

  useEffect(() => {
    dbRef.current = core.db;
  }, [core.db]);

  useEffect(() => {
    if (!supabase) return;

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "SIGNED_OUT") {
          const latest = readStoredSession();
          if (latest?.mode === "user") {
            safeCloseDb(dbRef.current);
            dbRef.current = null;
            writeStoredSession(null);
            setCore({
              db: null,
              mode: null,
              userId: null,
              userName: null,
              store: null,
            });
          }
          return;
        }
        if (session?.user) {
          const current = readStoredSession();
          if (current?.mode === "user" && current.userId === session.user.id) {
            const nextName = extractUserName(session.user);
            if (nextName && nextName !== current.userName) {
              writeStoredSession({
                mode: "user",
                userId: session.user.id,
                userName: nextName,
              });
              setCore((prev) =>
                prev.userId === session.user.id
                  ? { ...prev, userName: nextName }
                  : prev,
              );
            }
          }
        }
      },
    );

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  function checkGuestTripsCount(): number {
    const guestDb = openDb(null);
    try {
      const guestStore = new Store(guestDb);
      return guestStore.list("trips").length;
    } finally {
      safeCloseDb(guestDb);
    }
  }

  function enterAsGuest() {
    safeCloseDb(core.db);
    const db = openDb(null);
    writeStoredSession({ mode: "guest", userId: null, userName: null });
    setPendingImportCount(0);
    setCore({
      db,
      mode: "guest",
      userId: null,
      userName: null,
      store: new Store(db),
    });
  }

  async function signIn(): Promise<boolean> {
    const ok = await signInWithGitHub();
    if (!ok || !supabase) return false;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      throw error ?? new Error("Could not read your account.");
    }
    const uid = data.user.id;
    const name = extractUserName(data.user);
    const guestCount = checkGuestTripsCount();

    safeCloseDb(core.db);
    const db = openDb(uid);
    writeStoredSession({ mode: "user", userId: uid, userName: name });
    setPendingImportCount(guestCount);
    setCore({
      db,
      mode: "user",
      userId: uid,
      userName: name,
      store: new Store(db),
    });
    return true;
  }

  async function signOut(): Promise<void> {
    if (core.mode === "user" && supabase) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // Local sign-out clears the saved session even offline.
      }
    }
    safeCloseDb(core.db);
    writeStoredSession(null);
    setPendingImportCount(0);
    setCore({ db: null, mode: null, userId: null, userName: null, store: null });
  }

  function confirmImportGuestTrips(): number {
    if (!core.store || !core.userId) {
      setPendingImportCount(0);
      return 0;
    }
    const guestDb = openDb(null);
    try {
      const guestStore = new Store(guestDb);
      const count = importGuestTrips(guestStore, core.store, core.userId);
      setPendingImportCount(0);
      return count;
    } finally {
      safeCloseDb(guestDb);
    }
  }

  function declineImportGuestTrips() {
    setPendingImportCount(0);
  }

  async function deleteAccount(): Promise<void> {
    if (!supabase || core.mode !== "user" || !core.userId) {
      throw new Error("Sign in first to delete your account.");
    }
    const { error } = await supabase.rpc("delete_my_account");
    if (error) throw error;
    const deletedUid = core.userId;
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Ignore local sign-out failure after account deletion.
    }
    safeCloseDb(core.db);
    try {
      deleteDb(deletedUid);
    } catch {
      // Ignore if file already removed.
    }
    writeStoredSession(null);
    setPendingImportCount(0);
    setCore({ db: null, mode: null, userId: null, userName: null, store: null });
  }

  function setPendingInviteCode(code: string | null) {
    const clean = code ? code.trim().toUpperCase() : null;
    writePendingInvite(clean);
    setPendingInviteState(clean);
  }

  function pendingChangesCount(): number {
    if (!core.store) return 0;
    return core.store.waiting().length + core.store.failed();
  }

  return (
    <SessionContext
      value={{
        ...core,
        ready: true,
        hasSupabase: Boolean(supabase),
        pendingImportCount,
        pendingInviteCode,
        enterAsGuest,
        signIn,
        signOut,
        confirmImportGuestTrips,
        declineImportGuestTrips,
        deleteAccount,
        setPendingInviteCode,
        pendingChangesCount,
      }}
    >
      {children}
    </SessionContext>
  );
}

export function useSession(): SessionState {
  const ctx = use(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

export function useOptionalStore(): Store | null {
  return useSession().store;
}

export function useStore(): Store {
  const store = useOptionalStore();
  if (!store) throw new Error("No active database store in current session");
  return store;
}

const EMPTY_LIST: never[] = [];
const NOOP_SUBSCRIBE = () => () => {};

export function useRows<K extends Kind>(kind: K, tripId?: string): Rows[K][] {
  const store = useOptionalStore();
  return useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    () => (store ? store.list(kind, tripId) : (EMPTY_LIST as Rows[K][])),
  );
}

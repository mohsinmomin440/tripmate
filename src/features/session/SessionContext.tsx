import {
  onAuthStateChanged,
  signOut as signOutOfFirebase,
} from "@react-native-firebase/auth";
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
import { firebase } from "../../lib/firebase";
import {
  accountOf,
  deleteAccountEverywhere,
  signInWith,
  type Provider,
} from "../auth/signIn";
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
  hasAccounts: boolean;
  pendingImportCount: number;
  pendingInviteCode: string | null;
  enterAsGuest: () => void;
  signIn: (provider: Provider) => Promise<boolean>;
  signOut: () => Promise<void>;
  confirmImportGuestTrips: () => number;
  declineImportGuestTrips: () => void;
  deleteAccount: () => Promise<boolean>;
  setPendingInviteCode: (code: string | null) => void;
  pendingChangesCount: () => number;
};

const SessionContext = createContext<SessionState | null>(null);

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
    if (!firebase) return;
    return onAuthStateChanged(firebase.auth, (user) => {
      const saved = readStoredSession();
      if (saved?.mode !== "user") return;
      if (!user) {
        // Signed out elsewhere. The phone file stays for the next sign-in.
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
        return;
      }
      const name = accountOf(user, saved.userName).name;
      if (saved.userId !== user.uid || !name || name === saved.userName) return;
      writeStoredSession({ mode: "user", userId: user.uid, userName: name });
      setCore((prev) =>
        prev.userId === user.uid ? { ...prev, userName: name } : prev,
      );
    });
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

  async function signIn(provider: Provider): Promise<boolean> {
    const account = await signInWith(provider);
    if (!account) return false;
    const { id: uid, name } = account;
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
    if (core.mode === "user" && firebase) {
      try {
        await signOutOfFirebase(firebase.auth);
      } catch {
        // Local sign-out clears the saved session even offline.
      }
    }
    safeCloseDb(core.db);
    writeStoredSession(null);
    setPendingImportCount(0);
    setCore({
      db: null,
      mode: null,
      userId: null,
      userName: null,
      store: null,
    });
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

  /** False when the user closed the sign-in page: nothing was deleted. */
  async function deleteAccount(): Promise<boolean> {
    if (core.mode !== "user" || !core.userId) {
      throw new Error("Sign in first to delete your account.");
    }
    const deletedUid = core.userId;
    if (!(await deleteAccountEverywhere())) return false;
    safeCloseDb(core.db);
    try {
      deleteDb(deletedUid);
    } catch {
      // Ignore if file already removed.
    }
    writeStoredSession(null);
    setPendingImportCount(0);
    setCore({
      db: null,
      mode: null,
      userId: null,
      userName: null,
      store: null,
    });
    return true;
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
        hasAccounts: Boolean(firebase),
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
  return useSyncExternalStore(store ? store.subscribe : NOOP_SUBSCRIBE, () =>
    store ? store.list(kind, tripId) : (EMPTY_LIST as Rows[K][]),
  );
}

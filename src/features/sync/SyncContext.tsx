import NetInfo from "@react-native-community/netinfo";
import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import { firestoreRemote, watchTrips } from "../../data/firestoreRemote";
import { syncAll } from "../../data/sync";
import { firebase } from "../../lib/firebase";
import { useSession } from "../session";
import { SyncRunner, type SyncRunnerState } from "./SyncRunner";

type SyncContextValue = SyncRunnerState & {
  isOnline: boolean;
  syncNow: () => Promise<void>;
  scheduleEditSync: () => void;
};

const IDLE_STATE: SyncRunnerState = {
  syncing: false,
  lastError: null,
  lastSyncedAt: null,
  consecutiveFailures: 0,
  nextRetryAt: null,
};

const SyncContext = createContext<SyncContextValue>({
  ...IDLE_STATE,
  isOnline: true,
  syncNow: async () => {},
  scheduleEditSync: () => {},
});

export function SyncProvider({ children }: { children: ReactNode }) {
  const { mode, store, userId } = useSession();
  const [isOnline, setIsOnline] = useState(true);
  const onlineRef = useRef(true);
  const [runnerState, setRunnerState] = useState<SyncRunnerState>(IDLE_STATE);
  const runnerRef = useRef<SyncRunner | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((net) => {
      const next =
        net.isConnected !== false && net.isInternetReachable !== false;
      const prev = onlineRef.current;
      onlineRef.current = next;
      setIsOnline(next);
      if (next !== prev) {
        void runnerRef.current?.notifyOnlineChange(next);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (mode !== "user" || !store || !userId || !firebase) {
      runnerRef.current = null;
      return;
    }
    const { db } = firebase;
    const remote = firestoreRemote(db, userId);
    const runner = new SyncRunner({
      store,
      runSync: () => syncAll(store, remote),
      isOnline: () => onlineRef.current,
      onStateChange: setRunnerState,
    });
    runnerRef.current = runner;
    runner.start();

    let stopWatching: (() => void) | null = null;

    const watch = () => {
      stopWatching ??= watchTrips(db, userId, () => {
        void runner.triggerNow(false);
      });
    };

    const unwatch = () => {
      stopWatching?.();
      stopWatching = null;
    };

    if (AppState.currentState === "active") {
      watch();
    }

    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        watch();
        void runner.triggerNow(false);
      } else {
        unwatch();
      }
    });

    void runner.triggerNow(true);

    return () => {
      appSub.remove();
      unwatch();
      runner.dispose();
      if (runnerRef.current === runner) {
        runnerRef.current = null;
      }
    };
  }, [mode, store, userId]);

  const activeState =
    mode === "user" && store && firebase ? runnerState : IDLE_STATE;

  return (
    <SyncContext
      value={{
        ...activeState,
        isOnline,
        syncNow: () =>
          runnerRef.current
            ? runnerRef.current.triggerNow(true)
            : Promise.resolve(),
        scheduleEditSync: () => {
          runnerRef.current?.scheduleEditSync();
        },
      }}
    >
      {children}
    </SyncContext>
  );
}

export function useSync(): SyncContextValue {
  return use(SyncContext);
}

const NOOP_SUBSCRIBE = () => () => {};

export function useStoreQueueCounts(): { waiting: number; failed: number } {
  const { store } = useSession();
  const key = useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    () => (store ? `${store.waiting().length}:${store.failed()}` : "0:0"),
  );
  const [waitingRaw, failedRaw] = key.split(":");
  return {
    waiting: Number(waitingRaw) || 0,
    failed: Number(failedRaw) || 0,
  };
}

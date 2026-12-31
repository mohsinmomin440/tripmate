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
import { supabaseRemote } from "../../data/supabaseRemote";
import { syncAll } from "../../data/sync";
import { supabase } from "../../lib/supabase";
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
  const { mode, store } = useSession();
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
    if (mode !== "user" || !store || !supabase) {
      runnerRef.current = null;
      return;
    }
    const client = supabase;
    const remote = supabaseRemote(client);
    const runner = new SyncRunner({
      store,
      runSync: () => syncAll(store, remote),
      isOnline: () => onlineRef.current,
      onStateChange: setRunnerState,
    });
    runnerRef.current = runner;
    runner.start();

    let channel: ReturnType<typeof client.channel> | null = null;

    const subscribeRealtime = () => {
      if (channel) return;
      channel = client
        .channel("trip-clock-signal")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "trip_clock" },
          () => {
            void runner.triggerNow(false);
          },
        )
        .subscribe();
    };

    const unsubscribeRealtime = () => {
      if (!channel) return;
      const current = channel;
      channel = null;
      void client.removeChannel(current);
    };

    if (AppState.currentState === "active") {
      subscribeRealtime();
    }

    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        subscribeRealtime();
        void runner.triggerNow(false);
      } else {
        unsubscribeRealtime();
      }
    });

    void runner.triggerNow(true);

    return () => {
      appSub.remove();
      unsubscribeRealtime();
      runner.dispose();
      if (runnerRef.current === runner) {
        runnerRef.current = null;
      }
    };
  }, [mode, store]);

  const activeState = mode === "user" && store && supabase ? runnerState : IDLE_STATE;

  return (
    <SyncContext
      value={{
        ...activeState,
        isOnline,
        syncNow: () =>
          runnerRef.current ? runnerRef.current.triggerNow(true) : Promise.resolve(),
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

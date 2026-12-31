import { nextBackoffMs } from "../../core/syncMessages";
import type { Store } from "../../data/store";

export const EDIT_DEBOUNCE_MS = 1500;

export type SyncRunnerState = {
  syncing: boolean;
  lastError: string | null;
  lastSyncedAt: number | null;
  consecutiveFailures: number;
  nextRetryAt: number | null;
};

export type SyncRunnerOptions = {
  store: Store;
  runSync: () => Promise<void>;
  isOnline?: () => boolean;
  now?: () => number;
  onStateChange?: (state: SyncRunnerState) => void;
};

export class SyncRunner {
  private readonly store: Store;
  private readonly runSync: () => Promise<void>;
  private readonly isOnline: () => boolean;
  private readonly now: () => number;
  private readonly onStateChange?: (state: SyncRunnerState) => void;

  private state: SyncRunnerState = {
    syncing: false,
    lastError: null,
    lastSyncedAt: null,
    consecutiveFailures: 0,
    nextRetryAt: null,
  };

  private unsubscribeStore: (() => void) | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private activeRun: Promise<void> | null = null;
  private queued = false;
  private disposed = false;
  private lastWaitingSig: string;

  constructor(options: SyncRunnerOptions) {
    this.store = options.store;
    this.runSync = options.runSync;
    this.isOnline = options.isOnline ?? (() => true);
    this.now = options.now ?? (() => Date.now());
    this.onStateChange = options.onStateChange;
    this.lastWaitingSig = this.waitingSignature();
  }

  getState(): SyncRunnerState {
    return this.state;
  }

  start(): void {
    if (this.disposed || this.unsubscribeStore) return;
    this.lastWaitingSig = this.waitingSignature();
    this.unsubscribeStore = this.store.subscribe(() => {
      const nextSig = this.waitingSignature();
      if (nextSig === this.lastWaitingSig) return;
      this.lastWaitingSig = nextSig;
      if (this.store.waiting().length > 0) {
        this.scheduleEditSync();
      }
    });
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
  }

  scheduleEditSync(): void {
    if (this.disposed) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.triggerNow(false);
    }, EDIT_DEBOUNCE_MS);
  }

  notifyOnlineChange(online: boolean): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (!online) {
      this.clearTimers();
      this.setState({ ...this.state, nextRetryAt: null });
      return Promise.resolve();
    }
    return this.triggerNow(true);
  }

  async triggerNow(resetBackoff = true): Promise<void> {
    if (this.disposed) return;
    if (resetBackoff) {
      this.clearTimers();
      if (
        this.state.consecutiveFailures > 0 ||
        this.state.nextRetryAt !== null
      ) {
        this.setState({
          ...this.state,
          consecutiveFailures: 0,
          nextRetryAt: null,
        });
      }
    } else if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }

    if (!this.isOnline()) return;

    if (this.activeRun) {
      this.queued = true;
      await this.activeRun;
      return;
    }

    this.activeRun = this.executeLoop();
    try {
      await this.activeRun;
    } finally {
      this.activeRun = null;
    }
  }

  private async executeLoop(): Promise<void> {
    do {
      this.queued = false;
      if (this.disposed || !this.isOnline()) return;

      this.setState({
        ...this.state,
        syncing: true,
        nextRetryAt: null,
      });

      try {
        await this.runSync();
        this.lastWaitingSig = this.waitingSignature();
        if (this.disposed) return;
        this.setState({
          syncing: false,
          lastError: null,
          lastSyncedAt: this.now(),
          consecutiveFailures: 0,
          nextRetryAt: null,
        });
      } catch (err) {
        if (this.disposed) return;
        this.queued = false;
        const failures = this.state.consecutiveFailures + 1;
        const delay = nextBackoffMs(failures);
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Could not sync changes.";
        this.setState({
          ...this.state,
          syncing: false,
          lastError: message,
          consecutiveFailures: failures,
          nextRetryAt: this.isOnline() ? this.now() + delay : null,
        });
        this.scheduleRetry(delay);
        return;
      }
    } while (this.queued && !this.disposed && this.isOnline());
  }

  private scheduleRetry(delayMs: number): void {
    if (this.disposed || !this.isOnline()) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.triggerNow(false);
    }, delayMs);
  }

  private clearTimers(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private waitingSignature(): string {
    return this.store
      .waiting()
      .map(
        ({ kind, id }) =>
          `${kind}:${id}:${this.store.get(kind, id)?.seq ?? 0}`,
      )
      .join(",");
  }

  private setState(next: SyncRunnerState): void {
    this.state = next;
    this.onStateChange?.(next);
  }
}

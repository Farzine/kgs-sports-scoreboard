import type { ActionResult } from "@/server/action";
import { callAction, OFFLINE } from "@/lib/call-action";

export type DraftState = "saved" | "waiting" | "saving" | "failed" | "stale";

export interface DraftSnapshot<T> {
  value: T;
  version: number;
  state: DraftState;
  /** Why it is not saved, in words for the scorekeeper. */
  message: string;
}

type Save<T> = (
  value: T,
  version: number,
) => Promise<ActionResult<{ version: number }>>;

/**
 * What a scorekeeper sees on screen, and its way to the server. Changes show at
 * once and are saved a moment later, one save at a time. News from the server
 * never replaces something that is not saved yet.
 */
export class Draft<T> {
  private snapshot: DraftSnapshot<T>;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<boolean> | null = null;

  constructor(
    value: T,
    version: number,
    private save: Save<T>,
    /** Why this value cannot be saved yet, or null. */
    private check: (value: T) => string | null,
    private delay = 250,
  ) {
    this.snapshot = { value, version, state: "saved", message: "" };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  get = () => this.snapshot;

  private set(next: Partial<DraftSnapshot<T>>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((listener) => listener());
  }

  change = (value: T) => {
    this.set({ value, state: "waiting", message: this.check(value) ?? "" });
    this.later(this.delay);
  };

  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /**
   * The stored value after someone else, or this page, changed it. A reset
   * score has version 0. It is news when the match itself moved on.
   */
  receive(value: T, version: number, matchVersion = version) {
    if (
      this.snapshot.state === "saved" &&
      (version || matchVersion) > this.snapshot.version
    )
      this.set({ value, version });
  }

  /** Drops what is on screen and shows the stored value. */
  replace(value: T, version: number) {
    clearTimeout(this.timer);
    this.set({ value, version, state: "saved", message: "" });
  }

  /** Saves now. False when something is left that could not be saved. */
  flush = (): Promise<boolean> => {
    clearTimeout(this.timer);
    this.running ??= this.saveAll().finally(() => (this.running = null));
    return this.running;
  };

  private async saveAll() {
    while (this.snapshot.state !== "saved") {
      const { value, version } = this.snapshot;
      const problem = this.check(value);
      if (problem) {
        this.set({ state: "waiting", message: problem });
        return false;
      }
      this.set({ state: "saving", message: "" });
      const result = await callAction(() => this.save(value, version));
      if (!result.ok) {
        this.set({
          state: result.code === "conflict" ? "stale" : "failed",
          message: result.message,
        });
        if (result.message === OFFLINE) this.later(5000);
        return false;
      }
      this.set({
        version: result.data.version,
        // Something may have been typed while this was on its way.
        state: this.snapshot.value === value ? "saved" : "waiting",
      });
    }
    return true;
  }
}

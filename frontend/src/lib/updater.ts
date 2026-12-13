// App updates: read latest.json from GitHub Releases, download in the background,
// install only when the user asks (never in the middle of a task).
import { create } from "zustand";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

import { isTauri } from "./api";

const AUTO_KEY = "echosmith-auto-update";
export const FIRST_CHECK_DELAY_MS = 5_000;
export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const CHECK_TIMEOUT_MS = 30_000;
// ponytail: whole-download cap so a stalled connection cannot leave "downloading" forever; a ~400 MB
// bundle needs >= ~230 KB/s to make it, switch to a no-progress watchdog if slower users report failures
const DOWNLOAD_TIMEOUT_MS = 30 * 60 * 1000;

export type UpdatePhase = "idle" | "checking" | "latest" | "downloading" | "ready" | "installing" | "error";
export type UpdateStage = "check" | "download" | "install" | "restart";

interface UpdaterState {
  phase: UpdatePhase;
  current: string | null;
  version: string | null;
  notes: string;
  progress: number | null; // 0..1 while downloading, null if the size is unknown
  error: string | null;
  failedStage: UpdateStage | null; // after a failed install, wait for the user before trying again
  auto: boolean;
  setAuto(on: boolean): void;
  /** quiet: a background check, which surfaces only a found update, never "up to date" or a failure */
  checkNow(options?: { quiet?: boolean }): Promise<void>;
  installAndRestart(): Promise<void>;
}

// the downloaded update lives outside the store: it holds a native resource, not UI state
let pending: Update | null = null;
// a quiet check never shows "checking", so the phase alone cannot keep a click from starting a second one
let inFlight = false;

function readAuto(): boolean {
  try {
    return window.localStorage.getItem(AUTO_KEY) !== "off";
  } catch {
    return true;
  }
}

const BUSY: UpdatePhase[] = ["checking", "downloading", "ready", "installing"];

export const useUpdater = create<UpdaterState>((set, get) => ({
  phase: "idle",
  current: null,
  version: null,
  notes: "",
  progress: null,
  error: null,
  failedStage: null,
  auto: readAuto(),

  setAuto: (on) => {
    try {
      window.localStorage.setItem(AUTO_KEY, on ? "on" : "off");
    } catch {
      // storage unavailable: keep the in-memory choice
    }
    set({ auto: on });
  },

  checkNow: async ({ quiet = false } = {}) => {
    if (!isTauri() || inFlight || BUSY.includes(get().phase)) return;
    inFlight = true;
    const before = get().phase;
    // a background check leaves whatever the user last saw in place
    const settle = quiet ? { phase: before } : null;
    if (!quiet) set({ phase: "checking", error: null, failedStage: null });
    let stage: UpdateStage = "check";
    try {
      const update = await check({ timeout: CHECK_TIMEOUT_MS });
      if (!update) {
        set(settle ?? { phase: "latest" });
        return;
      }
      stage = "download";
      set({ phase: "downloading", version: update.version, notes: update.body ?? "", progress: null, error: null, failedStage: null });
      let total = 0;
      let received = 0;
      await update.download(
        (event) => {
          if (event.event === "Started") total = event.data.contentLength ?? 0;
          else if (event.event === "Progress") {
            received += event.data.chunkLength;
            if (total > 0) set({ progress: Math.min(received / total, 1) });
          }
        },
        { timeout: DOWNLOAD_TIMEOUT_MS },
      );
      pending = update;
      set({ phase: "ready", progress: 1 });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      set({ progress: null, ...(settle ?? { phase: "error", error, failedStage: stage }) });
    } finally {
      inFlight = false;
    }
  },

  installAndRestart: async () => {
    if (!pending || get().phase !== "ready") return;
    set({ phase: "installing" });
    let stopped = false;
    try {
      // the Windows installer exits the app without running exit hooks and cannot replace a running backend
      await invoke("stop_backend");
      stopped = true;
      await pending.install();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!stopped) {
        // nothing was touched and the backend still runs: just report it
        set({ phase: "error", error: message, failedStage: "install" });
        return;
      }
      await invoke("record_update_failure", { message }).catch(() => {});
    }
    // the backend is gone: restarting brings up the new version, or the old one intact
    try {
      await relaunch();
    } catch (err) {
      // the backend is already stopped: only a manual restart brings the app back
      set({ phase: "error", error: err instanceof Error ? err.message : String(err), failedStage: "restart" });
    }
  },
}));

/** Read the running version, then check at launch and every few hours while auto-update is on. */
export function startUpdateChecks(): () => void {
  if (!isTauri()) return () => {};
  void getVersion().then((current) => useUpdater.setState({ current }));
  void invoke<string | null>("take_update_failure").then((message) => {
    if (message) useUpdater.setState({ phase: "error", error: message, failedStage: "install" });
  });
  const tick = () => {
    const { auto, failedStage, checkNow } = useUpdater.getState();
    // after a failed install, retry only when the user asks, not in a download-and-fail loop
    if (auto && failedStage !== "install") void checkNow({ quiet: true });
  };
  const first = window.setTimeout(tick, FIRST_CHECK_DELAY_MS);
  const every = window.setInterval(tick, CHECK_EVERY_MS);
  return () => {
    window.clearTimeout(first);
    window.clearInterval(every);
  };
}

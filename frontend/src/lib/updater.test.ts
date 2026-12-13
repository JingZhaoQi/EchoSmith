import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const tauri = { on: true };
const native = { stopFails: false, lastFailure: null as string | null };

vi.mock("./api", () => ({ isTauri: () => tauri.on }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: vi.fn(async () => "2.1.0") }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async (cmd: string) => {
    calls.push(cmd);
    if (cmd === "stop_backend" && native.stopFails) throw new Error("not allowed by ACL");
    if (cmd === "take_update_failure") return native.lastFailure;
    return null;
  }),
}));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn(async () => void calls.push("relaunch")) }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: vi.fn() }));

import { check } from "@tauri-apps/plugin-updater";
import { CHECK_EVERY_MS, FIRST_CHECK_DELAY_MS, startUpdateChecks, useUpdater } from "./updater";

type Progress = (event: { event: string; data: { contentLength?: number; chunkLength: number } }) => void;

function fakeUpdate(install: () => Promise<void> = async () => void calls.push("install")) {
  return {
    version: "2.2.0",
    body: "notes",
    download: vi.fn(async (onEvent: Progress) => {
      onEvent({ event: "Started", data: { contentLength: 100, chunkLength: 0 } });
      onEvent({ event: "Progress", data: { chunkLength: 40 } });
      onEvent({ event: "Progress", data: { chunkLength: 60 } });
      onEvent({ event: "Finished", data: { chunkLength: 0 } });
    }),
    install: vi.fn(install),
  };
}

const initial = useUpdater.getState();

beforeEach(() => {
  calls.length = 0;
  tauri.on = true;
  native.stopFails = false;
  native.lastFailure = null;
  useUpdater.setState({ ...initial, phase: "idle", version: null, progress: null, error: null, failedStage: null, auto: true });
  vi.mocked(check).mockReset();
});

afterEach(() => vi.useRealTimers());

describe("updater", () => {
  it("reports up to date when there is no update", async () => {
    vi.mocked(check).mockResolvedValue(null);
    await useUpdater.getState().checkNow();
    expect(useUpdater.getState().phase).toBe("latest");
  });

  it("downloads a found update and waits for the user", async () => {
    const update = fakeUpdate();
    vi.mocked(check).mockResolvedValue(update as never);
    await useUpdater.getState().checkNow();
    const state = useUpdater.getState();
    expect(state).toMatchObject({ phase: "ready", version: "2.2.0", notes: "notes", progress: 1 });
    expect(update.install).not.toHaveBeenCalled();
  });

  it("records a failed check and allows retrying", async () => {
    vi.mocked(check).mockRejectedValueOnce(new Error("offline"));
    await useUpdater.getState().checkNow();
    expect(useUpdater.getState()).toMatchObject({ phase: "error", error: "offline" });
    vi.mocked(check).mockResolvedValueOnce(null);
    await useUpdater.getState().checkNow();
    expect(useUpdater.getState().phase).toBe("latest");
  });

  it("keeps background checks quiet unless they find an update", async () => {
    vi.mocked(check).mockResolvedValueOnce(null);
    await useUpdater.getState().checkNow({ quiet: true });
    expect(useUpdater.getState().phase).toBe("idle");
    vi.mocked(check).mockRejectedValueOnce(new Error("offline"));
    await useUpdater.getState().checkNow({ quiet: true });
    expect(useUpdater.getState()).toMatchObject({ phase: "idle", error: null, failedStage: null });
    vi.mocked(check).mockResolvedValueOnce(fakeUpdate() as never);
    await useUpdater.getState().checkNow({ quiet: true });
    expect(useUpdater.getState().phase).toBe("ready");
  });

  it("never runs two checks at once, even when the first is a quiet one", async () => {
    let finish: (value: null) => void = () => {};
    vi.mocked(check).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    const quiet = useUpdater.getState().checkNow({ quiet: true });
    await useUpdater.getState().checkNow();
    expect(check).toHaveBeenCalledTimes(1);
    finish(null);
    await quiet;
  });

  it("asks for a manual restart when relaunching fails after the backend stopped", async () => {
    const { relaunch } = await import("@tauri-apps/plugin-process");
    vi.mocked(relaunch).mockRejectedValueOnce(new Error("no restart"));
    vi.mocked(check).mockResolvedValue(fakeUpdate() as never);
    await useUpdater.getState().checkNow();
    await useUpdater.getState().installAndRestart();
    expect(useUpdater.getState()).toMatchObject({ phase: "error", failedStage: "restart" });
  });

  it("names the stage that failed", async () => {
    const update = fakeUpdate();
    update.download.mockRejectedValueOnce(new Error("connection reset"));
    vi.mocked(check).mockResolvedValueOnce(update as never);
    await useUpdater.getState().checkNow();
    expect(useUpdater.getState()).toMatchObject({ phase: "error", failedStage: "download", progress: null });
  });

  it("stops the backend before installing, then relaunches", async () => {
    vi.mocked(check).mockResolvedValue(fakeUpdate() as never);
    await useUpdater.getState().checkNow();
    await useUpdater.getState().installAndRestart();
    expect(calls).toEqual(["stop_backend", "install", "relaunch"]);
  });

  it("records a failed install and relaunches, since the backend is already stopped", async () => {
    vi.mocked(check).mockResolvedValue(fakeUpdate(async () => Promise.reject(new Error("bad sig"))) as never);
    await useUpdater.getState().checkNow();
    await useUpdater.getState().installAndRestart();
    expect(calls).toEqual(["stop_backend", "record_update_failure", "relaunch"]);
  });

  it("reports without restarting when the backend could not be stopped", async () => {
    native.stopFails = true;
    vi.mocked(check).mockResolvedValue(fakeUpdate() as never);
    await useUpdater.getState().checkNow();
    await useUpdater.getState().installAndRestart();
    expect(calls).toEqual(["stop_backend"]);
    expect(useUpdater.getState()).toMatchObject({ phase: "error", failedStage: "install", error: "not allowed by ACL" });
  });

  it("shows the last failed install after relaunch and waits for the user before retrying", async () => {
    vi.useFakeTimers();
    native.lastFailure = "swap failed";
    vi.mocked(check).mockResolvedValue(null);
    const stop = startUpdateChecks();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_DELAY_MS);
    expect(useUpdater.getState()).toMatchObject({ phase: "error", failedStage: "install", error: "swap failed" });
    expect(check).not.toHaveBeenCalled();
    await useUpdater.getState().checkNow();
    expect(useUpdater.getState()).toMatchObject({ phase: "latest", failedStage: null });
    stop();
  });

  it("does nothing outside the desktop app", async () => {
    tauri.on = false;
    await useUpdater.getState().checkNow();
    expect(check).not.toHaveBeenCalled();
    expect(startUpdateChecks()).toBeTypeOf("function");
  });

  it("persists the auto-update choice", () => {
    useUpdater.getState().setAuto(false);
    expect(window.localStorage.getItem("echosmith-auto-update")).toBe("off");
    useUpdater.getState().setAuto(true);
    expect(window.localStorage.getItem("echosmith-auto-update")).toBe("on");
  });

  it("checks shortly after launch and periodically, only while auto-update is on", async () => {
    vi.useFakeTimers();
    vi.mocked(check).mockResolvedValue(null);
    const stop = startUpdateChecks();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_DELAY_MS);
    expect(check).toHaveBeenCalledTimes(1);
    useUpdater.getState().setAuto(false);
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS);
    expect(check).toHaveBeenCalledTimes(1);
    useUpdater.getState().setAuto(true);
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS);
    expect(check).toHaveBeenCalledTimes(2);
    expect(useUpdater.getState().current).toBe("2.1.0");
    stop();
  });
});

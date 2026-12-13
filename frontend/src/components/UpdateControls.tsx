// Update UI: a header button once an update is downloaded, and the "Version & updates" settings section.
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpCircleIcon, CheckIcon, RefreshCwIcon } from "lucide-react";

import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { useTasksStore, isActive } from "../hooks/useTasksStore";
import { isTauri } from "../lib/api";
import { useT } from "../lib/i18n";
import { useUpdater } from "../lib/updater";

const useTasksRunning = () => useTasksStore((state) => Object.values(state.tasks).some(isActive));

export function UpdateButton(): JSX.Element {
  const t = useT();
  const phase = useUpdater((state) => state.phase);
  const version = useUpdater((state) => state.version);
  const install = useUpdater((state) => state.installAndRestart);
  const busy = useTasksRunning();
  // a restart button that cannot be pressed mid-task would only distract: it appears once tasks finish
  const shown = (phase === "ready" && !busy) || phase === "installing";
  return (
    <AnimatePresence>
      {shown && version && (
        <motion.span
          key="update"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.94 }}
          transition={{ duration: 0.21, ease: [0.22, 1, 0.36, 1] }}
        >
          <Button size="sm" className="gap-1.5" disabled={phase === "installing"} onClick={() => void install()}>
            <ArrowUpCircleIcon className="h-4 w-4" />
            {phase === "installing" ? t.updateUpdating : t.updateHeader(version)}
          </Button>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function UpdateSection(): JSX.Element | null {
  const t = useT();
  const { phase, current, version, notes, progress, error, failedStage, auto, setAuto, checkNow, installAndRestart } =
    useUpdater();
  const busy = useTasksRunning();
  if (!isTauri()) return null; // the browser preview cannot update itself
  const percent = progress === null ? null : Math.round(progress * 100);
  const readyish = phase === "ready" || phase === "installing";

  const status =
    phase === "checking"
      ? t.updateChecking
      : phase === "latest"
        ? t.updateLatest
        : phase === "downloading" && version
          ? t.updateDownloading(version, percent)
          : phase === "ready" && version
            ? busy
              ? t.updateWaitTasks
              : t.updateReady(version)
            : phase === "installing"
              ? t.updateInstalling
              : phase === "error" && failedStage
                ? t.updateFailed[failedStage]
                : null;

  return (
    <section className="glass-field rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t.updateSection}</h3>
          {current && <p className="text-xs text-slate-500 dark:text-slate-400">{t.updateCurrent(current)}</p>}
        </div>
        {readyish ? (
          <Button size="sm" disabled={busy || phase === "installing"} onClick={() => void installAndRestart()}>
            {phase === "installing" ? t.updateUpdating : t.updateRestart}
          </Button>
        ) : (
          phase !== "downloading" && (
            <Button
              variant="secondary"
              size="sm"
              className="gap-1.5"
              disabled={phase === "checking"}
              onClick={() => void checkNow()}
            >
              <RefreshCwIcon className={`h-3.5 w-3.5 ${phase === "checking" ? "animate-spin" : ""}`} />
              {phase === "error" ? t.updateRetry : t.updateCheck}
            </Button>
          )
        )}
      </div>

      {status && (
        <div aria-live="polite" className="space-y-2">
          <p
            className={`flex items-center gap-1.5 text-xs ${
              phase === "error" ? "text-red-600 dark:text-red-400" : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {(phase === "latest" || (phase === "ready" && !busy)) && (
              <CheckIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            {status}
          </p>
          {phase === "downloading" && <Progress value={percent ?? 0} animated={percent === null} className="h-1.5" />}
          {phase === "error" && error && (
            <details className="text-[11px] text-slate-500 dark:text-slate-400">
              <summary className="cursor-pointer select-none">{t.updateErrorDetails}</summary>
              <p className="mt-1 select-text break-all">{error}</p>
            </details>
          )}
          {(phase === "downloading" || readyish) && notes && (
            <details className="text-xs text-slate-600 dark:text-slate-300">
              <summary className="cursor-pointer select-none text-slate-500 dark:text-slate-400">{t.updateNotes}</summary>
              <p className="mt-1 max-h-40 select-text overflow-y-auto whitespace-pre-wrap">{notes}</p>
            </details>
          )}
        </div>
      )}

      <label data-on={auto} className="choice flex cursor-pointer items-start gap-3 p-3">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => setAuto(e.target.checked)}
          className="mt-0.5 accent-sky-600"
        />
        <div>
          <div className="text-sm font-medium text-slate-900 dark:text-white">{t.updateAuto}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.updateAutoDesc}</div>
        </div>
      </label>
    </section>
  );
}

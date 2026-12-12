// Output area: header (current task + default-save formats), ASR and corrected text side by side.
import { useRef } from "react";
import { AlertTriangleIcon, CheckIcon, FileTextIcon, GlobeIcon, SparklesIcon } from "lucide-react";

import { ResizeHandle } from "./ResizeHandle";
import { TranscriptPanel, type Tone } from "./TranscriptPanel";
import { isNumber, usePersistentState } from "../hooks/usePersistentState";
import { useSaveStore } from "../hooks/useSaveStore";
import { EXPORT_FORMATS, type ExportFormat, type TaskSnapshot } from "../lib/api";
import { getSourceLabel } from "../lib/constants";
import { useLocaleStore, useT, type Locale, type Messages } from "../lib/i18n";
import { taskStatusLabel } from "../lib/taskStatus";

const FORMAT_LABEL: Record<ExportFormat, string> = { txt: "TXT", srt: "SRT", md: "Markdown" };
const SPLIT_DEFAULT = 50; // ASR column share, percent
const clampSplit = (percent: number) => Math.round(Math.min(80, Math.max(20, percent)));

function rawColumn(task: TaskSnapshot, t: Messages, locale: Locale): { status: string; tone: Tone; text: string } {
  const asrDone = task.asr_progress >= 1;
  const status =
    task.status === "failed"
      ? t.recognitionFailed
      : task.status === "running" && !asrDone
        ? taskStatusLabel(task, t, locale)
        : asrDone
          ? t.status.completed
          : (t.status[task.status] ?? task.status);
  return {
    status,
    tone: task.status === "failed" ? "error" : asrDone ? "success" : "default",
    text: task.raw_text ?? (task.correction_enabled ? "" : (task.result_text ?? "")),
  };
}

function correctedStatus(task: TaskSnapshot, t: Messages): string {
  if (!task.correction_enabled) return t.notEnabled;
  if (task.status === "completed") return t.correctionDone;
  if (task.status === "running" && (task.phase === "correcting" || task.result_text))
    return `${t.correcting} ${Math.round(task.correction_progress * 100)}%`;
  if (task.status === "running" || task.status === "queued") return t.waitingCorrection;
  return t.status[task.status] ?? task.status;
}

interface TaskViewProps {
  /** absent until a task is started or picked in the list */
  task?: TaskSnapshot;
  /** correction mode is on in Settings: the corrected panel is shown only then */
  correctionOn: boolean;
  /** correction is on and usable (API key set): new tasks will be corrected */
  correctionActive: boolean;
}

export function TaskView({ task, correctionOn, correctionActive }: TaskViewProps): JSX.Element {
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const formats = useSaveStore((state) => state.formats);
  const toggleFormat = useSaveStore((state) => state.toggleFormat);
  const saveTask = useSaveStore((state) => state.saveTask);
  const saveResult = useSaveStore((state) => (task ? state.results[task.id] : undefined));
  const [split, setSplit] = usePersistentState("echosmith-output-split", SPLIT_DEFAULT, isNumber);
  const columnsRef = useRef<HTMLDivElement | null>(null);

  const running = task?.status === "running" || task?.status === "queued";
  const finished = task?.status === "completed" || task?.status === "cancelled";
  // Lighting a format also saves it for a task that has already finished (it missed the auto-save).
  const handleToggle = (format: ExportFormat) => {
    const lighting = !formats.includes(format);
    toggleFormat(format);
    if (lighting && task && finished) void saveTask(task, [format]);
  };

  const raw = task ? rawColumn(task, t, locale) : { status: t.waitingTask, tone: "default" as Tone, text: "" };
  const corrected = task ? task.correction_enabled : correctionActive;
  const correctedText = task?.correction_enabled ? (task.result_text ?? "") : "";
  const showCorrection = correctionOn;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <header className="liquid-panel flex flex-wrap items-center gap-3 !rounded-[24px] px-5 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {task?.source.type === "url" ? (
            <GlobeIcon className="h-4 w-4 flex-shrink-0 text-slate-500" />
          ) : (
            <FileTextIcon className="h-4 w-4 flex-shrink-0 text-slate-500" />
          )}
          {task ? (
            <>
              <h2 className="truncate text-base font-semibold text-slate-950 dark:text-white" title={getSourceLabel(task.source, 400)}>
                {getSourceLabel(task.source, 80) || task.id.slice(0, 8)}
              </h2>
              <span
                className={`status-pill flex-shrink-0 ${task.status === "completed" ? "status-pill-success" : task.status === "failed" ? "status-pill-danger" : ""}`}
              >
                {taskStatusLabel(task, t, locale)}
              </span>
              {task.correction_failed_batches > 0 && (
                <span className="status-pill flex-shrink-0 bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <AlertTriangleIcon className="h-3 w-3" />
                  {t.correctionFailedBatches(task.correction_failed_batches)}
                </span>
              )}
            </>
          ) : (
            <h2 className="truncate text-base font-semibold text-slate-950 dark:text-white">{t.outputTitle}</h2>
          )}
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400" title={t.defaultSaveHint}>
            {t.defaultSave}
          </span>
          <div className="lg-track flex items-center gap-0.5 rounded-xl p-0.5" role="group" aria-label={t.defaultSave}>
            {EXPORT_FORMATS.map((format) => {
              const lit = formats.includes(format);
              return (
                <button
                  key={format}
                  type="button"
                  aria-pressed={lit}
                  title={lit && formats.length === 1 ? t.keepOneFormat : t.defaultSaveHint}
                  onClick={() => handleToggle(format)}
                  className={`inline-flex h-7 items-center gap-1 rounded-[10px] px-2.5 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-base ease-fluid ${
                    lit
                      ? "lg-rim lg-thumb text-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
                  }`}
                >
                  {lit && <CheckIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />}
                  {FORMAT_LABEL[format]}
                </button>
              );
            })}
          </div>
        </div>
        {saveResult && (
          <p
            className={`w-full truncate text-xs ${saveResult.error ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-300"}`}
            title={saveResult.error ?? saveResult.paths.join("\n")}
          >
            {saveResult.error
              ? `${t.exportFailed}: ${saveResult.error}`
              : t.savedFiles(saveResult.paths.map((p) => p.split(/[\\/]/).pop()).join(", "))}
          </p>
        )}
      </header>

      {task?.error && (
        <div className="r-inner border border-red-500/15 bg-red-500/10 px-4 py-2 text-sm text-red-700 dark:text-red-200">
          {task.error}
        </div>
      )}

      <div ref={columnsRef} className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0" style={{ flex: showCorrection ? `0 0 ${split}%` : "1 1 0%" }}>
          <TranscriptPanel
            icon={<FileTextIcon className="h-4 w-4 flex-shrink-0 text-slate-500 dark:text-slate-300" />}
            title={t.rawTitle}
            subtitle={t.rawSubtitle}
            status={raw.status}
            tone={raw.tone}
            progress={task ? (task.status === "queued" ? 0 : task.asr_progress) : null}
            text={raw.text}
            emptyText={!task ? t.selectOrCreateTask : running ? t.rawEmptyWithTask : ""}
            live={running}
            resetKey={task?.id ?? ""}
            hero={!showCorrection}
          />
        </div>
        {showCorrection && (
          <>
            <ResizeHandle
              label={t.resizeHint}
              value={split}
              onDrag={(x) => {
                const box = columnsRef.current?.getBoundingClientRect();
                if (box && box.width > 0) setSplit(clampSplit(((x - box.left) / box.width) * 100));
              }}
              onStep={(d) => setSplit(clampSplit(split + d * 2))}
              onReset={() => setSplit(SPLIT_DEFAULT)}
            />
            <div className="min-h-0 min-w-0 flex-1">
              <TranscriptPanel
                icon={<SparklesIcon className={`h-4 w-4 flex-shrink-0 ${corrected ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`} />}
                title={t.correctedTitle}
                subtitle={corrected ? t.correctedSubtitleOn : t.correctedSubtitleOff}
                status={task ? correctedStatus(task, t) : corrected ? t.waitingTask : t.notEnabled}
                tone={task?.correction_enabled && task.status === "completed" ? "success" : "default"}
                progress={task?.correction_enabled ? task.correction_progress : null}
                text={correctedText}
                emptyText={
                  !corrected
                    ? task
                      ? t.correctionOffForTask
                      : t.correctionDisabledHint
                    : !task
                      ? t.selectOrCreateTask
                      : running
                        ? t.correctedPending
                        : t.correctedEmpty
                }
                live={running}
                resetKey={task?.id ?? ""}
                hero
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

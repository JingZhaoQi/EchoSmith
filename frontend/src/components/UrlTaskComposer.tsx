// URL-based task creation form for EchoSmith online video transcription.
import { FormEvent, useCallback, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  LinkIcon,
  PlayIcon,
  ClipboardPasteIcon,
  VideoIcon,
  Music2Icon,
  CheckCircle2Icon,
  DownloadIcon,
  BadgeCheckIcon,
} from "lucide-react";

import { TaskRow } from "./TaskRow";
import { Button } from "./ui/button";
import { createTaskFromUrl, deleteTask, downloadMedia, errorMessage } from "../lib/api";
import { getSourceLabel } from "../lib/constants";
import { useTasksStore } from "../hooks/useTasksStore";
import { localizeBackendMessage, useLocaleStore, useT, type Messages } from "../lib/i18n";

function extractUrl(text: string): string {
  const m = text.match(/https?:\/\/[^\s<>"']+/);
  return m ? m[0].replace(/[,.;:!?。，；：！？]+$/, "") : text.trim();
}

function detectPlatform(text: string, t: Messages): { name: string; hint: string } {
  const value = text.toLowerCase();
  if (!value.trim()) return { name: t.platformWaiting, hint: t.platformWaitingHint };
  if (value.includes("bilibili.com") || value.includes("b23.tv")) {
    return { name: "Bilibili", hint: t.platformBilibiliHint };
  }
  if (value.includes("youtube.com") || value.includes("youtu.be")) {
    return { name: "YouTube", hint: t.platformYoutubeHint };
  }
  if (value.includes("douyin.com") || value.includes("iesdouyin.com")) {
    return { name: t.platformDouyin, hint: t.platformDouyinHint };
  }
  if (value.includes("x.com") || value.includes("twitter.com")) {
    return { name: "Twitter/X", hint: t.platformXHint };
  }
  return { name: t.platformGeneric, hint: t.platformGenericHint };
}

export function UrlTaskComposer(): JSX.Element {
  const [url, setUrl] = useState("");
  const [dlProgress, setDlProgress] = useState<{ ratio: number; message: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);

  const upsertTask = useTasksStore((state) => state.upsertTask);
  const selectTask = useTasksStore((state) => state.selectTask);
  const removeTask = useTasksStore((state) => state.removeTask);
  const allTasks = useTasksStore((state) => state.tasks);
  const urlTasks = Object.values(allTasks)
    .filter((task) => task.source.type === "url")
    .sort((a, b) => b.created_at - a.created_at);

  const mutation = useMutation({
    mutationFn: async (videoUrl: string) => {
      const taskId = await createTaskFromUrl(videoUrl);

      const now = Date.now() / 1000;
      upsertTask({
        id: taskId,
        status: "queued",
        progress: 0,
        message: "",
        phase: "queued",
        asr_progress: 0,
        correction_enabled: false,
        correction_progress: 0,
        correction_failed_batches: 0,
        source: { type: "url", url: videoUrl, name: videoUrl },
        created_at: now,
        updated_at: now,
      });

      selectTask(taskId);
      return taskId;
    },
    onSuccess: () => {
      setUrl("");
    },
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const dlMutation = useMutation({
    mutationFn: async ({ rawUrl, mode }: { rawUrl: string; mode: "video" | "audio" }) => {
      const { downloadDir } = await import("@tauri-apps/api/path");
      const saveDir = await downloadDir();
      setDlProgress({ ratio: 0, message: t.preparingDownload });
      return downloadMedia(rawUrl, saveDir, mode, (ratio, message) => {
        setDlProgress({ ratio, message });
      });
    },
    onSuccess: (data) => {
      setDlProgress(null);
      showToast(t.savedToDownloads(data.filename));
    },
    onError: () => {
      setDlProgress(null);
    },
  });

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(extractUrl(text));
    } catch {
      // Clipboard access denied - ignore
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    mutation.mutate(trimmed);
  };

  const handleDownload = (mode: "video" | "audio") => {
    const trimmed = url.trim();
    if (!trimmed) return;
    dlMutation.mutate({ rawUrl: trimmed, mode });
  };

  const canStart = url.trim().length > 0 && !mutation.isPending;
  const canDownload = url.trim().length > 0 && !dlMutation.isPending;
  const platform = detectPlatform(url, t);

  return (
    <form
      className="liquid-panel flex h-full min-h-0 flex-col gap-4 overflow-y-auto p-3"
      onSubmit={handleSubmit}
    >
      <div className="px-2 pt-2">
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">{t.urlTitle}</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.urlSubtitle}
        </p>
      </div>

      {/* URL input */}
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="video-url" className="mb-2 block px-1 text-sm font-medium text-slate-900 dark:text-white">
            {t.videoLink}
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="video-url"
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t.urlPlaceholder}
                className="glass-field w-full rounded-2xl py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 transition-all focus:outline-none focus:ring-2 focus:ring-sky-500/30 dark:placeholder:text-slate-500"
              />
            </div>
            <button
              type="button"
              onClick={handlePaste}
              className="glass-field rounded-2xl px-3 py-2.5 text-slate-600 transition-colors duration-press ease-fluid hover:bg-[color:var(--inner-tint-hover)] dark:text-slate-300"
              title={t.pasteFromClipboard}
              aria-label={t.pasteFromClipboard}
            >
              <ClipboardPasteIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Supported platforms hint */}
        <div className="glass-field rounded-2xl px-4 py-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
              <BadgeCheckIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {platform.name}
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {platform.hint}
              </p>
            </div>
          </div>
        </div>

        {/* Progress hints */}
        {mutation.isPending && (
          <div className="flex items-center gap-2 rounded-2xl border border-sky-500/10 bg-sky-500/5 px-4 py-3 dark:bg-sky-400/5">
            <div className="h-4 w-4 flex-shrink-0 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
            <p className="text-xs text-sky-700 dark:text-sky-300">
              {t.creatingTaskHint}
            </p>
          </div>
        )}

        {/* Download progress bar */}
        {dlMutation.isPending && dlProgress && (
          <div className="rounded-2xl border border-emerald-500/10 bg-emerald-500/5 px-4 py-3 dark:bg-emerald-400/5">
            <div className="flex items-center gap-2 mb-2">
              <DownloadIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <p className="text-xs text-emerald-700 dark:text-emerald-300 flex-1">
                {localizeBackendMessage(dlProgress.message, locale)}
              </p>
            </div>
            <div className="h-1.5 rounded-full bg-emerald-200/60 dark:bg-emerald-900/40 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-300 ease-out"
                style={{ width: `${Math.min(dlProgress.ratio * 100, 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Transcribe button */}
      <div className="flex flex-col gap-2 mt-4">
        <Button
          type="submit"
          variant="default"
          className="gap-2 w-full"
          disabled={!canStart}
        >
          <PlayIcon className="h-4 w-4" />
          {mutation.isPending ? t.creating : t.startTranscription}
        </Button>

        {/* Download buttons */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="gap-1.5 flex-1"
            disabled={!canDownload}
            onClick={() => handleDownload("video")}
          >
            <VideoIcon className="h-4 w-4" />
            {t.downloadVideo}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="gap-1.5 flex-1"
            disabled={!canDownload}
            onClick={() => handleDownload("audio")}
          >
            <Music2Icon className="h-4 w-4" />
            {t.downloadAudio}
          </Button>
        </div>
      </div>

      {mutation.isError && (
        <p className="text-xs text-red-600 dark:text-red-400">
          {errorMessage(mutation.error) || t.createTaskFailed}
        </p>
      )}
      {dlMutation.isError && (
        <p className="text-xs text-red-600 dark:text-red-400">
          {errorMessage(dlMutation.error) || t.downloadFailed}
        </p>
      )}

      {urlTasks.length > 0 && (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
          {urlTasks.map((task) => (
            <TaskRow
              key={task.id}
              name={getSourceLabel(task.source, 60) || task.id.slice(0, 8)}
              task={task}
              error={task.status === "failed" ? (task.error ?? undefined) : undefined}
              isUrl
              onRemove={() => void deleteTask(task.id).catch(() => undefined).then(() => removeTask(task.id))}
            />
          ))}
          </AnimatePresence>
        </ul>
      )}

      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            className="fixed bottom-6 left-1/2 z-50"
            initial={{ opacity: 0, y: 12, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 8, x: "-50%" }}
            transition={{ duration: 0.21, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="liquid-panel grainy flex min-w-[320px] max-w-[480px] items-center gap-2 !rounded-2xl px-5 py-2.5 text-slate-800 backdrop-blur-2xl dark:text-slate-100">
              <CheckCircle2Icon className="h-3.5 w-3.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs">{toast}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  );
}

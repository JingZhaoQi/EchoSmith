// Settings drawer: every change is saved right away (text fields after a short pause or on leaving the field).
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CheckIcon,
  XIcon,
  LoaderIcon,
  RotateCcwIcon,
  SunIcon,
  MoonIcon,
  MonitorIcon,
  PlugZapIcon,
  AlertTriangleIcon,
} from "lucide-react";

import { HotwordEditor } from "./HotwordEditor";
import { UpdateSection } from "./UpdateControls";
import { Button } from "./ui/button";
import {
  fetchSettings,
  updateSettings,
  resetApiUsage,
  testCorrection,
  errorMessage,
  type CorrectionConfig,
  type CorrectionTestResult,
  type ApiUsageStats,
} from "../lib/api";
import { useLocaleStore, useT } from "../lib/i18n";

export interface CorrectionState {
  /** correction mode is on (the corrected panel is shown) */
  on: boolean;
  /** on and usable (API key set): new tasks will be corrected */
  ready: boolean;
}

interface SettingsPanelProps {
  onClose: () => void;
  /** called after every save with the correction state the app depends on */
  onSaved?: (correction: CorrectionState) => void;
  theme: "light" | "dark" | "system";
  onThemeChange: (theme: "light" | "dark" | "system") => void;
}

type CorrectionMode = "none" | "cloud_api";
type ApiProvider = CorrectionConfig["api_provider"];

const TYPING_SAVE_DELAY_MS = 600;
const FLUID = [0.22, 1, 0.36, 1] as const;
type SaveState = "idle" | "saving" | "saved";

const PROVIDER_DEFAULTS: Record<ApiProvider, { model: string; baseUrl: string }> = {
  doubao: { model: "doubao-seed-2-0-lite-260215", baseUrl: "" },
  openai: { model: "gpt-4o-mini", baseUrl: "" },
  anthropic: { model: "claude-sonnet-4-20250514", baseUrl: "" },
  deepseek: { model: "deepseek-v4-flash", baseUrl: "" },
  custom: { model: "", baseUrl: "" },
};

export function SettingsPanel({
  onClose,
  onSaved,
  theme,
  onThemeChange,
}: SettingsPanelProps): JSX.Element {
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);
  const [mode, setMode] = useState<CorrectionMode>("none");
  const [provider, setProvider] = useState<ApiProvider>("openai");
  const [apiKey, setApiKey] = useState(""); // only what the user types; the saved key never enters the input
  const [maskedKey, setMaskedKey] = useState("");
  const [apiKeySet, setApiKeySet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiModel, setApiModel] = useState("gpt-4o-mini");
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [usage, setUsage] = useState<ApiUsageStats>({ total_calls: 0, total_segments: 0, failed_calls: 0 });
  // null: not run (or settings changed since); "running"; or the last result
  const [test, setTest] = useState<CorrectionTestResult | "running" | null>(null);
  const testRun = useRef(0); // bumped by every edit, so a result for older settings is dropped
  const savesDone = useRef<Promise<boolean>>(Promise.resolve(true));
  const [confirmClearKey, setConfirmClearKey] = useState(false);
  const pending = useRef<Partial<CorrectionConfig>>({}); // typed edits not yet saved
  const typingTimer = useRef<ReturnType<typeof setTimeout>>();
  const savedTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    fetchSettings()
      .then((s) => {
        const c = s.correction;
        setMode(c.mode);
        setProvider(c.api_provider);
        setMaskedKey(c.api_key);
        setApiKeySet(c.api_key_set);
        setApiModel(c.api_model);
        setApiBaseUrl(c.api_base_url);
        setUsage(s.api_usage ?? { total_calls: 0, total_segments: 0, failed_calls: 0 });
      })
      .catch((e) => setError(errorMessage(e)));

    return () => {
      clearTimeout(typingTimer.current);
      clearTimeout(savedTimer.current);
    };
  }, []);

  /** Send only the changed fields; the server echoes the full settings back. */
  const save = useCallback(
    async (changes: Partial<CorrectionConfig>): Promise<boolean> => {
      setSaveState("saving");
      setError(null);
      try {
        const result = await updateSettings({ correction: changes });
        const c = result.correction;
        setApiKeySet(c.api_key_set);
        setMaskedKey(c.api_key);
        setUsage(result.api_usage ?? { total_calls: 0, total_segments: 0, failed_calls: 0 });
        onSaved?.({ on: c.mode !== "none", ready: c.mode !== "none" && c.api_key_set });
        setSaveState("saved");
        clearTimeout(savedTimer.current);
        savedTimer.current = setTimeout(() => setSaveState("idle"), 1500);
        return true;
      } catch (err) {
        setSaveState("idle");
        setError(errorMessage(err));
        return false;
      }
    },
    [onSaved]
  );

  /** Save typed edits now (pause in typing, leaving a field, closing the panel).
   *  Saves run one after another; resolves when every save so far has finished, with the last one's success. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(typingTimer.current);
    const changes = pending.current;
    pending.current = {};
    if (Object.keys(changes).length) savesDone.current = savesDone.current.then(() => save(changes));
    return savesDone.current;
  }, [save]);

  const edit = (changes: Partial<CorrectionConfig>, immediate = false) => {
    testRun.current += 1; // a result describes the settings it was run with
    setTest(null);
    pending.current = { ...pending.current, ...changes };
    clearTimeout(typingTimer.current);
    if (immediate) void flush();
    else typingTimer.current = setTimeout(() => void flush(), TYPING_SAVE_DELAY_MS);
  };

  const commitKey = () => {
    const key = apiKey.trim();
    if (!key) return;
    setApiKey("");
    edit({ api_key: key }, true);
    // a key that failed to save goes back into the field rather than vanishing (it is never shown again)
    void savesDone.current.then((ok) => !ok && setApiKey((typed) => typed || key));
  };

  const close = useCallback(() => {
    // the key is saved on leaving its field; closing also counts as leaving
    const key = apiKey.trim();
    if (key) pending.current = { ...pending.current, api_key: key };
    void flush().finally(onClose);
  }, [apiKey, flush, onClose]);

  useEffect(() => {
    // Esc while composing with an input method cancels the composition, not the drawer
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.isComposing && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const handleProviderChange = (newProvider: ApiProvider) => {
    // keep a model name the user typed; replace only the previous provider's default
    const model = !apiModel || apiModel === PROVIDER_DEFAULTS[provider].model ? PROVIDER_DEFAULTS[newProvider].model : apiModel;
    const baseUrl = newProvider === "custom" ? apiBaseUrl : "";
    setProvider(newProvider);
    setApiModel(model);
    setApiBaseUrl(baseUrl);
    edit({ api_provider: newProvider, api_model: model, api_base_url: baseUrl }, true);
  };

  /** Save what was typed, then make one real correction request with it. */
  const runTest = async () => {
    const run = testRun.current;
    const key = apiKey.trim();
    if (key) {
      setApiKey("");
      pending.current = { ...pending.current, api_key: key };
    }
    setTest("running");
    if (!(await flush())) {
      // the save error is shown at the top; never test settings that were not stored
      if (key) setApiKey(key);
      if (run === testRun.current) setTest(null);
      return;
    }
    let result: CorrectionTestResult;
    try {
      result = await testCorrection();
    } catch (err) {
      result = { ok: false, kind: "local", latency_ms: 0, input: "", reply: "", status: null, detail: errorMessage(err), url: "" };
    }
    if (run === testRun.current) setTest(result);
  };

  const clearKey = () => {
    if (!confirmClearKey) {
      setConfirmClearKey(true);
      setTimeout(() => setConfirmClearKey(false), 3000);
      return;
    }
    setConfirmClearKey(false);
    setApiKey("");
    edit({ api_key: "" }, true);
  };

  const handleResetUsage = async () => {
    try {
      const result = await resetApiUsage();
      setUsage(result.api_usage);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  // what still stops correction from working, as the status bar says it (null: nothing)
  const missing = !apiKeySet
    ? t.needApiKey
    : provider === "custom" && (!apiBaseUrl.trim() || !apiModel.trim())
      ? t.needCustomFields
      : null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      <motion.div
        className="absolute inset-0 bg-slate-900/15 dark:bg-black/30"
        onClick={close}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.21, ease: FLUID }}
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={t.settings}
        className="glass-sheet grainy relative w-full max-w-2xl overflow-y-auto"
        initial={{ x: 32, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 32, opacity: 0 }}
        transition={{ duration: 0.21, ease: FLUID }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[color:var(--divider)] bg-[color:var(--acrylic-solid)] px-6 py-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.settings}</h2>
            <span aria-live="polite" className="flex items-center gap-1 text-xs">
              {saveState === "saving" && (
                <span className="flex items-center gap-1 text-slate-400">
                  <LoaderIcon className="h-3 w-3 animate-spin" />
                  {t.saving}
                </span>
              )}
              {saveState === "saved" && (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckIcon className="h-3 w-3" />
                  {t.saved}
                </span>
              )}
              {error && <span className="text-red-600 dark:text-red-400">{error}</span>}
            </span>
          </div>
          <button
            onClick={close}
            aria-label={t.close}
            title={t.close}
            className="rounded-lg p-1.5 transition-colors duration-press ease-fluid hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Status bar */}
          <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors duration-base ease-fluid ${
            mode === "cloud_api" && !missing
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : mode === "cloud_api"
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                : "glass-field text-slate-500 dark:text-slate-400"
          }`}>
            <div className={`h-2 w-2 rounded-full ${
              mode === "cloud_api" && !missing ? "bg-emerald-500" : mode === "cloud_api" ? "bg-amber-500" : "bg-slate-400"
            }`} />
            {mode === "none" ? t.correctionOff : (missing ?? t.correctionOn)}
          </div>

          {/* Appearance */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.appearance}
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {([
                { value: "light" as const, label: t.themeLight, icon: SunIcon },
                { value: "dark" as const, label: t.themeDark, icon: MoonIcon },
                { value: "system" as const, label: t.themeSystem, icon: MonitorIcon },
              ]).map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onThemeChange(value)}
                  data-on={theme === value}
                  aria-pressed={theme === value}
                  className="choice flex items-center justify-center gap-1.5 px-3 py-2"
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Language */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.language}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {([
                { value: "zh" as const, label: "中文" },
                { value: "en" as const, label: "English" },
              ]).map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLocale(value)}
                  data-on={locale === value}
                  aria-pressed={locale === value}
                  className="choice flex items-center justify-center px-3 py-2"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Correction Mode */}
          <section>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
              {t.correctionMode}
            </h3>
            <div className="space-y-2">
              {([
                { value: "none" as CorrectionMode, label: t.modeNone, desc: t.modeNoneDesc },
                { value: "cloud_api" as CorrectionMode, label: t.modeCloud, desc: t.modeCloudDesc },
              ]).map((opt) => (
                <label
                  key={opt.value}
                  data-on={mode === opt.value}
                  className="choice flex cursor-pointer items-start gap-3 p-3"
                >
                  <input
                    type="radio"
                    name="correction-mode"
                    value={opt.value}
                    checked={mode === opt.value}
                    onChange={() => {
                      setMode(opt.value);
                      edit({ mode: opt.value }, true);
                    }}
                    className="mt-0.5 accent-sky-600"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">{opt.label}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Cloud API Config */}
          {mode === "cloud_api" && (
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t.cloudConfig}
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.provider}
                </label>
                <select
                  value={provider}
                  onChange={(e) => handleProviderChange(e.target.value as ApiProvider)}
                  className="field-input"
                >
                  <option value="doubao">{t.providerDoubao}</option>
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="deepseek">DeepSeek</option>
                  <option value="custom">{t.providerCustom}</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="api-key" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                    API Key
                  </label>
                  {apiKeySet && (
                    <button
                      type="button"
                      onClick={clearKey}
                      className={`text-xs underline-offset-2 transition-colors duration-press ease-fluid hover:underline ${
                        confirmClearKey ? "font-medium text-red-600 dark:text-red-400" : "text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                      }`}
                    >
                      {confirmClearKey ? t.clearKeyConfirm : t.clearKey}
                    </button>
                  )}
                </div>
                <input
                  id="api-key"
                  type="password"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  onBlur={commitKey}
                  onKeyDown={(e) => e.key === "Enter" && commitKey()}
                  placeholder={apiKeySet ? `${maskedKey} · ${t.apiKeySetPlaceholder}` : t.apiKeyPlaceholder}
                  className="field-input"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.modelName}
                </label>
                <input
                  type="text"
                  value={apiModel}
                  onChange={(e) => {
                    setApiModel(e.target.value);
                    edit({ api_model: e.target.value });
                  }}
                  onBlur={() => void flush()}
                  placeholder={t.modelName}
                  className="field-input"
                />
              </div>

              {provider === "custom" && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    API Base URL
                  </label>
                  <input
                    type="text"
                    value={apiBaseUrl}
                    onChange={(e) => {
                      setApiBaseUrl(e.target.value);
                      edit({ api_base_url: e.target.value });
                    }}
                    onBlur={() => void flush()}
                    placeholder="https://api.example.com/v1"
                    className="field-input"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => void runTest()} disabled={test === "running"}>
                  {test === "running" ? <LoaderIcon className="h-4 w-4 animate-spin" /> : <PlugZapIcon className="h-4 w-4" />}
                  {test === "running" ? t.testRunning : t.testConnection}
                </Button>
                <div aria-live="polite">
                  <AnimatePresence mode="wait" initial={false}>
                    {test && test !== "running" && (
                      <motion.div
                        key={test.ok ? "ok" : `fail-${test.kind}-${test.status}`}
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, transition: { duration: 0.06 } }}
                        transition={{ duration: 0.21, ease: FLUID }}
                      >
                        <TestResult result={test} custom={provider === "custom"} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </section>
          )}

          {/* API Usage Stats */}
          {mode === "cloud_api" && (
            <section className="glass-field rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.apiUsage}
                </h3>
                <button
                  onClick={handleResetUsage}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                  title={t.resetUsage}
                >
                  <RotateCcwIcon className="h-3 w-3" />
                  {t.reset}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="text-center">
                  <div className="text-lg font-semibold text-slate-900 dark:text-white">{usage.total_calls}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.totalCalls}</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-semibold text-slate-900 dark:text-white">{usage.total_segments}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.correctedSegments}</div>
                </div>
                <div className="text-center">
                  <div className={`text-lg font-semibold ${usage.failed_calls > 0 ? "text-red-500" : "text-slate-900 dark:text-white"}`}>
                    {usage.failed_calls}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.failedCalls}</div>
                </div>
              </div>
            </section>
          )}

          <HotwordEditor correctionOn={mode !== "none"} />

          <UpdateSection />
        </div>
      </motion.div>
    </div>
  );
}

function TestResult({ result, custom }: { result: CorrectionTestResult; custom: boolean }): JSX.Element {
  const t = useT();
  if (result.ok) {
    return (
      <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
        <div className="flex items-center gap-1.5 font-medium">
          <CheckIcon className="h-3.5 w-3.5" />
          {t.testOk((result.latency_ms / 1000).toFixed(1))}
        </div>
        <p className="mt-1 select-text break-all text-emerald-900/80 dark:text-emerald-200/80">
          {t.testExchange(result.input, result.reply)}
        </p>
      </div>
    );
  }
  const headline = result.kind === "http" && result.status ? t.testHttpHint(result.status, custom) : t.testFail(result.kind, custom);
  // raw detail is shown where it helps: what the server said, or the transport error
  const showDetail = result.detail && ["http", "network", "timeout", "protocol", "local"].includes(result.kind);
  return (
    <div className="space-y-1 rounded-xl bg-red-500/10 px-3 py-2 text-xs text-red-800 dark:text-red-300">
      <div className="flex items-start gap-1.5 font-medium">
        <AlertTriangleIcon className="mt-px h-3.5 w-3.5 flex-shrink-0" />
        {headline}
      </div>
      {result.url && <p className="select-text break-all text-red-900/70 dark:text-red-200/70">{t.testEndpoint(result.url)}</p>}
      {showDetail && (
        <p className="select-text break-all font-mono text-[11px] text-red-900/70 dark:text-red-200/70">
          {result.kind === "http" || result.kind === "protocol" ? t.testServerSaid(result.detail) : result.detail}
        </p>
      )}
    </div>
  );
}

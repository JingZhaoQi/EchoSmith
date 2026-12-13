// UI localization: zh/en dictionaries plus a persisted locale store.
import { create } from "zustand";

export type Locale = "zh" | "en";

const STORAGE_KEY = "echosmith-locale";

const zh = {
  appSubtitle: "本地媒体下载、转写、纠错与导出中心",
  switchToLight: "切换浅色模式",
  switchToDark: "切换深色模式",
  switchLanguage: "Switch to English",
  languageButton: "EN",
  openSettings: "打开设置",
  settings: "设置",
  tabBatch: "本地批量",
  tabUrl: "在线视频",

  status: {
    queued: "排队中",
    running: "进行中",
    paused: "暂停中",
    completed: "已完成",
    failed: "失败",
    cancelled: "已停止",
  } as Record<string, string>,

  resume: "继续",
  pause: "暂停",
  remove: "移除",

  // Transcript panels
  waitingTask: "等待任务",
  recognitionFailed: "识别失败",
  transcribing: "转写中",
  rawTitle: "ASR 原文",
  rawSubtitle: "本地识别结果，未经大模型纠错",
  rawEmptyWithTask: "原文会随着转写进度显示在这里。",
  selectOrCreateTask: "在左侧添加文件或粘贴链接开始转写；点左侧列表中的一项查看它的结果。",
  notEnabled: "未启用",
  correctionDone: "智能纠错完成",
  correcting: "智能纠错中",
  waitingCorrection: "等待纠错开始",
  correctedTitle: "智能纠错结果",
  correctedSubtitleOn: "大模型纠错文本，边转写边流式输出",
  correctedSubtitleOff: "未配置 API Key，导出将使用 ASR 原文",
  correctionDisabledHint: "未启用智能纠错。在「设置」中配置大模型 API Key 后，这里会显示纠错结果。",
  correctedEmpty: "纠错结果会显示在这里。",
  correctedPending: "转写进行中，纠错结果会随批次完成逐步显示。",
  copied: "已复制",
  copy: "复制",

  // Batch composer
  unsupportedFormat: "不支持的文件格式，请选择音视频文件",
  batchTitle: "本地媒体批量处理",
  batchSubtitle: "选择多个音视频文件，自动转写并保存到源文件目录",
  dropToAdd: "松开以添加文件",
  clickOrDrag: "点击选择或拖拽文件到此处",
  supportedFormats: "支持 MP3 / WAV / M4A / MP4 / MOV 等常见格式",
  allDone: "全部完成",
  resumeBatch: (n: number) => `继续转写 (余 ${n} 个)`,
  startBatch: (n: number) => `开始转写 (${n} 个文件)`,

  // URL composer
  platformWaiting: "等待链接",
  platformWaitingHint: "支持粘贴完整分享文本",
  platformBilibiliHint: "已启用 B 站请求头、超时和重试策略",
  platformYoutubeHint: "如需登录视频，请先在浏览器登录",
  platformDouyin: "抖音",
  platformDouyinHint: "会自动解析分享文本中的短链接",
  platformXHint: "公开媒体可直接下载，受限媒体需要登录状态",
  platformGeneric: "通用视频链接",
  platformGenericHint: "由 yt-dlp 自动识别平台",
  preparingDownload: "准备下载…",
  savedToDownloads: (name: string) => `已保存到 Downloads 目录：${name}`,
  urlTitle: "在线视频采集",
  urlSubtitle: "粘贴视频链接，自动下载音频并转写为文字",
  videoLink: "视频链接",
  urlPlaceholder: "粘贴视频链接或分享文本…",
  pasteFromClipboard: "从剪贴板粘贴",
  creatingTaskHint: "正在创建任务，请在右侧面板查看进度…",
  creating: "创建中…",
  startTranscription: "开始转写",
  downloadVideo: "下载视频",
  downloadAudio: "下载音频",
  createTaskFailed: "创建任务失败",
  downloadFailed: "下载失败",

  // Settings
  correctionOff: "纠错已关闭",
  correctionOn: "纠错已开启",
  needApiKey: "需要配置 API Key",
  appearance: "外观",
  language: "语言",
  themeLight: "浅色",
  themeDark: "深色",
  themeSystem: "系统",
  correctionMode: "纠错模式",
  modeNone: "关闭",
  modeNoneDesc: "不进行纠错，直接输出转写结果",
  modeCloud: "云端 API 纠错",
  modeCloudDesc: "调用 OpenAI / Anthropic / DeepSeek 等大模型纠错",
  cloudConfig: "云端 API 配置",
  provider: "服务商",
  providerDoubao: "豆包（火山引擎）",
  providerCustom: "自定义（OpenAI 兼容）",
  apiKeySetPlaceholder: "已设置（输入新值覆盖）",
  apiKeyPlaceholder: "输入 API Key",
  modelName: "模型名称",
  saving: "保存中…",
  saved: "已保存",
  apiUsage: "API 调用统计",
  resetUsage: "重置统计",
  reset: "重置",
  totalCalls: "总调用次数",
  correctedSegments: "纠错段数",
  failedCalls: "失败次数",
  hotwords: "热词表",
  hotwordsDesc: "智能纠错时，遇到发音相近的错误会优先改成这些写法。适合放堂会名、人名、少见术语。",
  hotwordsImport: "导入",
  hotwordsExport: "导出",
  hotwordsClear: "清空",
  hotwordsClearConfirm: "确认清空？",
  hotwordsAdd: "添加",
  hotwordsAddPlaceholder: "添加热词",
  hotwordsSearch: "搜索热词",
  hotwordsExists: (w: string) => `「${w}」已在热词表中`,
  hotwordsImported: (n: number) => `新增 ${n} 个热词（已有的自动跳过）`,
  hotwordsNothingNew: "文件里没有新的热词",
  hotwordsEmpty: "热词表为空",
  hotwordsNoMatch: "没有匹配的热词",
  hotwordUnused: "超出长度上限，纠错时不使用",
  importHotwords: "导入热词文件",
  hotwordsLoaded: (n: number) => `${n} 个`,
  hotwordsFormatHint: "支持 .txt 文件，每行一个词，或用逗号分隔",
  hotwordsOverBudget: (n: number) => `热词表总长度超过上限，纠错时只使用前 ${n} 个；请删减不常用的词。`,
  hotwordsNeedCorrection: "热词在智能纠错时生效；当前纠错已关闭，热词不会起作用。",

  // Output area & saving
  outputTitle: "转写结果",
  resizeHint: "拖动调整宽度，双击恢复默认",
  downloading: "下载中",
  close: "关闭",
  exportFailed: "导出失败",
  correctionOffForTask: "此任务未开启智能纠错。在「设置」中配置大模型 API Key 后，新任务会边转写边纠错。",
  correctionFailedBatches: (n: number) => `${n} 批纠错失败，已保留原文`,
  stopBatch: "停止",
  clearList: "清空列表",
  clearListConfirm: "再点一次清空：进行中的任务会停止，结果从列表移除",
  exportErrorPrefix: "自动保存失败：",
  defaultSave: "默认保存",
  defaultSaveHint: "点亮的格式会在任务完成时自动保存（本地文件存到源文件旁，在线视频存到「下载」文件夹）；对已完成的任务，点亮即立刻补存。可多选，至少保留一种。",
  savedFiles: (names: string) => `已保存：${names}`,
  keepOneFormat: "至少保留一种格式",
  clearKey: "清除 Key",
  testConnection: "测试连接",
  testRunning: "测试中…",
  testOk: (seconds: string) => `测试通过 · ${seconds} 秒`,
  testExchange: (input: string, reply: string) => `测试句「${input}」→ 模型改为「${reply}」`,
  testEndpoint: (url: string) => `请求地址：${url}`,
  testServerSaid: (detail: string) => `服务商返回：${detail}`,
  needCustomFields: "自定义服务商还需填写 API Base URL 和模型名称",
  clearKeyConfirm: "确认清除？",
  testFail: (kind: string, custom: boolean): string =>
    ({
      no_key: "请先填写 API Key",
      no_base_url: "请先填写 API Base URL（自定义服务商必填）",
      no_model: "请先填写模型名称",
      bad_url: "API Base URL 须以 http:// 或 https:// 开头",
      timeout: "等了 30 秒没有回音：检查网络或代理，或换用响应更快的模型",
      network: custom
        ? "连不上服务地址：检查 API Base URL、网络或代理"
        : "连不上服务商：检查网络或代理",
      local: "连不上本机的转写服务：请重启 EchoSmith",
      protocol: "对方返回的不是 OpenAI 兼容的流式对话格式：检查 API Base URL 是否指向 /v1 这类接口地址",
      reasoning_only: "模型只输出了思考过程、没有给出正文：换用非推理（非思考）对话模型",
      empty: "接口没有返回文本：确认这是 OpenAI 兼容的流式对话模型",
      truncated: "输出被截断：换用非推理（非思考）对话模型",
      http: "服务商拒绝了请求",
    })[kind] ?? kind,
  testHttpHint: (status: number, custom: boolean) =>
    status === 401
      ? "HTTP 401：API Key 无效或已过期，请核对后重填"
      : status === 403
        ? "HTTP 403：无权使用该模型，或当前网络所在地区受限"
        : status === 402
          ? "HTTP 402：账户余额不足，请先充值"
          : status === 404
            ? custom
              ? "HTTP 404：地址或模型名不对。核对服务商文档里的接口地址（不必写 /chat/completions）和模型名"
              : "HTTP 404：找不到该模型，请对照服务商控制台核对模型名称"
            : status === 400
              ? "HTTP 400：模型名称或请求参数不被接受，见下方服务商返回信息"
              : status === 429
                ? "HTTP 429：额度已用完或请求过于频繁"
                : status >= 500
                  ? `HTTP ${status}：服务商出错，稍后再试`
                  : status >= 300 && status < 400
                    ? `HTTP ${status}：地址发生了跳转，把 API Base URL 改成下方的新地址（通常是 https://）`
                    : `HTTP ${status}：请求被拒绝，见下方服务商返回信息`,

  // Error boundary
  appCrashed: "应用出错了",
  errorMessage: "错误信息：",
  reload: "重新加载",

  // Updates
  updateSection: "版本与更新",
  updateCurrent: (version: string) => `当前版本 ${version}`,
  updateCheck: "检查更新",
  updateChecking: "正在检查…",
  updateLatest: "已是最新版本",
  updateDownloading: (version: string, percent: number | null) =>
    percent === null ? `正在下载 ${version}…` : `正在下载 ${version} · ${percent}%`,
  updateReady: (version: string) => `${version} 已下载，点「重启并更新」完成安装`,
  updateInstalling: "正在安装更新，即将重启…",
  updateUpdating: "正在更新…",
  updateFailed: {
    check: "检查更新失败，请稍后重试",
    download: "下载更新失败，请稍后重试",
    install: "更新没有装上，仍是原来的版本，请重试",
    restart: "无法自动重启，请手动退出并重新打开 EchoSmith",
  },
  updateRetry: "重试",
  updateErrorDetails: "错误详情",
  updateRestart: "重启并更新",
  updateHeader: (version: string) => `重启并更新 ${version}`,
  updateWaitTasks: "有任务进行中，完成后可重启更新",
  updateAuto: "自动检查并下载更新",
  updateAutoDesc: "在后台下载新版本，不会自动重启",
  updateNotes: "更新内容",
};

export type Messages = typeof zh;

const en: Messages = {
  appSubtitle: "Local media download, transcription, correction & export",
  switchToLight: "Switch to light mode",
  switchToDark: "Switch to dark mode",
  switchLanguage: "切换为中文",
  languageButton: "中",
  openSettings: "Open settings",
  settings: "Settings",
  tabBatch: "Local Files",
  tabUrl: "Online Video",

  status: {
    queued: "Queued",
    running: "Running",
    paused: "Paused",
    completed: "Completed",
    failed: "Failed",
    cancelled: "Stopped",
  },

  resume: "Resume",
  pause: "Pause",
  remove: "Remove",

  waitingTask: "No task",
  recognitionFailed: "Recognition failed",
  transcribing: "Transcribing",
  rawTitle: "ASR Transcript",
  rawSubtitle: "Local recognition output, not corrected by LLM",
  rawEmptyWithTask: "The transcript will appear here as transcription progresses.",
  selectOrCreateTask: "Add files or paste a link on the left to start; click an item in the list to view its result.",
  notEnabled: "Disabled",
  correctionDone: "Correction complete",
  correcting: "Correcting",
  waitingCorrection: "Waiting for correction",
  correctedTitle: "Corrected Transcript",
  correctedSubtitleOn: "LLM-corrected text, streamed while transcribing",
  correctedSubtitleOff: "No API key configured; exports use the ASR transcript",
  correctionDisabledHint: "Smart correction is off. Configure an LLM API key in Settings to see corrected text here.",
  correctedEmpty: "Corrected text will appear here.",
  correctedPending: "Transcribing; corrected text will appear batch by batch.",
  copied: "Copied",
  copy: "Copy",

  unsupportedFormat: "Unsupported file format, please choose audio or video files",
  batchTitle: "Batch Local Media",
  batchSubtitle: "Pick multiple audio/video files; transcripts are saved next to the source files",
  dropToAdd: "Release to add files",
  clickOrDrag: "Click to choose or drag files here",
  supportedFormats: "Supports MP3 / WAV / M4A / MP4 / MOV and more",
  allDone: "All Done",
  resumeBatch: (n) => `Resume (${n} left)`,
  startBatch: (n) => `Transcribe ${n} file${n === 1 ? "" : "s"}`,

  platformWaiting: "Waiting for link",
  platformWaitingHint: "You can paste the full share text",
  platformBilibiliHint: "Bilibili headers, timeouts and retries enabled",
  platformYoutubeHint: "For sign-in-only videos, log in with your browser first",
  platformDouyin: "Douyin",
  platformDouyinHint: "Short links in share text are resolved automatically",
  platformXHint: "Public media downloads directly; restricted media needs a login",
  platformGeneric: "Generic video link",
  platformGenericHint: "Platform detected automatically by yt-dlp",
  preparingDownload: "Preparing download…",
  savedToDownloads: (name) => `Saved to Downloads: ${name}`,
  urlTitle: "Online Video",
  urlSubtitle: "Paste a video link to download its audio and transcribe it",
  videoLink: "Video Link",
  urlPlaceholder: "Paste a video link or share text…",
  pasteFromClipboard: "Paste from clipboard",
  creatingTaskHint: "Creating task, check progress in the right panel…",
  creating: "Creating…",
  startTranscription: "Start Transcription",
  downloadVideo: "Download Video",
  downloadAudio: "Download Audio",
  createTaskFailed: "Failed to create task",
  downloadFailed: "Download failed",

  correctionOff: "Correction is off",
  correctionOn: "Correction is on",
  needApiKey: "API key required",
  appearance: "Appearance",
  language: "Language",
  themeLight: "Light",
  themeDark: "Dark",
  themeSystem: "System",
  correctionMode: "Correction Mode",
  modeNone: "Off",
  modeNoneDesc: "No correction; output the raw transcript",
  modeCloud: "Cloud API Correction",
  modeCloudDesc: "Correct with LLMs such as OpenAI / Anthropic / DeepSeek",
  cloudConfig: "Cloud API Settings",
  provider: "Provider",
  providerDoubao: "Doubao (Volcengine)",
  providerCustom: "Custom (OpenAI-compatible)",
  apiKeySetPlaceholder: "Already set (enter a new value to replace)",
  apiKeyPlaceholder: "Enter API key",
  modelName: "Model",
  saving: "Saving…",
  saved: "Saved",
  apiUsage: "API Usage",
  resetUsage: "Reset usage",
  reset: "Reset",
  totalCalls: "Total calls",
  correctedSegments: "Segments corrected",
  failedCalls: "Failed calls",
  hotwords: "Hotwords",
  hotwordsDesc: "During smart correction, sound-alike errors are fixed to these spellings. Good for church names, people's names, rare terms.",
  hotwordsImport: "Import",
  hotwordsExport: "Export",
  hotwordsClear: "Clear",
  hotwordsClearConfirm: "Confirm clear?",
  hotwordsAdd: "Add",
  hotwordsAddPlaceholder: "Add a hotword",
  hotwordsSearch: "Search",
  hotwordsExists: (w) => `"${w}" is already in the list`,
  hotwordsImported: (n) => `Added ${n} hotword${n === 1 ? "" : "s"} (existing ones skipped)`,
  hotwordsNothingNew: "No new hotwords in that file",
  hotwordsEmpty: "The hotword list is empty",
  hotwordsNoMatch: "No matching hotwords",
  hotwordUnused: "Beyond the length limit; not used in correction",
  importHotwords: "Import Hotwords",
  hotwordsLoaded: (n) => `${n} term${n === 1 ? "" : "s"}`,
  hotwordsFormatHint: "Supports .txt files, one term per line or comma-separated",
  hotwordsOverBudget: (n) => `The list is longer than the limit; correction uses only the first ${n} terms. Remove rarely used ones.`,
  hotwordsNeedCorrection: "Hotwords are used by smart correction; correction is off, so they have no effect now.",

  outputTitle: "Transcript",
  resizeHint: "Drag to resize, double-click to reset",
  downloading: "Downloading",
  close: "Close",
  exportFailed: "Export failed",
  correctionOffForTask: "Smart correction was off for this task. Add an LLM API key in Settings and new tasks are corrected while they transcribe.",
  correctionFailedBatches: (n) => `${n} correction batch${n === 1 ? "" : "es"} failed; raw text kept`,
  stopBatch: "Stop",
  clearList: "Clear list",
  clearListConfirm: "Click again to clear: running tasks stop and results leave the list",
  exportErrorPrefix: "Auto-save failed: ",
  defaultSave: "Save as",
  defaultSaveHint: "Lit formats are saved automatically when a task finishes (next to the source file, or to Downloads for online videos); lighting one on a finished task saves it right away. Pick any combination; at least one stays on.",
  savedFiles: (names) => `Saved: ${names}`,
  keepOneFormat: "Keep at least one format",
  clearKey: "Clear key",
  testConnection: "Test connection",
  testRunning: "Testing…",
  testOk: (seconds) => `Test passed · ${seconds} s`,
  testExchange: (input, reply) => `Test sentence "${input}" → "${reply}"`,
  testEndpoint: (url) => `Endpoint: ${url}`,
  testServerSaid: (detail) => `Server response: ${detail}`,
  needCustomFields: "A custom provider also needs an API Base URL and a model name",
  clearKeyConfirm: "Clear it?",
  testFail: (kind, custom) =>
    ({
      no_key: "Enter an API key first",
      no_base_url: "Enter an API Base URL first (required for a custom provider)",
      no_model: "Enter a model name first",
      bad_url: "The API Base URL must start with http:// or https://",
      timeout: "No answer within 30 s: check your network or proxy, or try a faster model",
      network: custom ? "Can't reach this URL: check the API Base URL, network or proxy" : "Can't reach the provider: check your network or proxy",
      local: "Can't reach EchoSmith's local service: restart the app",
      protocol: "The answer isn't an OpenAI-compatible streaming chat response: point the API Base URL at the API (e.g. …/v1)",
      reasoning_only: "The model only produced reasoning, no reply: use a non-reasoning chat model",
      empty: "No text came back: make sure this is an OpenAI-compatible streaming chat model",
      truncated: "The reply was cut off: use a non-reasoning chat model",
      http: "The provider rejected the request",
    })[kind] ?? kind,
  testHttpHint: (status, custom) =>
    status === 401
      ? "HTTP 401: the API key is invalid or expired"
      : status === 403
        ? "HTTP 403: no access to this model, or your region is blocked"
        : status === 402
          ? "HTTP 402: insufficient balance"
          : status === 404
            ? custom
              ? "HTTP 404: wrong URL or model name. Check the provider's API address (no need to add /chat/completions) and model name"
              : "HTTP 404: model not found; check the model name in the provider's console"
            : status === 400
              ? "HTTP 400: the model name or request parameters were not accepted; see the response below"
              : status === 429
                ? "HTTP 429: quota used up or too many requests"
                : status >= 500
                  ? `HTTP ${status}: provider error, try again later`
                  : status >= 300 && status < 400
                    ? `HTTP ${status}: the address redirects; set the API Base URL to the new address below (usually https://)`
                    : `HTTP ${status}: request rejected, see the server response below`,

  appCrashed: "Something went wrong",
  errorMessage: "Error: ",
  reload: "Reload",

  updateSection: "Version & updates",
  updateCurrent: (version: string) => `Version ${version}`,
  updateCheck: "Check for updates",
  updateChecking: "Checking…",
  updateLatest: "You're up to date",
  updateDownloading: (version: string, percent: number | null) =>
    percent === null ? `Downloading ${version}…` : `Downloading ${version} · ${percent}%`,
  updateReady: (version: string) => `${version} is ready. Click Restart & update to install it`,
  updateInstalling: "Installing the update. EchoSmith will restart shortly…",
  updateUpdating: "Updating…",
  updateFailed: {
    check: "Couldn't check for updates. Try again later",
    download: "Couldn't download the update. Try again later",
    install: "The update didn't install; you're still on the previous version. Try again",
    restart: "EchoSmith couldn't restart itself. Quit and reopen it",
  },
  updateRetry: "Retry",
  updateErrorDetails: "Error details",
  updateRestart: "Restart & update",
  updateHeader: (version: string) => `Restart & update (${version})`,
  updateWaitTasks: "Tasks are running. You can restart to update once they finish",
  updateAuto: "Check and download updates automatically",
  updateAutoDesc: "Downloads new versions in the background and never restarts on its own",
  updateNotes: "What's new",
};

const MESSAGES: Record<Locale, Messages> = { zh, en };

// Backend progress messages are emitted in Chinese; translate known phrases
// for display only (CorrectedPanel still matches the raw "纠错" substring).
// ponytail: phrase table, move to backend message codes if phrases multiply.
const BACKEND_PHRASES: Array<[string, string]> = [
  ["批纠错失败，已保留原文", " correction batches failed; raw text kept"],
  ["智能纠错收尾中", "Finishing correction"],
  ["智能纠错中", "Correcting"],
  ["需要认证，尝试读取浏览器登录状态", "Auth required, reading browser login"],
  ["下载完成，提取音频中", "Downloaded, extracting audio"],
  ["解析抖音链接", "Resolving Douyin link"],
  ["下载抖音视频", "Downloading Douyin video"],
  ["合并/转码中", "Merging/transcoding"],
  ["模型加载中", "Loading model"],
  ["模型已加载", "Model loaded"],
  ["语音检测中", "Detecting speech"],
  ["准备音频", "Preparing audio"],
  ["读取音频", "Reading audio"],
  ["提取音频", "Extracting audio"],
  ["下载完成", "Download complete"],
  ["转写完成", "Transcription complete"],
  ["恢复处理", "Resuming"],
  ["转码中", "Transcoding"],
  ["转写中", "Transcribing"],
  ["下载中", "Downloading"],
  ["准备中", "Preparing"],
  ["排队中", "Queued"],
  ["已暂停", "Paused"],
  ["已取消", "Cancelled"],
  ["完成", "Done"],
  ["失败", "Failed"],
  ["模型", "Model "],
];

export function localizeBackendMessage(message: string, locale: Locale): string {
  if (locale === "zh") return message;
  return BACKEND_PHRASES.reduce((text, [from, to]) => text.split(from).join(to), message);
}

function readStoredLocale(): Locale {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "zh";
  } catch {
    return "zh";
  }
}

interface LocaleState {
  locale: Locale;
  setLocale(locale: Locale): void;
}

export const useLocaleStore = create<LocaleState>((set) => ({
  locale: readStoredLocale(),
  setLocale: (locale) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // Storage unavailable; keep the in-memory choice.
    }
    set({ locale });
  },
}));

export function useT(): Messages {
  return MESSAGES[useLocaleStore((state) => state.locale)];
}

export function getMessages(): Messages {
  return MESSAGES[useLocaleStore.getState().locale];
}

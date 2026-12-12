"""Cloud API-based correction engine for ASR output."""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from typing import Callable

MAX_PRECEDING_CHARS = 500
# Hotwords are capped by total length, not count: 2026-10-03 a 200-word cap silently dropped
# every word imported after the 200th (290-word list, 824 chars).
HOTWORD_PROMPT_CHARS = 4000

SYSTEM_PROMPT = (
    "你是一个高准确率语音识别逐字稿校对器。输入是 ASR 逐行输出的原始转写片段，"
    "断句可能破碎、缺标点、含同音字错误。你的目标是把它们校正为忠实、连贯、"
    "可读的逐字稿正文，而不是改写文章。\n\n"
    "可以做的事：\n"
    "- 修正中文同音字、近音字、领域术语和专名错误，结合上下文修复明显破碎的语句\n"
    "- 修正英文单词、缩写、数字、经文章节等明显误识别\n"
    "- 跨行重新断句、补全标点，把破碎的片段合并成通顺的句子\n"
    "- 清理独立的语气填充词，但不要删除有实际语义的口语表达\n\n"
    "绝对不要做的事：\n"
    "- 不得改写观点、语气、论证顺序或神学含义\n"
    "- 不得总结、扩写、重组段落或加入音频里没有的信息\n"
    "- 不得把逐字稿改成讲章、文章或摘要\n"
    "- 完全无法判断的词保持原文，不要凭空猜测\n\n"
    "只输出校正后的正文，不要任何解释、标号或前后缀。"
)

CORRECTION_MAX_TOKENS = 16384
CORRECTION_TEMPERATURE = 0.1
REQUEST_TIMEOUT_S = 180.0
TEST_TIMEOUT_S = 30.0
# A short line with typical ASR slips: a working model answers with the fixed sentence.
TEST_SEGMENT = "我们今天来读约翰福因第三张"
ERROR_DETAIL_CHARS = 500
# Endpoint suffixes people paste into "Base URL"; the engine appends its own.
ENDPOINT_SUFFIXES = ("/chat/completions", "/v1/messages")
PROVIDER_BASE_URLS = {
    "openai": "https://api.openai.com/v1",
    "deepseek": "https://api.deepseek.com/v1",
    "doubao": "https://ark.cn-beijing.volces.com/api/v3",
}
# Reasoning ("thinking") multiplies latency ~4x for no measured gain on transcript repair
# (DeepSeek, 2026-10-03: 14.3 s vs 3.6 s per 1000-char batch, same fixes).
THINKING_OFF_PROVIDERS = {"deepseek", "doubao"}
TRUNCATED_REASONS = {"length", "max_tokens"}


def hotwords_in_budget(words: list[str]) -> list[str]:
    """Hotwords that fit the prompt budget, in list order."""
    kept: list[str] = []
    used = 0
    for word in words:
        used += len(word) + 2  # ", " separator
        if used > HOTWORD_PROMPT_CHARS:
            break
        kept.append(word)
    return kept


def build_correction_prompt(
    segments: list[str],
    preceding_text: str = "",
    hot_words: list[str] | None = None,
) -> str:
    parts: list[str] = []
    if hot_words:
        parts.append(
            f"以下是该领域的正确术语写法，遇到发音相近的错误时应替换为这些词：\n{', '.join(hotwords_in_budget(hot_words))}"
        )
    if preceding_text:
        truncated = preceding_text[-MAX_PRECEDING_CHARS:]
        parts.append(f"前文（原始转写，仅供理解上下文，不要输出）：{truncated}")
    parts.append("纠正以下语音转写文本（每行是一个 ASR 片段，行边界不可靠）：")
    parts.extend(segments)
    return "\n".join(parts)


class _Stopped(Exception):
    pass


class ApiError(Exception):
    """The API answered with an HTTP error; detail is the start of its response body."""

    def __init__(self, status: int, detail: str) -> None:
        super().__init__(f"HTTP {status}: {detail}")
        self.status = status
        self.detail = detail


@dataclass
class ConnectionTest:
    """Outcome of one real correction request made to check the settings."""

    ok: bool
    # ok | no_key | no_base_url | no_model | bad_url | http | timeout | network
    #    | protocol (answer is not an SSE chat stream) | reasoning_only | empty | truncated
    kind: str
    latency_ms: int = 0
    input: str = TEST_SEGMENT
    reply: str = ""
    status: int | None = None
    detail: str = ""
    url: str = ""


@dataclass
class _Streamed:
    text: str = ""
    reason: str | None = None
    stray: str = (
        ""  # start of any body that is not SSE data (HTML page, plain JSON error)
    )
    thought: bool = False  # the model streamed reasoning


SSE_FIELDS = ("event:", "id:", "retry:", ":")


def _describe(exc: Exception) -> str:
    return f"{type(exc).__name__}: {exc}"


def _has_reasoning(event: dict) -> bool:
    if event.get("type") == "content_block_delta":  # Anthropic extended thinking
        return event.get("delta", {}).get("type") == "thinking_delta"
    choices = event.get("choices") or []
    delta = (choices[0].get("delta") or {}) if choices else {}
    return bool(delta.get("reasoning_content") or delta.get("reasoning"))


def normalize_base_url(url: str) -> str:
    url = url.strip().rstrip("/")
    for suffix in ENDPOINT_SUFFIXES:
        url = url.removesuffix(suffix)
    return url


class CorrectionEngine:
    def __init__(
        self,
        mode: str = "none",
        hot_words: list[str] | None = None,
        api_provider: str = "openai",
        api_key: str = "",
        api_model: str = "gpt-4o-mini",
        api_base_url: str = "",
        on_api_call: Callable[[int, bool], None] | None = None,
    ) -> None:
        self._mode = mode
        self._hot_words = hot_words or []
        self._api_provider = api_provider
        self._api_key = api_key
        self._api_model = api_model
        self._api_base_url = normalize_base_url(api_base_url)
        self._on_api_call = on_api_call
        self._callback_lock = threading.Lock()

    def has_model(self) -> bool:
        return self._mode == "cloud_api" and bool(self._api_key)

    def set_hot_words(self, words: list[str]) -> None:
        self._hot_words = list(words)

    def correct(
        self,
        segments: list[str],
        preceding_text: str = "",
        on_delta: Callable[[str], None] | None = None,
        should_stop: Callable[[], bool] | None = None,
    ) -> str:
        """Stream a correction of ASR fragments into coherent prose.

        on_delta receives the accumulated text after each streamed chunk.
        Returns the corrected text, or "" on failure, truncation or stop
        (caller falls back to the raw fragments).
        """
        if not self.has_model():
            return ""
        prompt = build_correction_prompt(segments, preceding_text, self._hot_words)
        url, headers, body = self._request(prompt)
        try:
            streamed = self._stream(url, headers, body, on_delta, should_stop)
            text, reason = streamed.text, streamed.reason
        except _Stopped:
            return ""
        except (
            Exception
        ) as exc:  # noqa: BLE001 - network/API errors fall back to raw text
            print(f"[CORRECTION] Cloud API error: {exc}", flush=True)
            self._record(len(segments), failed=True)
            return ""
        failed = not text.strip() or reason in TRUNCATED_REASONS
        if failed:
            print(
                f"[CORRECTION] 输出为空或被截断，回退原文: reason={reason}", flush=True
            )
        self._record(len(segments), failed)
        return "" if failed else text.strip()

    def test_connection(self) -> ConnectionTest:
        """Send one short correction with the current settings and report what happened."""
        precheck = self._missing_setting()
        if precheck:
            return ConnectionTest(ok=False, kind=precheck)
        import httpx

        url, headers, body = self._request(build_correction_prompt([TEST_SEGMENT]))
        started = time.perf_counter()
        try:
            streamed = self._stream(url, headers, body, None, None, TEST_TIMEOUT_S)
        except ApiError as exc:
            return ConnectionTest(
                ok=False, kind="http", status=exc.status, detail=exc.detail, url=url
            )
        except httpx.TimeoutException as exc:
            return ConnectionTest(
                ok=False, kind="timeout", detail=_describe(exc), url=url
            )
        except ValueError as exc:  # a data: line that is not JSON
            return ConnectionTest(
                ok=False, kind="protocol", detail=_describe(exc), url=url
            )
        except (
            Exception
        ) as exc:  # noqa: BLE001 - any transport failure is reported as-is
            return ConnectionTest(
                ok=False, kind="network", detail=_describe(exc), url=url
            )
        latency_ms = round((time.perf_counter() - started) * 1000)
        text = streamed.text.strip()
        if streamed.reason in TRUNCATED_REASONS:
            kind = "truncated"
        elif text:
            kind = "ok"
        elif streamed.stray:
            kind = "protocol"
        elif streamed.thought:
            kind = "reasoning_only"
        else:
            kind = "empty"
        return ConnectionTest(
            ok=kind == "ok",
            kind=kind,
            latency_ms=latency_ms,
            reply=text[:200],
            detail=streamed.stray,
            url=url,
        )

    def _missing_setting(self) -> str:
        """What must be filled in before a request can mean anything ("" when nothing)."""
        if not self._api_key:
            return "no_key"
        if self._api_provider == "custom" and not self._api_base_url:
            return "no_base_url"  # without it the request would silently go to OpenAI
        if self._api_base_url and not self._api_base_url.startswith(
            ("http://", "https://")
        ):
            return "bad_url"
        if not self._api_model.strip():
            return "no_model"
        return ""

    def _record(self, num_segments: int, failed: bool) -> None:
        if self._on_api_call:
            with self._callback_lock:
                self._on_api_call(num_segments, failed)

    def _request(self, prompt: str) -> tuple[str, dict, dict]:
        if self._api_provider == "anthropic":
            base = self._api_base_url or "https://api.anthropic.com"
            headers = {
                "x-api-key": self._api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            }
            body = {
                "model": self._api_model,
                "max_tokens": CORRECTION_MAX_TOKENS,
                "temperature": CORRECTION_TEMPERATURE,
                "system": SYSTEM_PROMPT,
                "messages": [{"role": "user", "content": prompt}],
                "stream": True,
            }
            return f"{base}/v1/messages", headers, body
        base = self._api_base_url or PROVIDER_BASE_URLS.get(
            self._api_provider, PROVIDER_BASE_URLS["openai"]
        )
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        body = {
            "model": self._api_model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
            "max_tokens": CORRECTION_MAX_TOKENS,
            "temperature": CORRECTION_TEMPERATURE,
            "stream": True,
        }
        if self._api_provider in THINKING_OFF_PROVIDERS:
            body["thinking"] = {"type": "disabled"}
        return f"{base}/chat/completions", headers, body

    def _stream(
        self,
        url: str,
        headers: dict,
        body: dict,
        on_delta: Callable[[str], None] | None,
        should_stop: Callable[[], bool] | None,
        timeout: float = REQUEST_TIMEOUT_S,
    ) -> _Streamed:
        """POST a streaming request. Retries once without `thinking` if rejected."""
        import httpx

        with httpx.Client(timeout=timeout) as client:
            with client.stream("POST", url, json=body, headers=headers) as resp:
                if resp.status_code == 400 and "thinking" in body:
                    resp.read()
                    print(
                        "[CORRECTION] 服务不支持 thinking 参数，去掉后重试", flush=True
                    )
                    retry = {k: v for k, v in body.items() if k != "thinking"}
                    return self._stream(
                        url, headers, retry, on_delta, should_stop, timeout
                    )
                if not resp.is_success:  # 3xx too: redirects are not followed
                    resp.read()
                    detail = resp.text[:ERROR_DETAIL_CHARS]
                    if resp.is_redirect:
                        detail = f"Location: {resp.headers.get('location', '')}"
                    raise ApiError(resp.status_code, detail)
                out = _Streamed()
                for line in resp.iter_lines():
                    if should_stop and should_stop():
                        raise _Stopped
                    if not line.startswith("data:"):
                        if line.strip() and not line.startswith(SSE_FIELDS):
                            out.stray = (out.stray + line.strip() + " ")[
                                :ERROR_DETAIL_CHARS
                            ]
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    event = json.loads(payload)
                    piece, out.reason = self._parse_event(event, out.reason)
                    out.thought = out.thought or _has_reasoning(event)
                    if piece:
                        out.text += piece
                        if on_delta:
                            on_delta(out.text)
                out.stray = out.stray.strip()
                return out

    def _parse_event(self, event: dict, reason: str | None) -> tuple[str, str | None]:
        if self._api_provider == "anthropic":
            if event.get("type") == "content_block_delta":
                return event.get("delta", {}).get("text", ""), reason
            if event.get("type") == "message_delta":
                return "", event.get("delta", {}).get("stop_reason") or reason
            return "", reason
        choices = event.get("choices") or []
        if not choices:
            return "", reason
        choice = choices[0]
        # reasoning_content (if a model thinks anyway) is never part of the transcript
        return (choice.get("delta") or {}).get("content") or "", choice.get(
            "finish_reason"
        ) or reason

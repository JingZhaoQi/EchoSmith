import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsPanel } from "./SettingsPanel";
import { fetchHotwords, fetchSettings, testCorrection, updateSettings, type AppSettings } from "../lib/api";

const settings = (correction: Partial<AppSettings["correction"]> = {}): AppSettings => ({
  transcription: { asr_model: "sensevoice-sherpa-2024" },
  correction: { mode: "cloud_api", api_provider: "deepseek", api_key: "sk-****abcd", api_key_set: true, api_model: "deepseek-v4-flash", api_base_url: "", ...correction },
  api_usage: { total_calls: 0, total_segments: 0, failed_calls: 0 },
});

vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  fetchSettings: vi.fn(async () => settings()),
  fetchHotwords: vi.fn(async () => ({ words: ["弟兄姐妹"], in_prompt: 1 })),
  testCorrection: vi.fn(),
  updateSettings: vi.fn(async (body: { correction?: Partial<AppSettings["correction"]> }) => settings({ ...body.correction, api_key: "sk-****wxyz" })),
}));

const renderPanel = (onClose = vi.fn(), onSaved = vi.fn()) =>
  render(<SettingsPanel onClose={onClose} onSaved={onSaved} theme="system" onThemeChange={vi.fn()} />);

describe("SettingsPanel saves as you go", () => {
  beforeEach(() => vi.clearAllMocks());

  it("has no Save button", async () => {
    renderPanel();
    await screen.findByDisplayValue("deepseek-v4-flash");
    expect(screen.queryByRole("button", { name: /保存设置/ })).not.toBeInTheDocument();
  });

  it("saves a mode change immediately and reports correction state", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    renderPanel(vi.fn(), onSaved);
    await screen.findByDisplayValue("deepseek-v4-flash");
    await user.click(screen.getByLabelText(/关闭/, { selector: "input" }));
    expect(updateSettings).toHaveBeenCalledWith({ correction: { mode: "none" } });
    await waitFor(() => expect(onSaved).toHaveBeenLastCalledWith({ on: false, ready: false }));
    expect(await screen.findByText("已保存")).toBeInTheDocument();
  });

  it("debounces typing in the model field into one save", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderPanel();
      const model = await screen.findByDisplayValue("deepseek-v4-flash");
      fireEvent.change(model, { target: { value: "deepseek-v" } });
      fireEvent.change(model, { target: { value: "deepseek-v5" } });
      expect(updateSettings).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(700);
      });
      expect(updateSettings).toHaveBeenCalledTimes(1);
      expect(updateSettings).toHaveBeenCalledWith({ correction: { api_model: "deepseek-v5" } });
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves the API key when leaving the field, then shows it masked", async () => {
    const user = userEvent.setup();
    renderPanel();
    const key = await screen.findByLabelText("API Key");
    await user.type(key, "sk-new-key-1234");
    expect(updateSettings).not.toHaveBeenCalled();
    await user.tab();
    expect(updateSettings).toHaveBeenCalledWith({ correction: { api_key: "sk-new-key-1234" } });
    await waitFor(() => expect(key).toHaveValue(""));
    expect(key).toHaveAttribute("placeholder", expect.stringContaining("sk-****wxyz"));
  });

  it("closing the panel saves what was still being typed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderPanel(onClose);
    await user.type(await screen.findByLabelText("API Key"), "sk-typed");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(updateSettings).toHaveBeenCalledWith({ correction: { api_key: "sk-typed" } });
  });

  it("clear key asks once more, then saves right away", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(await screen.findByRole("button", { name: "清除 Key" }));
    expect(updateSettings).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "确认清除？" }));
    expect(updateSettings).toHaveBeenCalledWith({ correction: { api_key: "" } });
  });

  it("says what a custom provider still needs", async () => {
    vi.mocked(fetchSettings).mockResolvedValueOnce(settings({ api_provider: "custom", api_model: "", api_base_url: "" }));
    renderPanel();
    expect(await screen.findByText(/自定义服务商还需填写 API Base URL 和模型名称/)).toBeInTheDocument();
  });

  it("says when hotwords have no effect because correction is off", async () => {
    vi.mocked(fetchSettings).mockResolvedValueOnce(settings({ mode: "none" }));
    renderPanel();
    expect(await screen.findByText(/当前纠错已关闭，热词不会起作用/)).toBeInTheDocument();
  });

  it("warns when only part of the hotword list fits", async () => {
    vi.mocked(fetchHotwords).mockResolvedValueOnce({ words: ["甲", "乙", "丙"], in_prompt: 2 });
    renderPanel();
    expect(await screen.findByText(/只使用前 2 个/)).toBeInTheDocument();
  });
});

describe("SettingsPanel connection test", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves a typed key first, then tests and shows the reply", async () => {
    const user = userEvent.setup();
    vi.mocked(testCorrection).mockResolvedValue({
      ok: true, kind: "ok", latency_ms: 1234, input: "约翰福因", reply: "约翰福音第三章", status: null, detail: "", url: "u",
    });
    renderPanel();
    await screen.findByDisplayValue("deepseek-v4-flash");
    await user.type(screen.getByLabelText("API Key"), "sk-new");
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    expect(updateSettings).toHaveBeenCalledWith({ correction: { api_key: "sk-new" } });
    expect(vi.mocked(updateSettings).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(testCorrection).mock.invocationCallOrder[0],
    );
    expect(await screen.findByText(/测试通过 · 1.2 秒/)).toBeInTheDocument();
    expect(screen.getByText(/测试句「约翰福因」→ 模型改为「约翰福音第三章」/)).toBeInTheDocument();
  });

  it("explains an HTTP failure and shows what the server said", async () => {
    const user = userEvent.setup();
    vi.mocked(testCorrection).mockResolvedValue({
      ok: false, kind: "http", latency_ms: 0, input: "", reply: "", status: 404, detail: "model not found", url: "https://x/v1/chat/completions",
    });
    renderPanel();
    await screen.findByDisplayValue("deepseek-v4-flash");
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    expect(await screen.findByText(/HTTP 404：找不到该模型/)).toBeInTheDocument();
    expect(screen.getByText(/model not found/)).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/x\/v1\/chat\/completions/)).toBeInTheDocument();
  });

  it("drops a result once the settings change", async () => {
    const user = userEvent.setup();
    vi.mocked(testCorrection).mockResolvedValue({
      ok: false, kind: "no_key", latency_ms: 0, input: "", reply: "", status: null, detail: "", url: "",
    });
    renderPanel();
    const model = await screen.findByDisplayValue("deepseek-v4-flash");
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    expect(await screen.findByText("请先填写 API Key")).toBeInTheDocument();
    await user.type(model, "x");
    await waitFor(() => expect(screen.queryByText("请先填写 API Key")).not.toBeInTheDocument());
  });

  it("ignores a result that arrives after the settings changed", async () => {
    const user = userEvent.setup();
    let answer: (r: Awaited<ReturnType<typeof testCorrection>>) => void = () => {};
    vi.mocked(testCorrection).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    renderPanel();
    const model = await screen.findByDisplayValue("deepseek-v4-flash");
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    await waitFor(() => expect(testCorrection).toHaveBeenCalled());
    await user.type(model, "x");
    await act(async () => answer({ ok: true, kind: "ok", latency_ms: 900, input: "x", reply: "好", status: null, detail: "", url: "u" }));
    expect(screen.queryByText(/测试通过/)).not.toBeInTheDocument();
  });

  it("keeps a pasted key and skips the test when saving fails", async () => {
    const user = userEvent.setup();
    vi.mocked(updateSettings).mockRejectedValueOnce(new Error("disk full"));
    renderPanel();
    await screen.findByDisplayValue("deepseek-v4-flash");
    const key = screen.getByLabelText("API Key");
    await user.click(key);
    await user.paste("sk-new");
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    expect(await screen.findByText("disk full")).toBeInTheDocument();
    expect(testCorrection).not.toHaveBeenCalled();
    await waitFor(() => expect(key).toHaveValue("sk-new"));
  });

  it("shows the result when the test follows an edit in a text field", async () => {
    const user = userEvent.setup();
    vi.mocked(fetchSettings).mockResolvedValueOnce(settings({ api_provider: "custom", api_base_url: "https://x/v1" }));
    vi.mocked(testCorrection).mockResolvedValue({
      ok: false, kind: "no_base_url", latency_ms: 0, input: "", reply: "", status: null, detail: "", url: "",
    });
    renderPanel();
    const base = await screen.findByDisplayValue("https://x/v1");
    await user.clear(base);
    await user.click(screen.getByRole("button", { name: /测试连接/ }));
    expect(await screen.findByText(/请先填写 API Base URL/)).toBeInTheDocument();
  });
});

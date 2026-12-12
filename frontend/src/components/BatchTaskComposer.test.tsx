import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BatchTaskComposer } from "./BatchTaskComposer";
import { useBatchStore } from "../hooks/useBatchStore";

describe("BatchTaskComposer clear list", () => {
  beforeEach(() => {
    useBatchStore.setState({ items: [], running: false });
    useBatchStore.getState().addFiles([{ name: "a.m4a", path: "/x/a.m4a" }]);
  });

  it("clears only on the second click", async () => {
    const user = userEvent.setup();
    const clear = vi.fn(async () => {});
    useBatchStore.setState({ clear });
    render(<BatchTaskComposer />);
    await user.click(screen.getByRole("button", { name: "清空列表" }));
    expect(clear).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /再点一次清空/ }));
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

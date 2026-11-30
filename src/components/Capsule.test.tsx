import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Capsule } from "./Capsule";
import type { CoreNode } from "../types/data";

const node: CoreNode = {
  id: "virt-ren",
  type: "virtue",
  canonical_name: "仁",
  source_refs: ["1.1"],
  alias: ["仁德"],
};

const baseProps = {
  node,
  weight: 2,
  hasVerses: true,
  core: true,
  active: false,
  versesReady: true,
  gloss: "仁者爱人，克己复礼。",
  onNavigate: vi.fn(),
  onQuery: vi.fn(),
};

describe("Capsule 释义浮层", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("驻留 600ms 后才显示 gloss", () => {
    render(<Capsule {...baseProps} />);
    const nameButton = screen.getByRole("button", { name: /^仁/ });

    fireEvent.mouseOver(nameButton, { clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(599);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("tooltip").textContent).toContain("仁者爱人");
  });

  it("快速划过并离开不会显示", () => {
    render(<Capsule {...baseProps} />);
    const nameButton = screen.getByRole("button", { name: /^仁/ });

    fireEvent.mouseOver(nameButton, { clientX: 10, clientY: 10 });
    fireEvent.mouseMove(nameButton, { clientX: 40, clientY: 10 });
    fireEvent.mouseOut(nameButton, { relatedTarget: document.body });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("点击名称仍触发跳转并收起释义", () => {
    render(<Capsule {...baseProps} />);
    const nameButton = screen.getByRole("button", { name: /^仁/ });

    fireEvent.mouseOver(nameButton, { clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByRole("tooltip")).toBeTruthy();

    fireEvent.click(nameButton);
    expect(baseProps.onNavigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("悬停右侧查原文图标不会触发释义", () => {
    render(<Capsule {...baseProps} />);

    fireEvent.mouseOver(screen.getByLabelText("查原文：仁"), {
      clientX: 10,
      clientY: 10,
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

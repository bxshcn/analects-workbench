import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NodeProfile } from "./NodeProfile";
import { useAnalectsStore } from "../store/analectsStore";
import type { CoreNode, NodeDetailMap } from "../types/data";

const nodes: CoreNode[] = [
  { id: "per-a", type: "person", canonical_name: "甲", source_refs: ["1.1"] },
  { id: "per-b", type: "person", canonical_name: "乙", source_refs: ["1.2"] },
];

const details: NodeDetailMap = {
  "per-a": {
    ...nodes[0],
    gloss: "概要",
    commentary: "扩展",
  },
  "per-b": {
    ...nodes[1],
    gloss: "乙概",
    commentary: "乙释",
  },
};

/** 与组件内部一致的内容指纹。 */
function signatureFor(): string {
  return "ready|2|2";
}

function rect(top: number, height: number): DOMRect {
  return {
    top,
    height,
    bottom: top + height,
    left: 0,
    right: 0,
    width: 0,
    x: 0,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function seed(): void {
  useAnalectsStore.setState({
    data: {
      core: { status: "ready", data: { nodes, edges: [] }, error: null },
      details: { status: "ready", data: details, error: null },
      coEdges: { status: "ready", data: { edges: [] }, error: null },
      verses: { status: "ready", data: [], error: null },
    },
    tab1Relations: ["PRAISES"],
    focus: null,
    hover: null,
    anchorId: "per-a",
    history: ["per-a"],
    historyIndex: 0,
    query: null,
    readingCode: null,
    extendedExploration: false,
    bottomPane: "profile",
    toast: null,
    hydrated: true,
    indexScroll: null,
    paneViews: {},
  });
}

const view = {
  pane: "profile" as const,
  anchorId: "per-a",
  signature: signatureFor(),
  sectionTop: -800,
  anchorDomId: "node-profile",
  anchorResidual: -908,
  expanded: true,
};

describe("NodeProfile 小屏视图记忆", () => {
  let scrollTo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(16);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return rect(-300, 600);
      },
    );
    seed();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("锚点与内容指纹一致时恢复展开状态与滚动位置", () => {
    useAnalectsStore.setState({ paneViews: { profile: view } });

    render(<NodeProfile />);

    expect(
      screen.getByRole("button", { name: /收起扩展释义/ }),
    ).toBeTruthy();
    // 0（scrollY） + (-300)（卡片当前顶边） - (-800)（记录时顶边） = 500
    expect(scrollTo).toHaveBeenCalledWith({ top: 500, behavior: "smooth" });
  });

  it("卸载时写入展开状态与位置", () => {
    const { unmount } = render(<NodeProfile />);

    fireEvent.click(screen.getByRole("button", { name: /展开扩展释义/ }));
    unmount();

    const saved = useAnalectsStore.getState().paneViews.profile;
    expect(saved).toMatchObject({
      pane: "profile",
      anchorId: "per-a",
      signature: signatureFor(),
      sectionTop: -300,
      anchorDomId: "node-profile",
      anchorResidual: -408,
      expanded: true,
    });
  });

  it("图谱显式回到顶部优先于视图记忆", () => {
    useAnalectsStore.setState({
      paneViews: { profile: view },
      indexScroll: { target: { kind: "top" }, nonce: 11 },
    });

    render(<NodeProfile />);

    expect(scrollTo).not.toHaveBeenCalled();
    expect(useAnalectsStore.getState().indexScroll).toBeNull();
  });

  it("锚点变化时收起扩展释义", () => {
    render(<NodeProfile />);
    fireEvent.click(screen.getByRole("button", { name: /展开扩展释义/ }));

    act(() => {
      useAnalectsStore.setState({ anchorId: "per-b" });
    });

    expect(
      screen.getByRole("button", { name: /展开扩展释义/ }),
    ).toBeTruthy();
  });
});

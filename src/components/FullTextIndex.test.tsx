import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FullTextIndex } from "./FullTextIndex";
import { WORK_NODE_ID } from "../lib/constants";
import { useAnalectsStore } from "../store/analectsStore";
import type { Verse } from "../types/data";

const verses: Verse[] = [
  {
    id: "verse-01-01",
    code: "1.1",
    chapter_num: 1,
    chapter_title: "学而",
    verse: "学而时习之。",
    gloss: "",
    annotation: "",
    commentary: "",
    critique: "",
  },
  {
    id: "verse-01-02",
    code: "1.2",
    chapter_num: 1,
    chapter_title: "学而",
    verse: "其为人也孝弟。",
    gloss: "",
    annotation: "",
    commentary: "",
    critique: "",
  },
  {
    id: "verse-02-01",
    code: "2.1",
    chapter_num: 2,
    chapter_title: "为政",
    verse: "为政以德。",
    gloss: "",
    annotation: "",
    commentary: "",
    critique: "",
  },
];

/** 与组件内部一致的内容指纹。 */
function signatureFor(query = ""): string {
  return [`query:${query.trim()}`, "1:2", "2:1", "verses:ready"].join("|");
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
      core: {
        status: "ready",
        data: {
          nodes: [
            { id: WORK_NODE_ID, type: "work", canonical_name: "论语", source_refs: [] },
          ],
          edges: [],
        },
        error: null,
      },
      details: { status: "ready", data: {}, error: null },
      coEdges: { status: "ready", data: { edges: [] }, error: null },
      verses: { status: "ready", data: verses, error: null },
    },
    tab1Relations: ["PRAISES"],
    focus: null,
    hover: null,
    anchorId: WORK_NODE_ID,
    history: [WORK_NODE_ID],
    historyIndex: 0,
    query: null,
    readingCode: null,
    extendedExploration: false,
    bottomPane: "relations",
    toast: null,
    hydrated: true,
    indexScroll: null,
    paneViews: {},
  });
}

const view = {
  pane: "fulltext" as const,
  anchorId: WORK_NODE_ID,
  signature: signatureFor(),
  sectionTop: -700,
  anchorDomId: "full-text-chapter-2",
  anchorResidual: -40,
  openChapters: [1, 2],
  query: "",
};

describe("FullTextIndex 小屏视图记忆", () => {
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
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(16);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.tagName === "DIV") return rect(108, 60);
        if (this.id === "full-text-chapter-1") return rect(300, 40);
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

  it("锚点与内容指纹一致时按像素还原位置", () => {
    useAnalectsStore.setState({ paneViews: { fulltext: view } });

    render(<FullTextIndex />);

    // 0（scrollY） + (-300)（卡片当前顶边） - (-700)（记录时顶边） = 400
    expect(scrollTo).toHaveBeenCalledWith({ top: 400, behavior: "smooth" });
  });

  it("数据指纹变化时降级到章节锚点", () => {
    useAnalectsStore.setState({
      paneViews: {
        fulltext: {
          ...view,
          signature: "stale-signature",
          anchorDomId: "full-text-chapter-1",
          anchorResidual: 0,
        },
      },
    });

    render(<FullTextIndex />);

    // 0 + 300（篇顶边） - 168（吸顶线 56+52+60） - 0 = 132
    expect(scrollTo).toHaveBeenCalledWith({ top: 132, behavior: "smooth" });
  });

  it("还原搜索词与展开的篇", () => {
    useAnalectsStore.setState({
      paneViews: { fulltext: { ...view, query: "为政", openChapters: [2] } },
    });

    render(<FullTextIndex />);

    expect(screen.getByRole("searchbox")).toHaveProperty("value", "为政");
    expect(screen.getByText(/为政以德/)).toBeTruthy();
    expect(screen.queryByText(/学而时习之/)).toBeNull();
  });

  it("图谱的显式回到顶部优先于视图记忆", () => {
    useAnalectsStore.setState({
      paneViews: { fulltext: view },
      indexScroll: { target: { kind: "top" }, nonce: 9 },
    });

    render(<FullTextIndex />);

    expect(scrollTo).not.toHaveBeenCalled();
    expect(useAnalectsStore.getState().indexScroll).toBeNull();
  });

  it("挂载后到达的回到顶部请求仍会被消费", () => {
    useAnalectsStore.setState({ paneViews: { fulltext: view } });
    render(<FullTextIndex />);
    expect(useAnalectsStore.getState().indexScroll).toBeNull();

    act(() => {
      useAnalectsStore.getState().requestIndexScroll({ kind: "top" });
    });

    expect(useAnalectsStore.getState().indexScroll).toBeNull();
  });

  it("点击章句前同步写入当前快照", () => {
    render(<FullTextIndex />);

    // 模拟页面已向下滚动：卡片顶边从 -300 变为 -900。
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.tagName === "DIV") return rect(108, 60);
        return rect(-900, 600);
      },
    );
    fireEvent.click(screen.getByText(/学而时习之/));

    expect(useAnalectsStore.getState().paneViews.fulltext).toMatchObject({
      pane: "fulltext",
      anchorId: WORK_NODE_ID,
      sectionTop: -900,
    });
  });

  it("卸载时写入位置、展开篇与搜索词", () => {
    const { unmount } = render(<FullTextIndex />);
    unmount();

    const saved = useAnalectsStore.getState().paneViews.fulltext;
    expect(saved).toMatchObject({
      pane: "fulltext",
      anchorId: WORK_NODE_ID,
      signature: signatureFor(),
      anchorDomId: "full-text-chapter-2",
      anchorResidual: -468,
      sectionTop: -300,
      query: "",
    });
    if (saved?.pane !== "fulltext") throw new Error("应写入全文索引快照");
    // 篇数不超过 3，默认全部展开。
    expect(saved.openChapters).toEqual([1, 2]);
  });
});


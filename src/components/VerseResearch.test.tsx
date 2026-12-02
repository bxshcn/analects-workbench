import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerseResearch } from "./VerseResearch";
import { useAnalectsStore } from "../store/analectsStore";
import type { CoreNode, NodeDetailMap, Verse } from "../types/data";

const nodes: CoreNode[] = [
  { id: "per-a", type: "person", canonical_name: "甲", source_refs: ["1.1"] },
  { id: "per-b", type: "person", canonical_name: "乙", source_refs: ["1.2"] },
];

const details: NodeDetailMap = {
  "per-a": { ...nodes[0], gloss: "甲概", commentary: "甲释" },
  "per-b": { ...nodes[1], gloss: "乙概", commentary: "乙释" },
};

const verses: Verse[] = [
  {
    id: "verse-01-01",
    code: "1.1",
    chapter_num: 1,
    chapter_title: "学而",
    verse: "学而时习之。",
    gloss: "译一",
    annotation: "注一",
    commentary: "疏一",
    critique: "评一",
  },
  {
    id: "verse-01-02",
    code: "1.2",
    chapter_num: 1,
    chapter_title: "学而",
    verse: "其为人也孝弟。",
    gloss: "译二",
    annotation: "注二",
    commentary: "疏二",
    critique: "评二",
  },
];

const query = {
  anchorId: "per-a",
  targetId: "per-b",
  relation: "PRAISES" as const,
  direction: "out" as const,
  verseCodes: ["1.1", "1.2"],
  edgeKey: "per-a|PRAISES|per-b",
  origin: "capsule" as const,
};

function contextKeyFor(readingCode: string | null = null): string {
  return [
    query.edgeKey,
    query.direction,
    query.verseCodes.join(","),
    readingCode ?? "",
  ].join("|");
}

function signatureFor(readingCode: string | null = null): string {
  return `ready|${contextKeyFor(readingCode)}|${query.verseCodes.length}`;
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
      verses: { status: "ready", data: verses, error: null },
    },
    tab1Relations: ["PRAISES"],
    focus: null,
    hover: null,
    anchorId: "per-a",
    history: ["per-a"],
    historyIndex: 0,
    query,
    readingCode: null,
    extendedExploration: false,
    bottomPane: "verses",
    toast: null,
    hydrated: true,
    indexScroll: null,
    paneViews: {},
  });
}

const view = {
  pane: "verses" as const,
  anchorId: "per-a",
  signature: signatureFor(),
  sectionTop: -800,
  anchorDomId: "verse-card-1.1",
  anchorResidual: -368,
  contextKey: contextKeyFor(),
  expanded: ["1.2"],
};

describe("VerseResearch 小屏视图记忆", () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  let scrollIntoView: ReturnType<typeof vi.fn>;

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
    scrollIntoView = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(16);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.id === "verse-research-panel") return rect(-300, 600);
        if (this.id === "verse-card-1.1") return rect(-200, 100);
        if (this.id === "verse-card-1.2") return rect(300, 100);
        if (this.tagName === "DIV") return rect(108, 60);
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

  it("同一上下文时恢复展开注疏与滚动位置", () => {
    useAnalectsStore.setState({ paneViews: { verses: view } });

    render(
      <div id="verse-research">
        <VerseResearch />
      </div>,
    );

    // 0（scrollY） + (-300)（卡片当前顶边） - (-800)（记录时顶边） = 500
    expect(scrollTo).toHaveBeenCalledWith({ top: 500, behavior: "smooth" });
    // 恢复接管后不再自动滚到章句内容。
    expect(scrollIntoView).not.toHaveBeenCalled();

    const card = document.getElementById("verse-card-1.2");
    if (!card) throw new Error("应渲染 1.2 章句卡片");
    expect(
      within(card).getByRole("button", { name: /注疏/ }).getAttribute(
        "aria-expanded",
      ),
    ).toBe("true");
  });

  it("卸载时写入展开注疏与位置", () => {
    const { unmount } = render(
      <div id="verse-research">
        <VerseResearch />
      </div>,
    );

    const card = document.getElementById("verse-card-1.2");
    if (!card) throw new Error("应渲染 1.2 章句卡片");
    fireEvent.click(
      within(card).getByRole("button", { name: /展开注疏/ }),
    );
    unmount();

    const saved = useAnalectsStore.getState().paneViews.verses;
    expect(saved).toMatchObject({
      pane: "verses",
      anchorId: "per-a",
      signature: signatureFor(),
      sectionTop: -300,
      anchorDomId: "verse-card-1.1",
      anchorResidual: -368,
      contextKey: contextKeyFor(),
      expanded: ["1.2"],
    });
  });

  it("新上下文不复用旧快照，仍自动滚动到章句", () => {
    useAnalectsStore.setState({
      paneViews: { verses: { ...view, contextKey: "old-context" } },
    });

    render(
      <div id="verse-research">
        <VerseResearch />
      </div>,
    );

    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).toHaveBeenCalled();
    expect(screen.getByText(/学而时习之/)).toBeTruthy();
  });
});

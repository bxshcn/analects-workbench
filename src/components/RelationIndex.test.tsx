import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RelationIndex } from "./RelationIndex";
import { buildRelationGroups } from "../lib/graph";
import { useAnalectsStore } from "../store/analectsStore";
import type { CoreEdge, CoreNode } from "../types/data";

const nodes: CoreNode[] = [
  { id: "per-a", type: "person", canonical_name: "甲", source_refs: ["1.1"] },
  { id: "per-b", type: "person", canonical_name: "乙", source_refs: ["1.1"] },
  { id: "virt-ren", type: "virtue", canonical_name: "仁", source_refs: ["1.1"] },
];

const edges: CoreEdge[] = [
  {
    source_id: "per-a",
    target_id: "per-b",
    relation: "PRAISES",
    relation_zh: "赞美",
    directed: true,
    share_refs: ["1.1"],
    weight: 1,
  },
  {
    source_id: "per-a",
    target_id: "virt-ren",
    relation: "ADVOCATES",
    relation_zh: "倡导",
    directed: true,
    share_refs: ["1.2"],
    weight: 1,
  },
];

/** 与组件内部一致的内容指纹；改指纹参数即可模拟"数据已经变了"。 */
function signatureFor(sourceCount = 0): string {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const groups = buildRelationGroups({
    anchorId: "per-a",
    nodeById,
    strongEdges: edges,
    coEdges: [],
  });
  return [
    ...groups.map((group) => `${group.key}:${group.items.length}`),
    `source:${sourceCount}`,
    "details:ready",
    "co:ready",
    "verses:ready",
  ].join("|");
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
      core: { status: "ready", data: { nodes, edges }, error: null },
      details: { status: "ready", data: {}, error: null },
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
    bottomPane: "relations",
    toast: null,
    hydrated: true,
    indexScroll: null,
    paneViews: {},
  });
}

const view = {
  pane: "relations" as const,
  anchorId: "per-a",
  signature: signatureFor(),
  sectionTop: -800,
  anchorDomId: "relation-group-out-ADVOCATES",
  anchorResidual: -20,
  groupsVisible: {},
  sourceChapters: [],
};

describe("RelationIndex 小屏视图记忆", () => {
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
    // 双 rAF 在测试中同步执行，便于直接断言最终滚动目标。
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(16);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    // jsdom 没有布局：用固定的几何模拟"页面已上滚、吸顶条就位"。
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.tagName === "NAV") return rect(108, 60);
        if (this.id === "relation-group-out-PRAISES") return rect(300, 40);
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
    useAnalectsStore.setState({ paneViews: { relations: view } });

    render(<RelationIndex />);

    // 0（scrollY） + (-300)（卡片当前顶边） - (-800)（记录时顶边） = 500
    expect(scrollTo).toHaveBeenCalledWith({ top: 500, behavior: "smooth" });
  });

  it("数据指纹变化时降级到语义锚点", () => {
    useAnalectsStore.setState({
      paneViews: {
        relations: {
          ...view,
          signature: "stale-signature",
          anchorDomId: "relation-group-out-PRAISES",
          anchorResidual: 0,
        },
      },
    });

    render(<RelationIndex />);

    // 0 + 300（分组顶边） - 168（吸顶线 56+52+60） - 0 = 132
    expect(scrollTo).toHaveBeenCalledWith({ top: 132, behavior: "smooth" });
  });

  it("图谱发来的显式跳转优先于视图记忆", () => {
    useAnalectsStore.setState({
      paneViews: { relations: view },
      indexScroll: { target: { kind: "top" }, nonce: 7 },
    });

    render(<RelationIndex />);

    expect(scrollTo).not.toHaveBeenCalled();
    expect(useAnalectsStore.getState().indexScroll).toBeNull();
  });

  it("点击胶囊前同步写入当前快照", () => {
    render(<RelationIndex />);

    // 模拟页面已向下滚动：卡片顶边从 -300 变为 -900。
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.tagName === "NAV") return rect(108, 60);
        return rect(-900, 600);
      },
    );
    fireEvent.click(screen.getByRole("button", { name: /^乙/ }));

    expect(useAnalectsStore.getState().paneViews.relations).toMatchObject({
      pane: "relations",
      anchorId: "per-a",
      sectionTop: -900,
    });
  });

  it("卸载时写入位置、分组展开条数与出处展开篇", () => {
    const { unmount } = render(<RelationIndex />);
    unmount();

    const saved = useAnalectsStore.getState().paneViews.relations;
    expect(saved).toMatchObject({
      pane: "relations",
      anchorId: "per-a",
      signature: signatureFor(),
      anchorDomId: "relation-group-source",
      anchorResidual: -468,
      sectionTop: -300,
      sourceChapters: [],
    });
    if (saved?.pane !== "relations") throw new Error("应写入关系索引快照");
    expect(saved.groupsVisible["out:PRAISES"]).toBe(15);
  });

  it("按快照还原分组已展开的条数", () => {
    const manyEdges: CoreEdge[] = Array.from({ length: 20 }, (_, index) => ({
      source_id: "per-a",
      target_id: `per-${index}`,
      relation: "PRAISES",
      relation_zh: "赞美",
      directed: true,
      share_refs: ["1.1"],
      weight: 1,
    }));
    const manyNodes: CoreNode[] = [
      nodes[0],
      ...manyEdges.map((edge, index) => ({
        id: edge.target_id,
        type: "person" as const,
        canonical_name: `乙${index}`,
        source_refs: ["1.1"],
      })),
    ];
    useAnalectsStore.setState({
      data: {
        core: {
          status: "ready",
          data: { nodes: manyNodes, edges: manyEdges },
          error: null,
        },
        details: { status: "ready", data: {}, error: null },
        coEdges: { status: "ready", data: { edges: [] }, error: null },
        verses: { status: "ready", data: [], error: null },
      },
      paneViews: {
        relations: {
          ...view,
          signature: "stale-signature",
          anchorDomId: "relation-group-out-PRAISES",
          groupsVisible: { "out:PRAISES": 20 },
        },
      },
    });

    render(<RelationIndex />);

    expect(screen.getByText("乙19")).toBeTruthy();
    expect(screen.getByRole("button", { name: "收起" })).toBeTruthy();
  });
});


import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "./App";
import { useAnalectsStore } from "./store/analectsStore";
import type {
  CoreEdge,
  CoreGraphPackage,
  CoreNode,
  NodeDetailMap,
  Verse,
} from "./types/data";

const nodes: CoreNode[] = [
  { id: "per-a", type: "person", canonical_name: "甲", source_refs: ["1.1"] },
  { id: "per-b", type: "person", canonical_name: "乙", source_refs: ["1.1"] },
  { id: "virt-ren", type: "virtue", canonical_name: "仁", source_refs: ["1.1"] },
  { id: "vice-ning", type: "vice", canonical_name: "佞", source_refs: ["1.1"] },
  {
    id: "prsa-junzi",
    type: "persona",
    canonical_name: "君子",
    source_refs: ["1.1"],
  },
];

function edge(
  source: string,
  target: string,
  relation: CoreEdge["relation"],
): CoreEdge {
  return {
    source_id: source,
    target_id: target,
    relation,
    relation_zh: relation,
    directed: relation !== "CONTRASTS_WITH" && relation !== "CO_OCCURS_WITH",
    share_refs: ["1.1"],
    weight: 1,
  };
}

const core: CoreGraphPackage = {
  nodes,
  edges: [
    edge("per-a", "per-b", "PRAISES"),
    edge("per-b", "per-a", "CRITICIZES"),
    edge("per-a", "virt-ren", "ADVOCATES"),
    edge("per-a", "vice-ning", "WARNS_AGAINST"),
    edge("prsa-junzi", "virt-ren", "CONTAINS"),
    edge("virt-ren", "vice-ning", "CONTRASTS_WITH"),
  ],
};

const details: NodeDetailMap = Object.fromEntries(
  nodes.map((node) => [
    node.id,
    {
      ...node,
      gloss: `${node.canonical_name}之训`,
      commentary: `${node.canonical_name}之疏`,
    },
  ]),
);

const verses: Verse[] = [
  {
    id: "verse-01-01",
    code: "1.1",
    chapter_num: 1,
    chapter_title: "学而",
    verse: "甲赞美乙。",
    gloss: "甲之训",
    annotation: "",
    commentary: "甲之疏",
    critique: "",
  },
];

function jsonResponse(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => data,
  } as Response;
}

describe("App smoke", () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  let scrolledElement: Element | null;

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        if (url.includes("core-graph.json")) return jsonResponse(core);
        if (url.includes("node-details.json")) return jsonResponse(details);
        if (url.includes("co-edges.json")) return jsonResponse({ edges: [] });
        if (url.includes("verses.json")) return jsonResponse(verses);
        return { ok: false, status: 404, json: async () => ({}) } as Response;
      }),
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    Element.prototype.scrollIntoView = vi.fn(function (
      this: Element,
    ) {
      scrolledElement = this;
    }) as unknown as typeof Element.prototype.scrollIntoView;
    scrolledElement = null;
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
    scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    useAnalectsStore.getState().selectTab1Relation("PRAISES");
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("首屏渲染、关系单选、锚定与查原文流程", async () => {
    render(<App />);

    expect(await screen.findByText("人物关系网络")).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();

    const trigger = await screen.findByRole("button", {
      name: "关系筛选：赞美",
    });
    fireEvent.click(trigger);

    const filter = await screen.findByRole("dialog", { name: "关系筛选" });
    const praise = within(filter).getByLabelText("赞美") as HTMLInputElement;
    const criticize = within(filter).getByLabelText("批评") as HTMLInputElement;
    expect(praise.checked).toBe(true);
    expect(criticize.checked).toBe(false);
    fireEvent.click(criticize);
    expect(criticize.checked).toBe(true);
    expect(praise.checked).toBe(false);
    fireEvent.click(praise);
    expect(praise.checked).toBe(true);
    expect(criticize.checked).toBe(false);
    fireEvent.click(screen.getAllByLabelText("关闭关系筛选")[0]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "关系筛选" })).toBeNull();
    });
    expect(
      await screen.findByRole("button", { name: /甲 赞美 乙/ }),
    ).toBeTruthy();

    fireEvent.click(
      await screen.findByRole("button", { name: /^甲，人物/ }),
    );
    expect(screen.queryByText(/已锚定/)).toBeNull();
    expect(await screen.findByText("概要释义")).toBeTruthy();
    expect(await screen.findByText("甲之训")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "索引" }));
    expect(await screen.findByLabelText("关系快捷跳转")).toBeTruthy();

    await waitFor(() => {
      expect(window.location.search).toContain("node=per-a");
    });

    const queryButtons = await screen.findAllByLabelText("查原文：乙");
    fireEvent.click(queryButtons[0]);
    expect(await screen.findByText("甲 · 赞美 · 乙")).toBeTruthy();
    expect((await screen.findAllByText("[学而·1.1]")).length).toBeGreaterThan(0);
    expect(await screen.findAllByText("甲之训")).not.toHaveLength(0);
    expect(screen.queryByText("返回档案")).toBeNull();
    expect(screen.queryByText("返回关系语境")).toBeNull();
    await waitFor(() => {
      expect(scrolledElement).toBe(
        document.getElementById("verse-research-content"),
      );
    });

    await waitFor(() => {
      expect(window.location.search).toContain("target=per-b");
      expect(window.location.search).toContain("rel=PRAISES");
      expect(window.location.search).toContain("dir=out");
    });
  });

  it("节点 Tooltip 驻留后展示释义摘要，不提供内部链接", async () => {
    render(<App />);
    const nodeButton = await screen.findByRole("button", {
      name: /^甲，人物/,
    });
    fireEvent.mouseEnter(nodeButton);
    expect(screen.queryByRole("tooltip")).toBeNull();

    const tooltip = await screen.findByRole(
      "tooltip",
      {},
      { timeout: 1500 },
    );
    expect(tooltip.textContent).toContain("甲");
    expect(tooltip.textContent).toContain("甲之训");
    expect(tooltip.textContent).not.toContain("详情");
    expect(tooltip.querySelector("button")).toBeNull();
    expect(screen.queryByText("原始权重")).toBeNull();
    expect(screen.queryByText(/^人物$/)).toBeNull();

    fireEvent.click(nodeButton);
    await waitFor(() => {
      expect(window.location.search).toContain("node=per-a");
    });
    expect(await screen.findByText("概要释义")).toBeTruthy();
  });

  it("筛选按钮与底部抽屉：点击打开、焦点落选中项、选择后保持打开、关闭提交", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("max-width: 767px"),
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    render(<App />);

    const trigger = await screen.findByRole("button", {
      name: "关系筛选：赞美",
    });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog", { name: "关系筛选" });
    const praise = within(dialog).getByLabelText("赞美");
    await waitFor(() => expect(document.activeElement).toBe(praise));

    fireEvent.click(within(dialog).getByLabelText("批评"));
    expect(
      (within(dialog).getByLabelText("批评") as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByRole("dialog", { name: "关系筛选" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "关系筛选：批评" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /甲 赞美 乙/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /乙 批评 甲/ })).toBeNull();

    fireEvent.click(screen.getAllByLabelText("关闭关系筛选")[0]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "关系筛选" })).toBeNull();
    });
    expect(
      await screen.findByRole("button", { name: "关系筛选：批评" }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: /乙 批评 甲/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /甲 赞美 乙/ })).toBeNull();
  });

  it("筛选改为草稿后回选原选项，关闭抽屉不提交，弦图保持原状", async () => {
    render(<App />);

    const trigger = await screen.findByRole("button", {
      name: "关系筛选：赞美",
    });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "关系筛选" });

    fireEvent.click(within(dialog).getByLabelText("批评"));
    expect(
      screen.getByRole("button", { name: "关系筛选：批评" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /甲 赞美 乙/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /乙 批评 甲/ })).toBeNull();

    fireEvent.click(within(dialog).getByLabelText("赞美"));
    fireEvent.click(screen.getAllByLabelText("关闭关系筛选")[0]);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "关系筛选" })).toBeNull();
    });

    expect(
      screen.getByRole("button", { name: "关系筛选：赞美" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: /甲 赞美 乙/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /乙 批评 甲/ })).toBeNull();
  });

  it("筛选抽屉打开时 Esc 只关闭抽屉，不清除画布锁定", async () => {
    render(<App />);

    const trigger = await screen.findByRole("button", {
      name: "关系筛选：赞美",
    });
    fireEvent.click(trigger);
    await screen.findByRole("dialog", { name: "关系筛选" });
    const clearFocus = vi.spyOn(
      useAnalectsStore.getState(),
      "clearFocus",
    );

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "关系筛选" })).toBeNull();
    });
    expect(clearFocus).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("边 Tooltip 驻留后展示三元组与章句数，直接点击丝带跳转", async () => {
    render(<App />);
    const edgePath = await screen.findByRole("button", {
      name: /甲 赞美 乙/,
    });
    fireEvent.mouseEnter(edgePath);
    expect(screen.queryByRole("tooltip")).toBeNull();

    const tooltip = await screen.findByRole(
      "tooltip",
      {},
      { timeout: 1500 },
    );
    expect(tooltip.textContent).toContain("甲 · 赞美 · 乙");
    expect(tooltip.textContent).toContain("涉及 1 条章句");
    expect(tooltip.textContent).not.toContain("关联章句");
    expect(tooltip.querySelector("button")).toBeNull();
    expect(tooltip.textContent).not.toContain("两端原始权重");

    fireEvent.click(edgePath);
    await waitFor(() => {
      expect(window.location.search).toContain("target=per-b");
      expect(window.location.search).toContain("rel=PRAISES");
    });
    expect(await screen.findByText("关系语境")).toBeTruthy();
  });

  it("小屏直接点击单一章句后定位到章句内容起点", async () => {
    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: /^甲，人物/ }),
    );
    fireEvent.click(screen.getByRole("tab", { name: "索引" }));
    const sourceGroup = await screen.findByLabelText("典籍出处");
    // 篇默认收起，先展开"学而"再点击章句胶囊。
    fireEvent.click(within(sourceGroup).getByRole("button", { name: /^学而/ }));
    fireEvent.click(
      within(sourceGroup).getByRole("button", { name: "[学而·1.1]" }),
    );

    await waitFor(() => {
      expect(scrolledElement).toBe(
        document.getElementById("verse-research-content"),
      );
    });
    expect(screen.queryByText("返回关系语境")).toBeNull();
  });

  it("桌面详情态隐藏档案、无返回按钮，并提供关系图入口", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: /^甲，人物/ }),
    );
    expect(await screen.findByText("概要释义")).toBeTruthy();

    const queryButton = (await screen.findAllByLabelText("查原文：乙"))[0];
    fireEvent.click(queryButton);
    expect(await screen.findByText("甲 · 赞美 · 乙")).toBeTruthy();
    expect(screen.queryByText("概要释义")).toBeNull();
    expect(screen.queryByText("返回档案")).toBeNull();
    expect(screen.queryByText("返回关系语境")).toBeNull();

    const sourceGroup = screen.getByLabelText("典籍出处");
    // 篇默认收起，先展开"学而"再点击章句胶囊。
    fireEvent.click(within(sourceGroup).getByRole("button", { name: /^学而/ }));
    fireEvent.click(
      within(sourceGroup).getByRole("button", { name: "[学而·1.1]" }),
    );
    expect((await screen.findAllByText("典籍出处")).length).toBeGreaterThan(0);
    expect(screen.queryByText("返回关系语境")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "查看顶部关系图" }),
    );
    expect(scrollTo).toHaveBeenCalled();
  });
});

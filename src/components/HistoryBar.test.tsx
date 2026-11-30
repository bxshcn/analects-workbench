import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HistoryBar } from "./HistoryBar";
import { useAnalectsStore } from "../store/analectsStore";
import type { CoreGraphPackage, CoreNode } from "../types/data";

const nodes: CoreNode[] = [
  { id: "per-a", type: "person", canonical_name: "甲", source_refs: ["1.1"] },
  { id: "per-b", type: "person", canonical_name: "乙", source_refs: ["1.1"] },
];

const core: CoreGraphPackage = {
  nodes,
  edges: [
    {
      source_id: "per-a",
      target_id: "per-b",
      relation: "PRAISES",
      relation_zh: "赞美",
      directed: true,
      share_refs: ["1.1"],
      weight: 1,
    },
  ],
};

const originalScrollTo = Element.prototype.scrollTo;
const originalScrollIntoView = Element.prototype.scrollIntoView;

describe("HistoryBar", () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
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
    scrollTo = vi.fn();
    scrollIntoView = vi.fn();
    Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
    Element.prototype.scrollIntoView =
      scrollIntoView as unknown as typeof Element.prototype.scrollIntoView;

    useAnalectsStore.setState({
      data: {
        core: { status: "ready", data: core, error: null },
        details: { status: "ready", data: {}, error: null },
        coEdges: { status: "ready", data: { edges: [] }, error: null },
        verses: { status: "ready", data: [], error: null },
      },
      anchorId: "per-b",
      history: ["per-a", "per-b"],
      historyIndex: 1,
      query: null,
      readingCode: null,
    });
  });

  afterEach(() => {
    cleanup();
    Element.prototype.scrollTo = originalScrollTo;
    Element.prototype.scrollIntoView = originalScrollIntoView;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("当前历史胶囊只做横向居中，不触达页面纵向滚动", async () => {
    render(<HistoryBar />);

    expect(
      screen.getByRole("group", { name: "历史节点" }),
    ).toBeTruthy();
    await waitFor(() => {
      expect(scrollTo).toHaveBeenCalled();
    });
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({
        left: expect.any(Number),
        behavior: "smooth",
      }),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

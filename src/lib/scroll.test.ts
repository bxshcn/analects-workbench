import { afterEach, describe, expect, it, vi } from "vitest";
import { scrollToIndexPanel } from "./scroll";

describe("scrollToIndexPanel", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("只通过 window.scrollTo 滚动到索引面板顶部", () => {
    const panel = document.createElement("section");
    panel.id = "index-panel";
    vi.spyOn(panel, "getBoundingClientRect").mockReturnValue({
      top: 560,
    } as DOMRect);
    document.body.appendChild(panel);

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 40,
    });
    const originalScrollTo = window.scrollTo;
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;

    scrollToIndexPanel();

    expect(scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "auto" });
    window.scrollTo = originalScrollTo;
  });
});

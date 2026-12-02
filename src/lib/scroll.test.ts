import { afterEach, describe, expect, it, vi } from "vitest";
import {
  measureTopAnchor,
  measureViewSection,
  mobileViewStickyLine,
  readCssPx,
  scrollToIndexPanel,
} from "./scroll";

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

describe("readCssPx", () => {
  it("变量缺失时返回回退值", () => {
    expect(readCssPx("--history-h-missing", 56)).toBe(56);
  });
});

describe("mobileViewStickyLine", () => {
  it("累加历史条、页签条与组件吸顶条的高度", () => {
    // jsdom 没有布局，取回退值 56 + 52。
    expect(mobileViewStickyLine(60)).toBe(168);
    expect(mobileViewStickyLine(-10)).toBe(108);
  });
});

describe("measureTopAnchor", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  const rect = (top: number): DOMRect => ({ top }) as DOMRect;

  function mountGroup(id: string, top: number): HTMLElement {
    const group = document.createElement("section");
    group.id = id;
    vi.spyOn(group, "getBoundingClientRect").mockReturnValue(rect(top));
    document.body.appendChild(group);
    return group;
  }

  it("取吸顶线下方最靠后的分组，并记录残余偏移", () => {
    const section = document.createElement("section");
    document.body.appendChild(section);
    section.append(
      mountGroup("relation-group-out-PRAISES", -420),
      mountGroup("relation-group-out-ADVOCATES", -120),
      mountGroup("relation-group-source", 220),
    );

    expect(measureTopAnchor(section, 10)).toEqual({
      anchorDomId: "relation-group-out-ADVOCATES",
      anchorResidual: -130,
    });
  });

  it("尚未滚过任何分组时返回空锚点", () => {
    const section = document.createElement("section");
    document.body.appendChild(section);
    section.append(
      mountGroup("relation-group-out-PRAISES", 120),
      mountGroup("relation-group-source", 260),
    );

    expect(measureTopAnchor(section, 10)).toEqual({
      anchorDomId: null,
      anchorResidual: 0,
    });
  });

  it("分组顶边正好压在吸顶线上时视为已滚过", () => {
    const section = document.createElement("section");
    document.body.appendChild(section);
    section.append(mountGroup("relation-group-out-PRAISES", 10));

    expect(measureTopAnchor(section, 10)).toEqual({
      anchorDomId: "relation-group-out-PRAISES",
      anchorResidual: 0,
    });
  });
});

describe("measureViewSection", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("卡片高度为 0（尚未渲染）时返回 null", () => {
    const section = document.createElement("section");
    vi.spyOn(section, "getBoundingClientRect").mockReturnValue({
      top: 0,
      height: 0,
    } as DOMRect);
    document.body.appendChild(section);

    expect(measureViewSection(section, 10)).toBeNull();
  });

  it("同时返回卡片顶边偏移与分组锚点", () => {
    const section = document.createElement("section");
    vi.spyOn(section, "getBoundingClientRect").mockReturnValue({
      top: -240,
      height: 900,
    } as DOMRect);
    const group = document.createElement("section");
    group.id = "full-text-chapter-2";
    vi.spyOn(group, "getBoundingClientRect").mockReturnValue({
      top: -60,
    } as DOMRect);
    section.appendChild(group);
    document.body.appendChild(section);

    expect(measureViewSection(section, 10)).toEqual({
      sectionTop: -240,
      anchorDomId: "full-text-chapter-2",
      anchorResidual: -70,
    });
  });
});

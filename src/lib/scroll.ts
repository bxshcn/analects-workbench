import { prefersReducedMotion } from "../hooks/useElementSize";

/**
 * 将左侧详细信息栏滚动到指定区块。
 * 桌面端使用独立滚动容器，移动端回退到页面滚动。
 */
export function scrollDetailTo(id: string): void {
  if (typeof document === "undefined") return;
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  let attempts = 0;

  const run = () => {
    const target = document.getElementById(id);
    if (!target) {
      // 移动端切换页签后目标可能尚未挂载；等待后续帧。
      if (attempts < 4) {
        attempts += 1;
        window.requestAnimationFrame(run);
      }
      return;
    }

    const container = document.getElementById("index-detail-scroll");
    if (container && container.contains(target)) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const top =
        targetRect.top - containerRect.top + container.scrollTop - 8;
      container.scrollTo({ top: Math.max(0, top), behavior });
      return;
    }

    target.scrollIntoView({ behavior, block: "start" });
  };

  // 等待 React 提交页签切换与详情模式布局。
  window.requestAnimationFrame(() => window.requestAnimationFrame(run));
}

export function scrollToGraph(): void {
  if (typeof window === "undefined") return;
  window.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

export function scrollToIndexPanel(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const panel = document.getElementById("index-panel");
  if (!panel) return;
  const top = panel.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

/**
 * 将右侧索引面板滚回顶部。
 * 桌面端使用独立滚动容器；移动端索引以页签形式挂在页面流中，回退到面板顶部。
 */
export function scrollIndexToTop(): void {
  if (typeof document === "undefined") return;
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  const aside = document.getElementById("index-index-scroll");
  if (!aside) {
    scrollToIndexPanel();
    return;
  }
  if (typeof aside.scrollTo === "function") {
    aside.scrollTo({ top: 0, behavior });
  } else {
    aside.scrollTop = 0;
  }
}

/**
 * 右侧索引的最后一个分组/章通常没有足够的后续内容，无法滚到吸顶控件下方。
 * 返回需要追加的底部余量；渲染为不可见 runway 后再执行跳转。
 */
export function indexScrollRunway(id: string): number {
  if (typeof document === "undefined") return 0;
  const target = document.getElementById(id);
  if (!target) return 0;

  const aside = document.getElementById("index-index-scroll");
  const container = aside ?? document.scrollingElement;
  if (!container) return 0;

  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const targetTop =
    targetRect.top - containerRect.top + container.scrollTop;
  const scrollMarginTop =
    Number.parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
  const visibleHeight = Math.max(0, container.clientHeight - scrollMarginTop);
  const remaining = container.scrollHeight - targetTop;

  return Math.max(0, Math.ceil(visibleHeight - remaining));
}

/** 读取根元素上的 CSS 像素变量，缺失或非法时返回回退值。 */
export function readCssPx(name: string, fallback: number): number {
  if (typeof window === "undefined") return fallback;
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(name);
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * 小屏页签的吸顶线：历史条 + 页签条 + 组件自己的吸顶条。
 * 吸顶条高度由调用方测量；未挂载时传 0。
 * 注意不能用各分组自己的 scroll-mt 代替：那里用的是固定的 4rem 估算。
 */
export function mobileViewStickyLine(stickyHeight: number): number {
  return (
    readCssPx("--history-h", 56) +
    readCssPx("--mobile-tabs-h", 52) +
    Math.max(0, stickyHeight)
  );
}

export interface ViewTopAnchor {
  anchorDomId: string | null;
  anchorResidual: number;
}

/**
 * 找出吸顶线下方最靠后的锚点节点，并记录它相对吸顶线的偏移。
 * 默认扫描 section[id]（关系分组/篇），章句考据可传 [data-view-anchor]。
 * 节点顺序即 DOM 顺序。
 */
export function measureTopAnchor(
  section: HTMLElement,
  line: number,
  anchorSelector = "section[id]",
): ViewTopAnchor {
  let anchorDomId: string | null = null;
  let anchorResidual = 0;
  for (const anchor of section.querySelectorAll<HTMLElement>(anchorSelector)) {
    if (!anchor.id) continue;
    const top = anchor.getBoundingClientRect().top;
    if (top <= line) {
      anchorDomId = anchor.id;
      anchorResidual = Math.round(top - line);
    }
  }
  return { anchorDomId, anchorResidual };
}

export interface ViewSectionSample extends ViewTopAnchor {
  /** 视图卡片顶边相对视口的偏移，用于像素级还原。 */
  sectionTop: number;
}

export type AnchorResolver = (
  section: HTMLElement,
  line: number,
) => ViewTopAnchor;

/**
 * 采样视图卡片的当前位置；卡片不可见（高度为 0）时返回 null。
 * 供小屏页签在离开时写入视图快照。
 */
export function measureViewSection(
  section: HTMLElement,
  line: number,
  getAnchor: AnchorResolver = (target, stickyLine) =>
    measureTopAnchor(target, stickyLine),
): ViewSectionSample | null {
  const rect = section.getBoundingClientRect();
  if (rect.height <= 0) return null;
  return {
    sectionTop: Math.round(rect.top),
    ...getAnchor(section, line),
  };
}

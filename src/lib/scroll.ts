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

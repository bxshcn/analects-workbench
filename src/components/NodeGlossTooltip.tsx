import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  computeAnchoredTooltipPlacement,
  type AnchoredTooltipPlacement,
} from "../lib/tooltip";

interface NodeGlossTooltipProps {
  id?: string;
  anchor: DOMRect;
  children: ReactNode;
}

/**
 * 锚定在索引节点胶囊上的释义浮层。
 * 通过 portal 脱离索引滚动容器，避免被 overflow 裁切。
 */
export function NodeGlossTooltip({
  id,
  anchor,
  children,
}: NodeGlossTooltipProps) {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const [placement, setPlacement] = useState<AnchoredTooltipPlacement | null>(
    null,
  );

  useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element || typeof window === "undefined") return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      setPlacement(
        computeAnchoredTooltipPlacement({
          anchor,
          size: { width: rect.width, height: rect.height },
          viewport: {
            width: window.innerWidth,
            height: window.innerHeight,
          },
        }),
      );
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [anchor]);

  const node = (
    <div
      ref={elementRef}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed left-0 top-0 z-50 rounded-md border border-ink/15 bg-paper/95 px-3 py-2 text-[11px] leading-relaxed text-ink shadow-float backdrop-blur-sm"
      style={{
        maxWidth: "min(22rem, calc(100vw - 1.5rem))",
        transform: placement
          ? `translate3d(${placement.left}px, ${placement.top}px, 0)`
          : "translate3d(-9999px, 0, 0)",
        willChange: "transform",
      }}
    >
      {children}
    </div>
  );

  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}

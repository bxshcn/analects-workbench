import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  computeTooltipPlacement,
  type TooltipPlacement,
} from "../lib/tooltip";

export interface ChartTooltipHandle {
  moveTo: (x: number, y: number) => void;
}

interface ChartTooltipProps {
  x: number;
  y: number;
  children: ReactNode;
  onEnter?: () => void;
  onLeave?: () => void;
}

export const ChartTooltip = forwardRef<ChartTooltipHandle, ChartTooltipProps>(
  function ChartTooltip({ x, y, children, onEnter, onLeave }, ref) {
    const elementRef = useRef<HTMLDivElement | null>(null);
    const pointRef = useRef({ x, y });
    const placementRef = useRef<TooltipPlacement | null>(null);
    const frameRef = useRef<number | null>(null);

    const apply = useCallback(() => {
      frameRef.current = null;
      const element = elementRef.current;
      if (!element || typeof window === "undefined") return;
      const rect = element.getBoundingClientRect();
      const placement = computeTooltipPlacement({
        pointer: pointRef.current,
        size: { width: rect.width, height: rect.height },
        viewport: { width: window.innerWidth, height: window.innerHeight },
        previous: placementRef.current,
      });
      placementRef.current = placement;
      element.style.transform = `translate3d(${placement.left}px, ${placement.top}px, 0)`;
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        moveTo(nextX: number, nextY: number) {
          pointRef.current = { x: nextX, y: nextY };
          if (frameRef.current === null) {
            frameRef.current = window.requestAnimationFrame(apply);
          }
        },
      }),
      [apply],
    );

    useLayoutEffect(() => {
      pointRef.current = { x, y };
      apply();
      return () => {
        if (frameRef.current !== null) {
          window.cancelAnimationFrame(frameRef.current);
          frameRef.current = null;
        }
      };
    }, [apply, x, y]);

    useEffect(() => {
      const element = elementRef.current;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => apply());
      observer.observe(element);
      return () => observer.disconnect();
    }, [apply]);

    const node = (
      <div
        ref={elementRef}
        className="pointer-events-auto fixed left-0 top-0 z-50 rounded-md border border-ink/15 bg-paper/95 px-3 py-2 text-[11px] leading-relaxed text-ink shadow-float backdrop-blur-sm"
        style={{
          maxWidth: "min(18rem, calc(100vw - 1.5rem))",
          touchAction: "manipulation",
          willChange: "transform",
        }}
        role="dialog"
        aria-label="图表详情"
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    );

    if (typeof document === "undefined") return node;
    return createPortal(node, document.body);
  },
);

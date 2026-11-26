import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export function ChartTooltip({
  x,
  y,
  children,
  onEnter,
  onLeave,
}: {
  x: number;
  y: number;
  children: ReactNode;
  onEnter?: () => void;
  onLeave?: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState({ left: x + 4, top: y + 4 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const gap = 4;
    const margin = 6;
    let left = x + gap;
    let top = y + gap;
    if (left + rect.width > window.innerWidth - margin) {
      left = x - rect.width - gap;
    }
    if (top + rect.height > window.innerHeight - margin) {
      top = y - rect.height - gap;
    }
    left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - rect.height - margin));
    setPosition((previous) =>
      previous.left === left && previous.top === top
        ? previous
        : { left, top },
    );
  }, [x, y]);

  const node = (
    <div
      ref={ref}
      className="pointer-events-auto fixed z-50 rounded-md border border-ink/15 bg-paper/95 px-3 py-2 text-[11px] leading-relaxed text-ink shadow-float backdrop-blur-sm"
      style={{
        left: position.left,
        top: position.top,
        maxWidth: "min(18rem, calc(100vw - 1.5rem))",
        touchAction: "manipulation",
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
}

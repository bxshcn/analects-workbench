export interface TooltipPoint {
  x: number;
  y: number;
}

export interface TooltipSize {
  width: number;
  height: number;
}

export interface TooltipViewport {
  width: number;
  height: number;
}

export type TooltipHorizontal = "left" | "right";
export type TooltipVertical = "above" | "below";

export interface TooltipPlacement {
  left: number;
  top: number;
  horizontal: TooltipHorizontal;
  vertical: TooltipVertical;
}

export interface TooltipPlacementInput {
  pointer: TooltipPoint;
  size: TooltipSize;
  viewport: TooltipViewport;
  /** 上一次的翻转方向，用于避免临界点来回跳动。 */
  previous?: TooltipPlacement | null;
  gap?: number;
  margin?: number;
  hysteresis?: number;
}

export interface AnchoredTooltipPlacement {
  left: number;
  top: number;
  vertical: TooltipVertical;
}

export interface AnchoredTooltipPlacementInput {
  anchor: Pick<DOMRect, "left" | "top" | "right" | "bottom">;
  size: TooltipSize;
  viewport: TooltipViewport;
  gap?: number;
  margin?: number;
}

const DEFAULT_GAP = 4;
const DEFAULT_MARGIN = 6;
const DEFAULT_HYSTERESIS = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function chooseSide<T extends string>(
  previous: T | undefined,
  primaryRoom: number,
  secondaryRoom: number,
  length: number,
  hysteresis: number,
  primary: T,
  secondary: T,
): T {
  if (previous === primary) {
    if (length <= primaryRoom + hysteresis) return primary;
    return secondaryRoom > primaryRoom ? secondary : primary;
  }
  if (previous === secondary) {
    if (length <= secondaryRoom + hysteresis) return secondary;
    return primaryRoom > secondaryRoom ? primary : secondary;
  }
  if (length <= primaryRoom) return primary;
  if (length <= secondaryRoom) return secondary;
  return primaryRoom >= secondaryRoom ? primary : secondary;
}

function containsPoint(
  placement: TooltipPlacement,
  size: TooltipSize,
  pointer: TooltipPoint,
): boolean {
  return (
    pointer.x >= placement.left &&
    pointer.x <= placement.left + size.width &&
    pointer.y >= placement.top &&
    pointer.y <= placement.top + size.height
  );
}

/**
 * 计算浮层相对指针的位置。
 *
 * - 默认放在指针右下方，空间不足时翻转到左侧/上方。
 * - 翻转带迟滞，避免指针在临界点附近移动时工具反复左右跳动。
 * - 视口允许时保证浮层不覆盖指针，避免 hover 自激。
 */
export function computeTooltipPlacement({
  pointer,
  size,
  viewport,
  previous = null,
  gap = DEFAULT_GAP,
  margin = DEFAULT_MARGIN,
  hysteresis = DEFAULT_HYSTERESIS,
}: TooltipPlacementInput): TooltipPlacement {
  const width = Math.max(0, size.width);
  const height = Math.max(0, size.height);
  const maxLeft = Math.max(margin, viewport.width - margin - width);
  const maxTop = Math.max(margin, viewport.height - margin - height);

  const roomRight = viewport.width - margin - (pointer.x + gap);
  const roomLeft = pointer.x - gap - margin;
  const roomBelow = viewport.height - margin - (pointer.y + gap);
  const roomAbove = pointer.y - gap - margin;

  let horizontal = chooseSide(
    previous?.horizontal,
    roomRight,
    roomLeft,
    width,
    hysteresis,
    "right",
    "left",
  );
  let vertical = chooseSide(
    previous?.vertical,
    roomBelow,
    roomAbove,
    height,
    hysteresis,
    "below",
    "above",
  );

  let left =
    horizontal === "right" ? pointer.x + gap : pointer.x - gap - width;
  let top = vertical === "below" ? pointer.y + gap : pointer.y - gap - height;

  left = Math.round(clamp(left, margin, maxLeft));
  top = Math.round(clamp(top, margin, maxTop));

  const placement: TooltipPlacement = { left, top, horizontal, vertical };

  if (width > 0 && height > 0 && containsPoint(placement, size, pointer)) {
    const belowTop = Math.round(pointer.y + gap);
    const aboveTop = Math.round(pointer.y - gap - height);
    if (belowTop + height <= viewport.height - margin) {
      top = belowTop;
      vertical = "below";
    } else if (aboveTop >= margin) {
      top = aboveTop;
      vertical = "above";
    } else {
      const rightLeft = Math.round(pointer.x + gap);
      const leftLeft = Math.round(pointer.x - gap - width);
      if (rightLeft + width <= viewport.width - margin) {
        left = rightLeft;
        horizontal = "right";
      } else if (leftLeft >= margin) {
        left = leftLeft;
        horizontal = "left";
      }
    }
    left = Math.round(clamp(left, margin, maxLeft));
    top = Math.round(clamp(top, margin, maxTop));
  }

  return { left, top, horizontal, vertical };
}

/**
 * 计算锚定在某个元素矩形上的浮层位置。
 *
 * - 默认放在锚点下方；下方空间不足时翻到上方。
 * - 水平方向对齐锚点左边缘，并收敛在视口安全边距内。
 */
export function computeAnchoredTooltipPlacement({
  anchor,
  size,
  viewport,
  gap = 8,
  margin = DEFAULT_MARGIN,
}: AnchoredTooltipPlacementInput): AnchoredTooltipPlacement {
  const width = Math.max(0, size.width);
  const height = Math.max(0, size.height);
  const belowTop = anchor.bottom + gap;
  const aboveTop = anchor.top - gap - height;
  const roomBelow = viewport.height - margin - belowTop;
  const roomAbove = anchor.top - gap - margin;
  const vertical: TooltipVertical =
    roomBelow >= height || roomBelow >= roomAbove ? "below" : "above";

  const maxLeft = Math.max(margin, viewport.width - margin - width);
  const maxTop = Math.max(margin, viewport.height - margin - height);
  const left = clamp(anchor.left, margin, maxLeft);
  const top = clamp(vertical === "below" ? belowTop : aboveTop, margin, maxTop);

  return {
    left: Math.round(left),
    top: Math.round(top),
    vertical,
  };
}

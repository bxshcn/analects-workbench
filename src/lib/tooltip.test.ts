import { describe, expect, it } from "vitest";
import {
  computeAnchoredTooltipPlacement,
  computeTooltipPlacement,
  type TooltipPlacement,
  type TooltipPoint,
  type TooltipSize,
} from "./tooltip";

const viewport = { width: 800, height: 600 };
const size: TooltipSize = { width: 200, height: 80 };

function place(
  pointer: TooltipPoint,
  previous?: TooltipPlacement | null,
  overrides: Partial<{ viewport: typeof viewport; size: TooltipSize }> = {},
): TooltipPlacement {
  return computeTooltipPlacement({
    pointer,
    size: overrides.size ?? size,
    viewport: overrides.viewport ?? viewport,
    previous: previous ?? null,
  });
}

function contains(placement: TooltipPlacement, pointer: TooltipPoint): boolean {
  return (
    pointer.x >= placement.left &&
    pointer.x <= placement.left + size.width &&
    pointer.y >= placement.top &&
    pointer.y <= placement.top + size.height
  );
}

describe("computeTooltipPlacement", () => {
  it("默认放在指针右下方", () => {
    expect(place({ x: 100, y: 100 })).toMatchObject({
      left: 104,
      top: 104,
      horizontal: "right",
      vertical: "below",
    });
  });

  it("右侧空间不足时翻转到左侧", () => {
    expect(place({ x: 700, y: 100 })).toMatchObject({
      left: 496,
      top: 104,
      horizontal: "left",
      vertical: "below",
    });
  });

  it("下方空间不足时翻转到上方", () => {
    expect(place({ x: 100, y: 550 })).toMatchObject({
      left: 104,
      top: 466,
      horizontal: "right",
      vertical: "above",
    });
  });

  it("右下角同时翻转", () => {
    expect(place({ x: 760, y: 560 })).toMatchObject({
      left: 556,
      top: 476,
      horizontal: "left",
      vertical: "above",
    });
  });

  it("临界点附近保留原方向，继续移动后才翻转", () => {
    const settled = place({ x: 500, y: 100 });
    expect(settled.horizontal).toBe("right");

    const nearEdge = place({ x: 600, y: 100 }, settled);
    expect(nearEdge.horizontal).toBe("right");

    const farEdge = place({ x: 700, y: 100 }, nearEdge);
    expect(farEdge.horizontal).toBe("left");
  });

  it("视口过窄时优先保持纵向间隔，不覆盖指针", () => {
    const narrow = { width: 220, height: 600 };
    const pointer = { x: 110, y: 100 };
    const placement = place(pointer, null, { viewport: narrow });
    expect(contains(placement, pointer)).toBe(false);
  });

  it("浮层尺寸尚未测量时仍紧跟指针", () => {
    expect(
      place({ x: 50, y: 50 }, null, { size: { width: 0, height: 0 } }),
    ).toMatchObject({ left: 54, top: 54 });
  });
});

describe("computeAnchoredTooltipPlacement", () => {
  const anchor = { left: 100, top: 200, right: 220, bottom: 236 };

  it("默认放在锚点下方", () => {
    expect(
      computeAnchoredTooltipPlacement({
        anchor,
        size: { width: 240, height: 96 },
        viewport,
      }),
    ).toEqual({ left: 100, top: 244, vertical: "below" });
  });

  it("下方空间不足时翻到上方", () => {
    expect(
      computeAnchoredTooltipPlacement({
        anchor: { left: 100, top: 520, right: 220, bottom: 556 },
        size: { width: 240, height: 96 },
        viewport,
      }),
    ).toEqual({ left: 100, top: 416, vertical: "above" });
  });

  it("右边缘自动收敛到安全边距内", () => {
    expect(
      computeAnchoredTooltipPlacement({
        anchor: { left: 700, top: 100, right: 780, bottom: 136 },
        size: { width: 240, height: 96 },
        viewport,
      }),
    ).toMatchObject({ left: 554, vertical: "below" });
  });
});

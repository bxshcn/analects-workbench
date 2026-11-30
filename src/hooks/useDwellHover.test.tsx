import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FocusEvent, MouseEvent } from "react";
import { useDwellHover } from "./useDwellHover";

function mouseEvent<T extends HTMLElement>(
  element: T,
  x = 0,
  y = 0,
): MouseEvent<T> {
  return {
    currentTarget: element,
    clientX: x,
    clientY: y,
  } as MouseEvent<T>;
}

function focusEvent<T extends HTMLElement>(element: T): FocusEvent<T> {
  return { currentTarget: element } as FocusEvent<T>;
}

describe("useDwellHover", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("默认驻留 600ms 后才显示", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(599);
    });
    expect(result.current.open).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.open).toBe(true);
  });

  it("指针移动超过容差会重置计时", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    act(() => result.current.handlers.onMouseMove(mouseEvent(element, 30, 10)));
    act(() => {
      vi.advanceTimersByTime(599);
    });
    expect(result.current.open).toBe(false);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.open).toBe(true);
  });

  it("离开后延迟 120ms 收起", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.open).toBe(true);

    act(() => result.current.handlers.onMouseLeave());
    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(result.current.open).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.open).toBe(false);
  });

  it("点击后立即收起", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.open).toBe(true);

    act(() => result.current.handlers.onClick());
    expect(result.current.open).toBe(false);
  });

  it("滚动会立即收起", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.open).toBe(true);

    act(() => {
      document.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.open).toBe(false);
  });

  it("键盘聚焦 150ms 后显示", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>(),
    );

    act(() => result.current.handlers.onFocus(focusEvent(element)));
    act(() => {
      vi.advanceTimersByTime(149);
    });
    expect(result.current.open).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.open).toBe(true);
  });

  it("enabled 为 false 时不显示", () => {
    const element = document.createElement("button");
    const { result } = renderHook(() =>
      useDwellHover<HTMLButtonElement>({ enabled: false }),
    );

    act(() => result.current.handlers.onMouseEnter(mouseEvent(element, 10, 10)));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.open).toBe(false);
  });
});

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDwellIntent, type DwellTarget } from "./useDwellIntent";

interface TestTarget extends DwellTarget {
  kind: "node" | "edge";
}

function target(key: string, x = 0, y = 0): TestTarget {
  return { key, kind: "node", point: { x, y } };
}

describe("useDwellIntent", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("599ms 不显示，600ms 显示", () => {
    const { result } = renderHook(() => useDwellIntent<TestTarget>());

    act(() => result.current.enter(target("per-a", 10, 10)));
    act(() => {
      vi.advanceTimersByTime(599);
    });
    expect(result.current.target).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.target?.key).toBe("per-a");
  });

  it("移动超过 10px 会重置计时", () => {
    const { result } = renderHook(() => useDwellIntent<TestTarget>());

    act(() => result.current.enter(target("per-a", 10, 10)));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    act(() => result.current.move(target("per-a", 30, 10)));
    act(() => {
      vi.advanceTimersByTime(599);
    });
    expect(result.current.target).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.target?.key).toBe("per-a");
  });

  it("离开 120ms 后隐藏并回调 onHide", () => {
    const onHide = vi.fn();
    const { result } = renderHook(() =>
      useDwellIntent<TestTarget>({ onHide }),
    );

    act(() => result.current.enter(target("per-a", 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.target?.key).toBe("per-a");

    act(() => result.current.leave("per-a"));
    act(() => {
      vi.advanceTimersByTime(119);
    });
    expect(result.current.target?.key).toBe("per-a");
    expect(onHide).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.target).toBeNull();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it("进入其他目标后，旧目标的 leave 不会误清除新目标", () => {
    const { result } = renderHook(() => useDwellIntent<TestTarget>());

    act(() => result.current.enter(target("per-a", 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    act(() => result.current.enter(target("per-b", 20, 20)));
    act(() => result.current.leave("per-a"));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.target?.key).toBe("per-b");
  });

  it("clear 立即隐藏", () => {
    const { result } = renderHook(() => useDwellIntent<TestTarget>());

    act(() => result.current.enter(target("per-a", 10, 10)));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.target).not.toBeNull();

    act(() => result.current.clear());
    expect(result.current.target).toBeNull();
  });
});

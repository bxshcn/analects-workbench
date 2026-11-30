import { useCallback, useEffect, useRef, useState } from "react";
import {
  DWELL_HIDE_DELAY,
  DWELL_HOVER_DELAY,
  DWELL_MOVE_TOLERANCE,
} from "../lib/hoverTiming";

export interface DwellPoint {
  x: number;
  y: number;
}

export interface DwellTarget {
  key: string;
  point: DwellPoint;
}

export interface DwellIntentOptions {
  /** 目标停留多久后显示，默认 600ms。 */
  delay?: number;
  /** 离开后多久隐藏并回调 onHide，默认 120ms。 */
  hideDelay?: number;
  /** 指针移动超过该距离则重置计时，默认 10px。 */
  moveTolerance?: number;
  enabled?: boolean;
  /** 离开并完成隐藏后调用，用于同步清除画布高亮。 */
  onHide?: () => void;
}

export interface DwellIntentResult<T extends DwellTarget> {
  /** 已经通过驻留、当前应显示的目标。 */
  target: T | null;
  enter: (target: T) => void;
  move: (target: T) => void;
  leave: (key: string) => void;
  clear: () => void;
}

/**
 * 集中式驻留状态机：适合一个容器内大量 D3 目标共用一个浮层。
 * 与 useDwellHover 共用 hoverTiming 常量，但按 target key 管理，
 * 不要求每个节点/丝带单独挂 hook。
 */
export function useDwellIntent<T extends DwellTarget>(
  options: DwellIntentOptions = {},
): DwellIntentResult<T> {
  const {
    delay = DWELL_HOVER_DELAY,
    hideDelay = DWELL_HIDE_DELAY,
    moveTolerance = DWELL_MOVE_TOLERANCE,
    enabled = true,
  } = options;

  const [target, setTarget] = useState<T | null>(null);
  const shownRef = useRef<T | null>(null);
  const pendingRef = useRef<T | null>(null);
  const originRef = useRef<DwellPoint | null>(null);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const activeRef = useRef(false);
  const onHideRef = useRef(options.onHide);
  onHideRef.current = options.onHide;

  const clearShowTimer = useCallback(() => {
    if (showTimer.current !== null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  const publish = useCallback((next: T | null) => {
    shownRef.current = next;
    setTarget(next);
  }, []);

  const scheduleShow = useCallback(
    (next: T, wait: number) => {
      clearShowTimer();
      pendingRef.current = next;
      showTimer.current = window.setTimeout(() => {
        showTimer.current = null;
        if (!activeRef.current) return;
        const pending = pendingRef.current;
        if (!pending) return;
        pendingRef.current = null;
        publish(pending);
      }, wait);
    },
    [clearShowTimer, publish],
  );

  const enter = useCallback(
    (next: T) => {
      if (!enabled) return;
      activeRef.current = true;
      clearHideTimer();
      const shown = shownRef.current;
      if (shown && shown.key === next.key) {
        publish(next);
        return;
      }
      const pending = pendingRef.current;
      if (pending && pending.key === next.key) {
        pendingRef.current = next;
        originRef.current = next.point;
        return;
      }
      if (shown) publish(null);
      originRef.current = next.point;
      scheduleShow(next, delay);
    },
    [clearHideTimer, delay, enabled, publish, scheduleShow],
  );

  const move = useCallback(
    (next: T) => {
      if (!enabled) return;
      activeRef.current = true;
      clearHideTimer();
      const shown = shownRef.current;
      if (shown && shown.key === next.key) return;
      const pending = pendingRef.current;
      if (!pending || pending.key !== next.key) {
        enter(next);
        return;
      }
      const updated = { ...pending, point: next.point };
      pendingRef.current = updated;
      const origin = originRef.current;
      if (!origin) {
        originRef.current = next.point;
        return;
      }
      const distance = Math.hypot(
        next.point.x - origin.x,
        next.point.y - origin.y,
      );
      if (distance <= moveTolerance) return;
      originRef.current = next.point;
      scheduleShow(updated, delay);
    },
    [clearHideTimer, delay, enabled, enter, moveTolerance, scheduleShow],
  );

  const leave = useCallback(
    (key: string) => {
      const shown = shownRef.current;
      const pending = pendingRef.current;
      const ownsShown = shown?.key === key;
      const ownsPending = pending?.key === key;
      if (!ownsShown && !ownsPending) return;

      activeRef.current = false;
      pendingRef.current = null;
      originRef.current = null;
      clearShowTimer();
      clearHideTimer();
      hideTimer.current = window.setTimeout(() => {
        hideTimer.current = null;
        if (shownRef.current) publish(null);
        onHideRef.current?.();
      }, hideDelay);
    },
    [clearHideTimer, clearShowTimer, hideDelay, publish],
  );

  const clear = useCallback(() => {
    activeRef.current = false;
    pendingRef.current = null;
    originRef.current = null;
    clearShowTimer();
    clearHideTimer();
    publish(null);
  }, [clearHideTimer, clearShowTimer, publish]);

  useEffect(() => {
    if (!enabled) clear();
  }, [clear, enabled]);

  useEffect(() => {
    return () => {
      clearShowTimer();
      clearHideTimer();
    };
  }, [clearHideTimer, clearShowTimer]);

  return { target, enter, move, leave, clear };
}

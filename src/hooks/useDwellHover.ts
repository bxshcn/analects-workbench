import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
} from "react";
import {
  DWELL_FOCUS_DELAY,
  DWELL_HIDE_DELAY,
  DWELL_HOVER_DELAY,
  DWELL_MOVE_TOLERANCE,
} from "../lib/hoverTiming";

export interface DwellHoverOptions {
  /** 鼠标停留多久后显示，默认 600ms。 */
  delay?: number;
  /** 离开后多久收起，默认 120ms。 */
  hideDelay?: number;
  /** 指针移动超过该距离则重置显示计时，默认 10px。 */
  moveTolerance?: number;
  /** 键盘聚焦后多久显示，默认 150ms。 */
  focusDelay?: number;
  enabled?: boolean;
}

export interface DwellHoverHandlers<T extends HTMLElement> {
  onMouseEnter: (event: MouseEvent<T>) => void;
  onMouseMove: (event: MouseEvent<T>) => void;
  onMouseLeave: () => void;
  onMouseDown: () => void;
  onClick: () => void;
  onFocus: (event: FocusEvent<T>) => void;
  onBlur: () => void;
}

export interface DwellHoverResult<T extends HTMLElement> {
  open: boolean;
  anchorRect: DOMRect | null;
  handlers: DwellHoverHandlers<T>;
}

interface Point {
  x: number;
  y: number;
}

/**
 * 驻留式悬停：只有指针在目标内停留足够久、且移动幅度不超过容差时才触发。
 * 用于索引中的节点释义，避免鼠标扫过胶囊时误弹浮层。
 */
export function useDwellHover<T extends HTMLElement = HTMLElement>(
  options: DwellHoverOptions = {},
): DwellHoverResult<T> {
  const {
    delay = DWELL_HOVER_DELAY,
    hideDelay = DWELL_HIDE_DELAY,
    moveTolerance = DWELL_MOVE_TOLERANCE,
    focusDelay = DWELL_FOCUS_DELAY,
    enabled = true,
  } = options;

  const [open, setOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [armed, setArmed] = useState(false);
  const openRef = useRef(false);
  const activeRef = useRef(false);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const originRef = useRef<Point | null>(null);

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

  const hideNow = useCallback(() => {
    clearShowTimer();
    clearHideTimer();
    activeRef.current = false;
    originRef.current = null;
    setArmed(false);
    if (openRef.current) {
      openRef.current = false;
      setOpen(false);
    }
    setAnchorRect(null);
  }, [clearHideTimer, clearShowTimer]);

  const scheduleShow = useCallback(
    (element: T, wait: number) => {
      clearShowTimer();
      showTimer.current = window.setTimeout(() => {
        showTimer.current = null;
        if (!activeRef.current) return;
        setAnchorRect(element.getBoundingClientRect());
        openRef.current = true;
        setOpen(true);
      }, wait);
    },
    [clearShowTimer],
  );

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = null;
      hideNow();
    }, hideDelay);
  }, [clearHideTimer, hideDelay, hideNow]);

  const onMouseEnter = useCallback(
    (event: MouseEvent<T>) => {
      if (!enabled) return;
      activeRef.current = true;
      setArmed(true);
      clearHideTimer();
      if (openRef.current) return;
      originRef.current = { x: event.clientX, y: event.clientY };
      scheduleShow(event.currentTarget, delay);
    },
    [clearHideTimer, delay, enabled, scheduleShow],
  );

  const onMouseMove = useCallback(
    (event: MouseEvent<T>) => {
      if (!enabled || openRef.current) return;
      const origin = originRef.current;
      if (!origin) return;
      const distance = Math.hypot(
        event.clientX - origin.x,
        event.clientY - origin.y,
      );
      if (distance <= moveTolerance) return;
      originRef.current = { x: event.clientX, y: event.clientY };
      scheduleShow(event.currentTarget, delay);
    },
    [delay, enabled, moveTolerance, scheduleShow],
  );

  const onMouseLeave = useCallback(() => {
    originRef.current = null;
    activeRef.current = false;
    clearShowTimer();
    if (!openRef.current) {
      setArmed(false);
      return;
    }
    scheduleHide();
  }, [clearShowTimer, scheduleHide]);

  const onFocus = useCallback(
    (event: FocusEvent<T>) => {
      if (!enabled) return;
      activeRef.current = true;
      setArmed(true);
      clearHideTimer();
      if (openRef.current) return;
      originRef.current = null;
      scheduleShow(event.currentTarget, focusDelay);
    },
    [clearHideTimer, enabled, focusDelay, scheduleShow],
  );

  const onBlur = useCallback(() => {
    activeRef.current = false;
    originRef.current = null;
    clearShowTimer();
    if (!openRef.current) {
      setArmed(false);
      return;
    }
    scheduleHide();
  }, [clearShowTimer, scheduleHide]);

  const onMouseDown = useCallback(() => {
    hideNow();
  }, [hideNow]);

  const onClick = useCallback(() => {
    hideNow();
  }, [hideNow]);

  useEffect(() => {
    if (!enabled) hideNow();
  }, [enabled, hideNow]);

  useEffect(() => {
    if (!armed) return;
    const onScroll = () => hideNow();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") hideNow();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") hideNow();
    };
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [armed, hideNow]);

  useEffect(() => {
    return () => {
      clearShowTimer();
      clearHideTimer();
    };
  }, [clearHideTimer, clearShowTimer]);

  return {
    open,
    anchorRect,
    handlers: {
      onMouseEnter,
      onMouseMove,
      onMouseLeave,
      onMouseDown,
      onClick,
      onFocus,
      onBlur,
    },
  };
}

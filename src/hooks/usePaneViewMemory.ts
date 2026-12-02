import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import {
  useAnalectsStore,
  type PaneViewSnapshot,
  type ViewPane,
} from "../store/analectsStore";
import {
  measureViewSection,
  scrollToIndexPanel,
  type AnchorResolver,
  type ViewSectionSample,
} from "../lib/scroll";
import { prefersReducedMotion } from "./useElementSize";

export type SnapshotOf<TPane extends ViewPane> = Extract<
  PaneViewSnapshot,
  { pane: TPane }
>;

export interface RestorablePaneViewOptions<TPane extends ViewPane> {
  pane: TPane;
  anchorId: string | null;
  isDesktop: boolean;
  /** 是否参与记忆（例如全文索引只在《论语》锚点启用），默认 true。 */
  enabled?: boolean;
}

/**
 * 取出与当前页签（+ 锚点）匹配、可还原的视图快照。
 * 桌面端、未启用或锚点变化时返回 null；跳转到别的节点后旧位置作废。
 */
export function useRestorablePaneView<TPane extends ViewPane>({
  pane,
  anchorId,
  isDesktop,
  enabled = true,
}: RestorablePaneViewOptions<TPane>): SnapshotOf<TPane> | null {
  const paneViews = useAnalectsStore((state) => state.paneViews);
  return useMemo(() => {
    if (!enabled || isDesktop || anchorId === null) return null;
    const snapshot = paneViews[pane];
    if (!snapshot || snapshot.anchorId !== anchorId) return null;
    return snapshot as SnapshotOf<TPane>;
  }, [anchorId, enabled, isDesktop, pane, paneViews]);
}

export interface PaneViewMemoryOptions<TPane extends ViewPane> {
  /** useRestorablePaneView 的结果；有值时才尝试还原。 */
  snapshot: SnapshotOf<TPane> | null;
  /** 是否参与记忆，默认 true。 */
  enabled?: boolean;
  anchorId: string | null;
  isDesktop: boolean;
  /** 视图卡片根节点，用于采样与还原。 */
  sectionRef: RefObject<HTMLElement | null>;
  /** 内容指纹；依赖组件状态，用 getter 取最新值。 */
  getSignature: () => string;
  /** 吸顶线高度（含本组件自己的吸顶条）。 */
  getStickyLine: () => number;
  /** 语义锚点解析：索引扫分组/篇，章句扫卡片，档案取自身。 */
  getAnchor: AnchorResolver;
  /** 补全快照：公共位置字段已由 hook 组好，展开状态由组件补充。 */
  buildSnapshot: (
    sample: ViewSectionSample,
    meta: { anchorId: string; signature: string },
  ) => SnapshotOf<TPane>;
  /** 写入底部余量；组件各自维护 DOM 或 state。 */
  applyRunway: (anchorDomId: string | null) => void;
  /** 本轮存在显式跳转请求时不还原记忆（显式意图优先）。 */
  explicitRequest?: boolean;
}

export interface PaneViewMemory {
  /** 离开当前页签前（点击胶囊、章句等）同步落盘。 */
  captureView: () => void;
}

/**
 * 小屏页签的视图记忆：采样滚动位置、离开时写入 store、回来时还原。
 *
 * 保存刻意有两条路径：
 * 1. 组件在"会立刻切换页签"的交互里先调用 captureView()，不依赖卸载顺序；
 * 2. 卸载时再兜底一次，覆盖从页签栏等组件外部触发的离开。
 *
 * 桌面端位置由独立滚动容器保存，因此 isDesktop 时整套逻辑停用。
 */
export function usePaneViewMemory<TPane extends ViewPane>(
  options: PaneViewMemoryOptions<TPane>,
): PaneViewMemory {
  const savePaneView = useAnalectsStore((state) => state.savePaneView);

  const optionsRef = useRef(options);
  const sampledRef = useRef<ViewSectionSample | null>(null);
  const restoredRef = useRef(false);
  const readyRef = useRef(false);

  // 组件每次渲染都可能更新 getter / buildSnapshot（依赖搜索词、展开状态等），
  // 统一经 ref 取最新闭包，避免交互与卸载兜底读到旧值。
  useEffect(() => {
    optionsRef.current = options;
  });

  const enabled =
    options.enabled !== false && !options.isDesktop && options.anchorId !== null;

  const sampleNow = useCallback(() => {
    const current = optionsRef.current;
    const section = current.sectionRef.current;
    if (!section) return null;
    const sample = measureViewSection(
      section,
      current.getStickyLine(),
      current.getAnchor,
    );
    if (sample) sampledRef.current = sample;
    return sample;
  }, []);

  const captureView = useCallback(() => {
    const current = optionsRef.current;
    if (current.enabled === false || current.isDesktop || !current.anchorId) {
      return;
    }
    const sample = sampleNow() ?? sampledRef.current;
    if (!sample) return;
    savePaneView(
      current.buildSnapshot(sample, {
        anchorId: current.anchorId,
        signature: current.getSignature(),
      }),
    );
  }, [sampleNow, savePaneView]);

  // 挂载后一帧内不写快照：StrictMode 的模拟卸载会在挂载当帧触发 cleanup，
  // 此时落盘会把刚读到的有效快照覆盖成"当前位置"。
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      readyRef.current = true;
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const captureRef = useRef(captureView);
  useEffect(() => {
    captureRef.current = captureView;
  }, [captureView]);

  useLayoutEffect(() => {
    return () => {
      if (!readyRef.current) return;
      captureRef.current();
    };
  }, []);

  // 挂载期间按帧节流采样，供卸载兜底与还原后的校准使用。
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        sampleNow();
      });
    };
    sampleNow();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [enabled, sampleNow]);

  const { snapshot, explicitRequest = false } = options;

  useEffect(() => {
    if (restoredRef.current) return;
    if (!enabled) return;
    if (explicitRequest) {
      // 显式跳转（图谱点选）优先，本轮不再回头还原记忆。
      restoredRef.current = true;
      return;
    }
    if (!snapshot) return;
    restoredRef.current = true;

    const current = optionsRef.current;
    const signatureMatches = snapshot.signature === current.getSignature();
    const targetAnchor = snapshot.anchorDomId
      ? document.getElementById(snapshot.anchorDomId)
      : null;
    const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
    current.applyRunway(snapshot.anchorDomId);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const section = current.sectionRef.current;
        if (!section) return;
        let target: number | null = null;
        if (signatureMatches) {
          target =
            window.scrollY +
            section.getBoundingClientRect().top -
            snapshot.sectionTop;
        } else if (targetAnchor) {
          target =
            window.scrollY +
            targetAnchor.getBoundingClientRect().top -
            current.getStickyLine() -
            snapshot.anchorResidual;
        }
        if (target === null) {
          scrollToIndexPanel();
          return;
        }
        window.scrollTo({ top: Math.max(0, Math.round(target)), behavior });
        window.requestAnimationFrame(sampleNow);
      });
    });
  }, [enabled, explicitRequest, sampleNow, snapshot]);

  return { captureView };
}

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
  type IndexViewSnapshot,
} from "../store/analectsStore";
import {
  measureIndexSection,
  scrollToIndexPanel,
  type IndexSectionSample,
} from "../lib/scroll";
import { prefersReducedMotion } from "./useElementSize";

export type IndexViewPane = IndexViewSnapshot["pane"];
export type SnapshotOf<TPane extends IndexViewPane> = Extract<
  IndexViewSnapshot,
  { pane: TPane }
>;

export interface RestorableIndexViewOptions<TPane extends IndexViewPane> {
  pane: TPane;
  anchorId: string | null;
  isDesktop: boolean;
  /** 是否参与记忆（例如全文索引只在《论语》锚点启用），默认 true。 */
  enabled?: boolean;
}

/**
 * 取出与当前索引（页签 + 锚点）匹配、可还原的视图快照。
 * 桌面端、未启用或锚点变化时返回 null；跳转到别的节点后旧位置作废。
 */
export function useRestorableIndexView<TPane extends IndexViewPane>({
  pane,
  anchorId,
  isDesktop,
  enabled = true,
}: RestorableIndexViewOptions<TPane>): SnapshotOf<TPane> | null {
  const indexView = useAnalectsStore((state) => state.indexView);
  return useMemo(() => {
    if (!enabled || isDesktop || anchorId === null || !indexView) return null;
    if (indexView.pane !== pane) return null;
    if (indexView.anchorId !== anchorId) return null;
    return indexView as SnapshotOf<TPane>;
  }, [anchorId, enabled, indexView, isDesktop, pane]);
}

export interface IndexViewMemoryOptions<TPane extends IndexViewPane> {
  /** useRestorableIndexView 的结果；有值时才尝试还原。 */
  snapshot: SnapshotOf<TPane> | null;
  /** 是否参与记忆，默认 true。 */
  enabled?: boolean;
  anchorId: string | null;
  isDesktop: boolean;
  /** 索引卡片根节点，用于采样与还原。 */
  sectionRef: RefObject<HTMLElement | null>;
  /** 内容指纹；依赖组件状态，用 getter 取最新值。 */
  getSignature: () => string;
  /** 吸顶线高度（含本组件自己的吸顶条）。 */
  getStickyLine: () => number;
  /** 补全快照：公共位置字段已由 hook 组好，展开状态由组件补充。 */
  buildSnapshot: (
    sample: IndexSectionSample,
    meta: { anchorId: string; signature: string },
  ) => SnapshotOf<TPane>;
  /** 写入底部余量；组件各自维护 DOM 或 state。 */
  applyRunway: (groupId: string | null) => void;
  /** 本轮存在显式跳转请求时不还原记忆（显式意图优先）。 */
  explicitRequest?: boolean;
}

export interface IndexViewMemory {
  /** 离开当前索引前（点击胶囊、章句等）同步落盘。 */
  captureView: () => void;
}

/**
 * 小屏索引的视图记忆：采样滚动位置、离开时写入 store、回来时还原。
 *
 * 保存刻意有两条路径：
 * 1. 组件在"会立刻切换页签"的交互里先调用 captureView()，不依赖卸载顺序；
 * 2. 卸载时再兜底一次，覆盖从页签栏等组件外部触发的离开。
 *
 * 桌面端位置由独立滚动容器保存，因此 isDesktop 时整套逻辑停用。
 */
export function useIndexViewMemory<TPane extends IndexViewPane>(
  options: IndexViewMemoryOptions<TPane>,
): IndexViewMemory {
  const saveIndexView = useAnalectsStore((state) => state.saveIndexView);

  const optionsRef = useRef(options);
  const sampledRef = useRef<IndexSectionSample | null>(null);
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
    const sample = measureIndexSection(section, current.getStickyLine());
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
    saveIndexView(
      current.buildSnapshot(sample, {
        anchorId: current.anchorId,
        signature: current.getSignature(),
      }),
    );
  }, [sampleNow, saveIndexView]);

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
    const targetGroup = snapshot.groupId
      ? document.getElementById(snapshot.groupId)
      : null;
    const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
    current.applyRunway(snapshot.groupId);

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
        } else if (targetGroup) {
          target =
            window.scrollY +
            targetGroup.getBoundingClientRect().top -
            current.getStickyLine() -
            snapshot.residual;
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

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, FileText, Info } from "lucide-react";
import { useAnalectsStore } from "../store/analectsStore";
import {
  NODE_TYPE_COLOR,
  NODE_TYPE_LABEL,
  WORK_NODE_FALLBACK,
  WORK_NODE_ID,
} from "../lib/constants";
import { InlineSkeleton } from "./Skeleton";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  usePaneViewMemory,
  useRestorablePaneView,
} from "../hooks/usePaneViewMemory";
import { mobileViewStickyLine } from "../lib/scroll";
import type { CoreNode, DetailNode } from "../types/data";

export function useAnchorNode(): {
  node: CoreNode | DetailNode | null;
  detail: DetailNode | null;
  detailsLoading: boolean;
  detailsError: boolean;
  isCore: boolean;
  isWork: boolean;
} {
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const core = useAnalectsStore((state) => state.data.core.data);
  const detailsState = useAnalectsStore((state) => state.data.details);
  return useMemo(() => {
    const coreNode = core?.nodes.find((node) => node.id === anchorId) ?? null;
    const detail = anchorId
      ? (detailsState.data?.[anchorId] ?? null)
      : null;
    const isWork = anchorId === WORK_NODE_ID;
    const node = coreNode ?? detail ?? (isWork ? WORK_NODE_FALLBACK : null);
    const isCore = (core?.edges ?? []).some(
      (edge) => edge.source_id === anchorId || edge.target_id === anchorId,
    );
    return {
      node,
      detail,
      detailsLoading:
        detailsState.status === "loading" || detailsState.status === "idle",
      detailsError: detailsState.status === "error",
      isCore,
      isWork,
    };
  }, [anchorId, core, detailsState]);
}

export function NodeProfile() {
  const { node, detail, detailsLoading, detailsError, isCore, isWork } =
    useAnchorNode();
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const indexScroll = useAnalectsStore((state) => state.indexScroll);
  const consumeIndexScroll = useAnalectsStore(
    (state) => state.consumeIndexScroll,
  );
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const sectionRef = useRef<HTMLElement | null>(null);

  // 小屏视图记忆：展开状态与滚动位置一起存取（桌面端由独立容器保存）。
  const restoreCandidate = useRestorablePaneView<"profile">({
    pane: "profile",
    anchorId,
    isDesktop,
  });

  const [expanded, setExpanded] = useState(
    () => restoreCandidate?.expanded ?? false,
  );

  // 只在锚点真正变化时收起；跳过挂载，避免清掉刚恢复的展开状态。
  const previousAnchorRef = useRef(anchorId);
  useEffect(() => {
    if (previousAnchorRef.current === anchorId) return;
    previousAnchorRef.current = anchorId;
    setExpanded(false);
  }, [anchorId]);

  usePaneViewMemory<"profile">({
    snapshot: restoreCandidate,
    anchorId,
    isDesktop,
    sectionRef,
    getSignature: () =>
      `${
        detailsLoading ? "loading" : detailsError ? "error" : "ready"
      }|${detail?.gloss?.length ?? 0}|${detail?.commentary?.length ?? 0}`,
    getStickyLine: () => mobileViewStickyLine(0),
    getAnchor: (section, line) => ({
      anchorDomId: "node-profile",
      anchorResidual: Math.round(section.getBoundingClientRect().top - line),
    }),
    buildSnapshot: (sample, meta) => ({
      pane: "profile",
      anchorId: meta.anchorId,
      signature: meta.signature,
      sectionTop: sample.sectionTop,
      anchorDomId: sample.anchorDomId,
      anchorResidual: sample.anchorResidual,
      expanded,
    }),
    applyRunway: () => {},
    // 图谱点选节点会显式要求回到索引顶部；本轮不再还原旧位置。
    explicitRequest: indexScroll?.target.kind === "top",
  });

  // 档案页签自己消费顶部请求，避免它滞留到下次打开关系索引。
  useEffect(() => {
    if (!indexScroll || indexScroll.target.kind !== "top" || isDesktop) return;
    consumeIndexScroll(indexScroll.nonce);
  }, [consumeIndexScroll, indexScroll, isDesktop]);

  if (!node) {
    return null;
  }

  const gloss = detail?.gloss;
  const commentary = detail?.commentary;

  return (
    <section
      id="node-profile"
      ref={sectionRef}
      className="scroll-mt-[calc(var(--history-h,3.5rem)+1rem)] rounded-lg border border-ink/10 bg-white/80 p-5 shadow-paper sm:p-6"
      aria-label="当前节点档案"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h2 className="text-2xl tracking-[0.08em] text-ink">{node.canonical_name}</h2>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]"
          style={{
            borderColor: `${NODE_TYPE_COLOR[node.type]}55`,
            color: NODE_TYPE_COLOR[node.type],
            backgroundColor: `${NODE_TYPE_COLOR[node.type]}0D`,
          }}
        >
          <span
            className="stat-dot"
            style={{ backgroundColor: NODE_TYPE_COLOR[node.type] }}
            aria-hidden
          />
          {NODE_TYPE_LABEL[node.type]}
        </span>
        <span className="text-[10px] tracking-[0.16em] text-ink-faint">
          {isWork ? "全文典籍" : isCore ? "核心节点" : "扩展节点"}
        </span>
        {node.source_refs.length > 0 ? (
          <span className="ml-auto flex items-center gap-1 text-[11px] text-ink-faint">
            <FileText size={13} strokeWidth={1.5} aria-hidden />
            出处 {node.source_refs.length}
          </span>
        ) : null}
      </div>

      {node.alias && node.alias.length > 0 ? (
        <p className="mt-2 text-xs text-ink-faint">
          别名：{node.alias.join("、")}
        </p>
      ) : null}

      <div className="mt-4 border-t border-ink/10 pt-4">
        <p className="mb-2 text-[10px] tracking-[0.22em] text-ink-faint">概要释义</p>
        {detailsLoading && !detail ? (
          <InlineSkeleton lines={3} />
        ) : detailsError && !detail ? (
          <p className="text-xs text-ink-faint">
            详情数据加载失败，请使用首屏底部错误条重试。
          </p>
        ) : (
          <p className="whitespace-pre-line text-[13.5px] leading-[1.9] text-ink-soft">
            {gloss || "暂无概要释义"}
          </p>
        )}
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls="node-commentary"
          disabled={detailsLoading && !detail}
          className="flex min-h-[40px] items-center gap-2 text-xs text-ink-soft transition-colors hover:text-vermilion disabled:cursor-wait disabled:opacity-60"
        >
          <Info size={14} strokeWidth={1.5} aria-hidden />
          {expanded ? "收起扩展释义" : "展开扩展释义"}
          <ChevronDown
            size={15}
            strokeWidth={1.5}
            aria-hidden
            className={`transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>
        <div
          id="node-commentary"
          className={`grid transition-[grid-template-rows] duration-300 ease-paper ${
            expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            <div className="mt-2 rounded-md border border-ink/10 bg-paper-deep/30 p-4">
              {detailsLoading && !detail ? (
                <InlineSkeleton lines={4} />
              ) : (
                <p className="whitespace-pre-line text-[13px] leading-[1.95] text-ink-soft">
                  {commentary || "暂无扩展释义"}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useId } from "react";
import { BookOpen, Loader2 } from "lucide-react";
import { NODE_TYPE_COLOR, NODE_TYPE_LABEL } from "../lib/constants";
import { previewText } from "../lib/text";
import { useDwellHover } from "../hooks/useDwellHover";
import { NodeGlossTooltip } from "./NodeGlossTooltip";
import type { CoreNode } from "../types/data";

export function Capsule({
  node,
  weight,
  hasVerses,
  core,
  active,
  versesReady,
  gloss,
  glossLoading = false,
  onNavigate,
  onQuery,
}: {
  node: CoreNode;
  weight: number;
  hasVerses: boolean;
  core: boolean;
  active: boolean;
  versesReady: boolean;
  gloss?: string;
  glossLoading?: boolean;
  onNavigate: () => void;
  onQuery: () => void;
}) {
  const borderClass = core
    ? "border-ink/20 bg-white"
    : "border-dashed border-ink/30 bg-paper-deep/50";
  const glossEnabled = Boolean(gloss || glossLoading);
  const tooltipId = useId();
  const { open, anchorRect, handlers } = useDwellHover<HTMLButtonElement>({
    enabled: glossEnabled,
  });
  const tooltip =
    open && anchorRect ? (
      <NodeGlossTooltip id={tooltipId} anchor={anchorRect}>
        <GlossTooltipContent
          node={node}
          gloss={gloss}
          loading={glossLoading}
        />
      </NodeGlossTooltip>
    ) : null;
  const handleNavigate = () => {
    handlers.onClick();
    onNavigate();
  };

  if (!hasVerses) {
    return (
      <>
        <button
          type="button"
          {...handlers}
          onClick={handleNavigate}
          aria-describedby={open ? tooltipId : undefined}
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs text-ink-soft transition-colors hover:border-vermilion/50 hover:text-vermilion max-sm:min-h-[44px] ${borderClass}`}
          title={glossEnabled ? undefined : node.canonical_name}
        >
          <span
            className="stat-dot"
            style={{ backgroundColor: NODE_TYPE_COLOR[node.type] }}
            aria-hidden
          />
          <span>{node.canonical_name}</span>
        </button>
        {tooltip}
      </>
    );
  }

  return (
    <>
      <span
        className={`inline-flex min-h-[36px] items-stretch overflow-hidden rounded-full border text-xs transition-colors max-sm:min-h-[44px] ${
          active ? "border-vermilion/60 ring-1 ring-vermilion/30" : borderClass
        }`}
      >
        <button
          type="button"
          {...handlers}
          onClick={handleNavigate}
          aria-describedby={open ? tooltipId : undefined}
          className="flex items-center gap-1.5 px-3 text-ink-soft transition-colors hover:bg-ink/[0.04] hover:text-vermilion"
          title={
            glossEnabled
              ? undefined
              : `${node.canonical_name} · 权重 ${weight}`
          }
        >
          <span
            className="stat-dot"
            style={{ backgroundColor: NODE_TYPE_COLOR[node.type] }}
            aria-hidden
          />
          <span className="max-w-[10rem] truncate">{node.canonical_name}</span>
          <span className="text-ink-faint/50" aria-hidden>
            ·
          </span>
          <span className="tabular-nums text-ink-faint">{weight}</span>
        </button>
        <span className="w-px shrink-0 bg-ink/10" aria-hidden />
        <button
          type="button"
          onClick={onQuery}
          disabled={!versesReady}
          aria-label={`查原文：${node.canonical_name}`}
          title={versesReady ? "查原文" : "章句数据加载中"}
          className={`grid min-w-[36px] place-items-center transition-colors max-sm:min-w-[44px] ${
            active
              ? "bg-vermilion/10 text-vermilion"
              : "text-ink-faint hover:bg-ink/[0.04] hover:text-vermilion"
          } disabled:cursor-wait disabled:opacity-50`}
        >
          {versesReady ? (
            <BookOpen size={14} strokeWidth={1.5} aria-hidden />
          ) : (
            <Loader2
              size={14}
              strokeWidth={1.5}
              className="animate-spin"
              aria-hidden
            />
          )}
        </button>
      </span>
      {tooltip}
    </>
  );
}

function GlossTooltipContent({
  node,
  gloss,
  loading,
}: {
  node: CoreNode;
  gloss?: string;
  loading: boolean;
}) {
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="text-[13px] font-semibold leading-snug text-ink">
          {node.canonical_name}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-ink-faint">
          <span
            className="stat-dot"
            style={{ backgroundColor: NODE_TYPE_COLOR[node.type] }}
            aria-hidden
          />
          {NODE_TYPE_LABEL[node.type]}
        </span>
        {node.alias?.length ? (
          <span className="break-words text-[10.5px] text-ink-faint">
            （{node.alias.join("、")}）
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[11.5px] leading-[1.7] text-ink-soft">
        {gloss
          ? previewText(gloss, 90)
          : loading
            ? "释义加载中…"
            : "暂无概要释义"}
      </p>
      {gloss ? (
        <p className="mt-1 text-[10px] text-ink-faint">
          点击名称查看完整档案
        </p>
      ) : null}
    </>
  );
}

export function VerseCapsule({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-[36px] items-center rounded-full border px-3 text-xs transition-colors max-sm:min-h-[44px] ${
        active
          ? "border-vermilion/60 bg-vermilion/[0.08] text-vermilion-deep"
          : "border-ink/20 bg-white text-ink-soft hover:border-vermilion/40 hover:text-vermilion"
      }`}
    >
      {label}
    </button>
  );
}

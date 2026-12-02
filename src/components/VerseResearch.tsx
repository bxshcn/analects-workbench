import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronsUp, Loader2, RefreshCw } from "lucide-react";
import { VerseCard } from "./VerseCard";
import {
  useAnalectsStore,
  type ActiveQuery,
} from "../store/analectsStore";
import { formatTriple, sortVerses } from "../lib/graph";
import { buildHighlightKeywords } from "../lib/highlight";
import {
  measureTopAnchor,
  mobileViewStickyLine,
  scrollDetailTo,
} from "../lib/scroll";
import { prefersReducedMotion } from "../hooks/useElementSize";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  usePaneViewMemory,
  useRestorablePaneView,
} from "../hooks/usePaneViewMemory";
import type { CoreNode } from "../types/data";

function defaultExpandedCodes(
  query: ActiveQuery | null,
  readingCode: string | null,
): Set<string> {
  const singleCode =
    readingCode ?? (query?.verseCodes.length === 1 ? query.verseCodes[0] : null);
  return new Set(singleCode ? [singleCode] : []);
}

export function VerseResearch() {
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const core = useAnalectsStore((state) => state.data.core.data);
  const details = useAnalectsStore((state) => state.data.details.data);
  const verseState = useAnalectsStore((state) => state.data.verses);
  const query = useAnalectsStore((state) => state.query);
  const readingCode = useAnalectsStore((state) => state.readingCode);
  const retryBackground = useAnalectsStore((state) => state.retryBackground);
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const headerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  // 关系/阅读码上下文：只有同一上下文的快照才允许还原。
  const contextKey = [
    query?.edgeKey ?? "",
    query?.direction ?? "",
    query?.verseCodes.join(",") ?? "",
    readingCode ?? "",
  ].join("|");

  const restoreCandidate = useRestorablePaneView<"verses">({
    pane: "verses",
    anchorId,
    isDesktop,
  });
  const snapshot =
    restoreCandidate?.contextKey === contextKey ? restoreCandidate : null;

  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set(
        snapshot?.expanded ?? [...defaultExpandedCodes(query, readingCode)],
      ),
  );

  const previousContextRef = useRef(contextKey);

  const nodeById = useMemo(() => {
    const map = new Map<string, CoreNode>();
    for (const item of core?.nodes ?? []) map.set(item.id, item);
    for (const item of Object.values(details ?? {})) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return map;
  }, [core, details]);

  const verseByCode = useMemo(
    () => new Map((verseState.data ?? []).map((verse) => [verse.code, verse])),
    [verseState.data],
  );

  // 上下文变化时回到默认展开；挂载时跳过，避免清掉刚从快照恢复的展开状态。
  useEffect(() => {
    if (previousContextRef.current === contextKey) return;
    previousContextRef.current = contextKey;
    setExpanded(defaultExpandedCodes(query, readingCode));
  }, [contextKey, query, readingCode]);

  const anchor = anchorId ? nodeById.get(anchorId) ?? null : null;
  const target = query ? nodeById.get(query.targetId) ?? null : null;
  const readingVerse = readingCode ? verseByCode.get(readingCode) ?? null : null;

  const queryVerses = useMemo(() => {
    if (!query || readingCode) return [];
    const verses = query.verseCodes
      .map((code) => verseByCode.get(code))
      .filter((verse): verse is NonNullable<typeof verse> => Boolean(verse));
    return sortVerses(verses);
  }, [query, readingCode, verseByCode]);

  const activeVerses = readingCode ? (readingVerse ? [readingVerse] : []) : queryVerses;
  const expandedCount = activeVerses.filter((verse) => expanded.has(verse.code)).length;

  // 小屏视图记忆：展开注疏与滚动位置一起存取（桌面端由独立容器保存）。
  usePaneViewMemory<"verses">({
    snapshot,
    anchorId,
    isDesktop,
    sectionRef,
    getSignature: () =>
      `${verseState.status}|${contextKey}|${activeVerses.length}`,
    getStickyLine: () =>
      mobileViewStickyLine(
        headerRef.current?.getBoundingClientRect().height ?? 0,
      ),
    getAnchor: (section, line) => {
      const anchor = measureTopAnchor(section, line, "[data-view-anchor]");
      return anchor.anchorDomId
        ? anchor
        : {
            anchorDomId: "verse-research-panel",
            anchorResidual: Math.round(
              section.getBoundingClientRect().top - line,
            ),
          };
    },
    buildSnapshot: (sample, meta) => ({
      pane: "verses",
      anchorId: meta.anchorId,
      signature: meta.signature,
      sectionTop: sample.sectionTop,
      anchorDomId: sample.anchorDomId,
      anchorResidual: sample.anchorResidual,
      contextKey,
      expanded: [...expanded],
    }),
    applyRunway: () => {},
  });

  const toggleVerse = (code: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const headerTriple =
    query && anchor && target
      ? formatTriple(
          anchor.canonical_name,
          target.canonical_name,
          query.relation,
          query.direction,
        )
      : null;

  const scrollVerseIntoView = () => {
    const desktop = Boolean(document.getElementById("index-detail-scroll"));
    if (!desktop && activeVerses.length === 1) {
      let attempts = 0;
      const run = () => {
        const content = contentRef.current;
        if (!content) {
          if (attempts < 4) {
            attempts += 1;
            window.requestAnimationFrame(run);
          }
          return;
        }
        const panel = document.getElementById("index-panel");
        const history =
          panel?.firstElementChild instanceof HTMLElement
            ? panel.firstElementChild.getBoundingClientRect().height
            : 0;
        const tabs =
          document
            .querySelector<HTMLElement>(
              '#index-panel nav[aria-label="底部索引分区"]',
            )
            ?.getBoundingClientRect().height ?? 0;
        const header = headerRef.current?.getBoundingClientRect().height ?? 0;
        content.style.scrollMarginTop = `${Math.round(history + tabs + header + 8)}px`;
        content.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "start",
        });
      };
      window.requestAnimationFrame(() => window.requestAnimationFrame(run));
      return;
    }
    scrollDetailTo("verse-research");
  };

  useEffect(() => {
    // 本次挂载由视图记忆接管时，不再自动滚到章句内容。
    if (snapshot) return;
    if (!query && !readingCode) return;
    if (activeVerses.length === 0) return;
    const frame = window.requestAnimationFrame(scrollVerseIntoView);
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVerses.length, query, readingCode, snapshot]);

  if (!query && !readingCode) {
    return (
      <section
        className="grid min-h-[24vh] place-items-center rounded-lg border border-dashed border-ink/15 bg-white/40 px-6 py-12 text-center"
        aria-label="关系章句考据区"
      >
        <div className="max-w-md">
          <BookOpen
            size={22}
            strokeWidth={1.5}
            className="mx-auto mb-3 text-ink-faint"
            aria-hidden
          />
          <p className="text-[13px] leading-[1.9] text-ink-soft">
            点击右侧关系索引栏中的查原文图标，在此调阅双方相关的《论语》章句。
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      id="verse-research-panel"
      ref={sectionRef}
      className="rounded-lg border border-ink/10 bg-white/60 shadow-paper"
      aria-label="关系章句考据区"
    >
      <div
        ref={headerRef}
        className="sticky top-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem))] z-20 rounded-t-lg border-b border-ink/10 bg-paper px-4 py-3 shadow-[0_4px_12px_rgba(43,43,43,0.04)] lg:top-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {readingCode ? (
              <>
                <p className="text-[10px] tracking-[0.2em] text-ink-faint">典籍出处</p>
                <p className="mt-0.5 truncate text-sm text-ink">
                  {readingVerse
                    ? `[${readingVerse.chapter_title}·${readingVerse.code}]`
                    : `[${readingCode}]`}
                </p>
              </>
            ) : (
              <>
                <p className="text-[10px] tracking-[0.2em] text-ink-faint">关系语境</p>
                <p className="mt-0.5 truncate text-sm text-ink">{headerTriple}</p>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-ink-faint">
              匹配章句 {readingCode ? activeVerses.length : query?.verseCodes.length ?? 0}
            </span>
            {query ? (
              <button
                type="button"
                onClick={() => setExpanded(new Set())}
                disabled={expandedCount === 0}
                className={`flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 text-[11px] transition-colors max-sm:min-h-[44px] ${
                  expandedCount > 0
                    ? "border-vermilion/40 bg-vermilion/[0.07] text-vermilion hover:bg-vermilion/[0.12]"
                    : "border-ink/10 text-ink-faint/60"
                }`}
              >
                <ChevronsUp size={13} strokeWidth={1.5} aria-hidden />
                折叠全部注疏
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="px-4 pb-5 pt-4">
        {verseState.status === "error" ? (
          <div className="flex items-center justify-between rounded border border-vermilion/20 bg-vermilion/[0.04] px-3 py-2 text-xs text-ink-soft">
            <span>章句数据加载失败</span>
            <button
              type="button"
              onClick={() => void retryBackground()}
              className="flex items-center gap-1 text-vermilion hover:underline"
            >
              <RefreshCw size={12} strokeWidth={1.5} aria-hidden />
              重试
            </button>
          </div>
        ) : verseState.status !== "ready" ? (
          <p
            className="flex items-center gap-2 py-8 text-xs text-ink-faint"
            role="status"
          >
            <Loader2
              size={14}
              strokeWidth={1.5}
              className="animate-spin"
              aria-hidden
            />
            章句数据加载中
          </p>
        ) : activeVerses.length === 0 ? (
          <p className="py-8 text-center text-xs text-ink-faint">暂无关联章句</p>
        ) : (
          <div
            id="verse-research-content"
            ref={contentRef}
            className="space-y-4"
            style={{ overflowAnchor: "none" }}
          >
            {activeVerses.map((verse) => {
              const keywordNodes = readingCode
                ? anchor
                  ? [anchor]
                  : []
                : [anchor, target].filter((item): item is CoreNode => Boolean(item));
              const keywords = buildHighlightKeywords(keywordNodes, verse.verse);
              return (
                <VerseCard
                  key={verse.code}
                  verse={verse}
                  keywords={keywords}
                  expanded={expanded.has(verse.code)}
                  onToggle={() => toggleVerse(verse.code)}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}


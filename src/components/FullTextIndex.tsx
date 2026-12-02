import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { BookOpen, ChevronDown, Loader2, Search } from "lucide-react";
import { useAnalectsStore } from "../store/analectsStore";
import { WORK_NODE_ID } from "../lib/constants";
import { prefersReducedMotion, useElementSize } from "../hooks/useElementSize";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  usePaneViewMemory,
  useRestorablePaneView,
} from "../hooks/usePaneViewMemory";
import {
  indexScrollRunway,
  measureTopAnchor,
  mobileViewStickyLine,
  scrollToIndexPanel,
} from "../lib/scroll";
import type { Verse } from "../types/data";

interface ChapterGroup {
  chapter_num: number;
  chapter_title: string;
  verses: Verse[];
}

export function FullTextIndex() {
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const verseState = useAnalectsStore((state) => state.data.verses);
  const setReadingCode = useAnalectsStore((state) => state.setReadingCode);
  const setBottomPane = useAnalectsStore((state) => state.setBottomPane);
  const indexScroll = useAnalectsStore((state) => state.indexScroll);
  const consumeIndexScroll = useAnalectsStore(
    (state) => state.consumeIndexScroll,
  );
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isWork = anchorId === WORK_NODE_ID;
  const [runway, setRunway] = useState(0);
  const [stickyRef, stickySize] = useElementSize<HTMLDivElement>();
  const sectionRef = useRef<HTMLElement | null>(null);

  // 小屏视图记忆：采样滚动位置、离开前落盘、回来时还原（桌面端自动停用）。
  // getSignature/buildSnapshot 依赖后面的 query/expanded，闭包延迟取值即可。
  const restoreCandidate = useRestorablePaneView<"fulltext">({
    pane: "fulltext",
    anchorId,
    isDesktop,
    enabled: isWork,
  });

  const { captureView } = usePaneViewMemory<"fulltext">({
    snapshot: restoreCandidate,
    enabled: isWork,
    anchorId,
    isDesktop,
    sectionRef,
    getSignature: () => signature,
    getStickyLine: () =>
      mobileViewStickyLine(
        stickyRef.current?.getBoundingClientRect().height ?? 0,
      ),
    getAnchor: measureTopAnchor,
    buildSnapshot: (sample, meta) => ({
      pane: "fulltext",
      anchorId: meta.anchorId,
      signature: meta.signature,
      sectionTop: sample.sectionTop,
      anchorDomId: sample.anchorDomId,
      anchorResidual: sample.anchorResidual,
      openChapters: [...expanded],
      query,
    }),
    applyRunway: (groupId) =>
      setRunway(groupId ? indexScrollRunway(groupId) : 0),
    explicitRequest: indexScroll?.target.kind === "top",
  });

  const [query, setQuery] = useState(() => restoreCandidate?.query ?? "");
  const [expanded, setExpanded] = useState<Set<number>>(
    () => new Set(restoreCandidate?.openChapters ?? []),
  );

  /* 获取当前索引面板的章节数据，供滚动还原或卸载时写入 store。 */
  const groups = useMemo<ChapterGroup[]>(() => {
    const normalized = query.trim().toLowerCase();
    const map = new Map<number, ChapterGroup>();
    for (const verse of verseState.data ?? []) {
      if (
        normalized &&
        !`${verse.code} ${verse.chapter_title} ${verse.verse}`
          .toLowerCase()
          .includes(normalized)
      ) {
        continue;
      }
      const group = map.get(verse.chapter_num) ?? {
        chapter_num: verse.chapter_num,
        chapter_title: verse.chapter_title,
        verses: [],
      };
      group.verses.push(verse);
      map.set(verse.chapter_num, group);
    }
    return [...map.values()].sort(
      (left, right) => left.chapter_num - right.chapter_num,
    );
  }, [query, verseState.data]);

  const signature = useMemo(
    () =>
      [
        `query:${query.trim()}`,
        ...groups.map((group) => `${group.chapter_num}:${group.verses.length}`),
        `verses:${verseState.status}`,
      ].join("|"),
    [groups, query, verseState.status],
  );

  // 快照还原过的展开状态优先：只要内容指纹仍与快照一致，就不套用默认展开规则。
  const defaultExpandAllowed =
    !restoreCandidate || signature !== restoreCandidate.signature;

  useEffect(() => {
    if (!defaultExpandAllowed) return;
    if (query.trim()) {
      setExpanded(new Set(groups.map((group) => group.chapter_num)));
      return;
    }
    const initial =
      groups.length <= 3
        ? groups.map((group) => group.chapter_num)
        : groups.slice(0, 1).map((group) => group.chapter_num);
    setExpanded(new Set(initial));
  }, [defaultExpandAllowed, groups, query]);

  // 显式"回到顶部"请求优先于视图记忆；分组跳转只对关系索引有意义。
  // 单独成 effect：请求可能在挂载之后才到达，不能被"只还原一次"的锁挡住。
  useEffect(() => {
    if (!indexScroll || indexScroll.target.kind !== "top") return;
    if (isDesktop || !isWork) return;
    setRunway(0);
    scrollToIndexPanel();
    consumeIndexScroll(indexScroll.nonce);
  }, [consumeIndexScroll, indexScroll, isDesktop, isWork]);

  if (!isWork) return null;

  const totalVerses = verseState.data?.length ?? 0;
  const matchedVerses = groups.reduce(
    (sum, group) => sum + group.verses.length,
    0,
  );

  const toggle = (chapterNum: number) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(chapterNum)) next.delete(chapterNum);
      else next.add(chapterNum);
      return next;
    });
  };

  const openVerse = (code: string) => {
    // 页签会立刻切走，先同步落盘再导航，避免依赖卸载顺序。
    captureView();
    setReadingCode(code);
    setBottomPane("verses");
  };

  const jumpToChapter = (chapterNum: number) => {
    const id = `full-text-chapter-${chapterNum}`;
    const target = document.getElementById(id);
    if (!target) return;
    setExpanded((previous) => {
      const next = new Set(previous);
      next.add(chapterNum);
      return next;
    });
    setRunway(indexScrollRunway(id));
    window.requestAnimationFrame(() => {
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    });
  };

  return (
    <section
      id="full-text-index"
      ref={sectionRef}
      aria-label="《论语》全文索引"
      style={
        {
          "--fulltext-sticky-h": `${stickySize.height}px`,
        } as CSSProperties
      }
      className="scroll-mt-[calc(var(--history-h,3.5rem)+1rem)] rounded-lg border border-ink/10 bg-white/70 p-4 shadow-paper sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/10 pb-3">
        <h3 className="flex items-center gap-2 text-sm tracking-[0.18em] text-ink">
          <BookOpen size={16} strokeWidth={1.5} aria-hidden />
          《论语》全文索引
        </h3>
        <p className="text-[10px] text-ink-faint">
          {groups.length} 篇 ·{" "}
          {query.trim() ? `${matchedVerses} 条匹配` : `${totalVerses} 章`}
        </p>
      </div>

      <div
        ref={stickyRef}
        className="sticky top-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem))] z-20 -mx-4 mt-3 border-b border-ink/10 bg-paper/95 px-4 py-2 backdrop-blur-sm sm:-mx-5 sm:px-5 lg:top-0"
      >
        <label className="relative block">
          <Search
            size={14}
            strokeWidth={1.5}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setRunway(0);
            }}
            placeholder="搜索篇名、章句号或原文"
            aria-label="搜索《论语》全文"
            className="min-h-[40px] w-full rounded-full border border-ink/15 bg-paper/80 pl-8 pr-3 text-xs text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-vermilion/50"
          />
        </label>

        {!query.trim() && groups.length > 0 ? (
          <div
            className="mt-2 flex flex-wrap gap-1.5"
            aria-label="篇目快捷跳转"
          >
            {groups.map((group) => (
              <button
                key={group.chapter_num}
                type="button"
                onClick={() => jumpToChapter(group.chapter_num)}
                className="rounded-full border border-ink/10 bg-paper/70 px-2 py-0.5 text-[10px] text-ink-soft transition-colors hover:border-vermilion/40 hover:text-vermilion"
              >
                {group.chapter_title}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {verseState.status === "error" ? (
        <p className="mt-3 text-[11px] text-ink-faint">章句数据加载失败。</p>
      ) : verseState.status !== "ready" ? (
        <p className="mt-3 flex items-center gap-2 text-[11px] text-ink-faint">
          <Loader2
            size={13}
            strokeWidth={1.5}
            className="animate-spin"
            aria-hidden
          />
          章句数据加载中
        </p>
      ) : groups.length === 0 ? (
        <p className="mt-3 text-[11px] text-ink-faint">未找到匹配章句。</p>
      ) : (

        <div className="mt-3 space-y-2">
          {groups.map((group) => {
            const open = expanded.has(group.chapter_num);
            return (
              <section
                key={group.chapter_num}
                id={`full-text-chapter-${group.chapter_num}`}
                className="scroll-mt-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem)+var(--fulltext-sticky-h,0px))] rounded-md border border-ink/10 bg-paper/50 lg:scroll-mt-[calc(var(--fulltext-sticky-h,0px)+1rem)]"
              >
                <button
                  type="button"
                  onClick={() => toggle(group.chapter_num)}
                  aria-expanded={open}
                  className="flex min-h-[38px] w-full items-center gap-2 px-2.5 text-left text-[12px] text-ink-soft transition-colors hover:text-vermilion max-sm:min-h-[44px]"
                >
                  <ChevronDown
                    size={13}
                    strokeWidth={1.5}
                    aria-hidden
                    className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {group.chapter_title}
                  </span>
                  <span className="tabular-nums text-[10px] text-ink-faint">
                    {group.verses.length}
                  </span>
                </button>
                {open ? (
                  <div className="space-y-1 px-2.5 pb-2.5">
                    {group.verses.map((verse) => (
                      <button
                        key={verse.code}
                        type="button"
                        onClick={() => openVerse(verse.code)}
                        className="block w-full rounded px-2 py-1.5 text-left text-[11.5px] leading-[1.75] text-ink-soft transition-colors hover:bg-vermilion/[0.05] hover:text-ink"
                      >
                        <span className="mr-1.5 font-medium text-vermilion-deep">
                          [{verse.chapter_title}·{verse.code}]
                        </span>
                        <span className="whitespace-pre-line">{verse.verse}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
      <div aria-hidden style={{ height: runway }} />
    </section>
  );
}


import { useEffect } from "react";
import { ArrowLeft, BookOpen } from "lucide-react";
import { HistoryBar } from "./HistoryBar";
import { NodeProfile } from "./NodeProfile";
import { RelationIndex } from "./RelationIndex";
import { VerseResearch } from "./VerseResearch";
import { FullTextIndex } from "./FullTextIndex";
import { useAnalectsStore, type BottomPane } from "../store/analectsStore";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useElementSize } from "../hooks/useElementSize";
import { WORK_NODE_ID } from "../lib/constants";

const TABS: Array<{ key: BottomPane; label: string }> = [
  { key: "profile", label: "档案" },
  { key: "relations", label: "索引" },
  { key: "verses", label: "章句" },
];

export function BottomPanel() {
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const bottomPane = useAnalectsStore((state) => state.bottomPane);
  const setBottomPane = useAnalectsStore((state) => state.setBottomPane);
  const query = useAnalectsStore((state) => state.query);
  const readingCode = useAnalectsStore((state) => state.readingCode);
  const clearQuery = useAnalectsStore((state) => state.clearQuery);
  const setReadingCode = useAnalectsStore((state) => state.setReadingCode);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const isWork = anchorId === WORK_NODE_ID;
  const detailFocus = Boolean(query || readingCode);
  const [tabsRef, tabsSize] = useElementSize<HTMLElement>();

  useEffect(() => {
    const root = document.documentElement;
    if (tabsSize.height > 0) {
      root.style.setProperty("--mobile-tabs-h", `${tabsSize.height}px`);
    }
    return () => {
      root.style.removeProperty("--mobile-tabs-h");
    };
  }, [tabsSize.height]);

  return (
    <section
      id="index-panel"
      className="flex min-h-[100svh] w-full flex-col border-t border-ink/10 bg-paper pb-[env(safe-area-inset-bottom)] lg:h-[100dvh] lg:min-h-0 lg:pb-0"
      aria-label="《论语》概念索引与章句考据"
    >
      <HistoryBar />
      {!anchorId ? (
        <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 px-3 py-4 sm:px-6 lg:px-10 lg:py-6">
          <div className="grid min-h-[55svh] flex-1 place-items-center overflow-y-auto rounded-lg border border-dashed border-ink/15 bg-paper-deep/30 px-6 py-14 text-center no-scrollbar lg:min-h-0">
            <div className="max-w-md">
              <BookOpen
                size={28}
                strokeWidth={1.5}
                className="mx-auto mb-4 text-ink-faint"
                aria-hidden
              />
              <p className="text-base tracking-[0.16em] text-ink-soft">
                索引区等待锚定
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                在首屏弦图中点击人物，即可在此查阅档案、关系索引与原典章句。
                也可直接使用地址中的深链参数恢复查阅状态。
              </p>
            </div>
          </div>
        </div>
      ) : isDesktop ? (
        <div className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 px-4 pb-6 pt-6 sm:px-6 lg:px-10">
          <div className="grid min-h-0 w-full flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-8 overflow-hidden">
            <div
              id="index-detail-scroll"
              className="no-scrollbar min-h-0 min-w-0 overflow-y-auto overscroll-contain pr-8"
            >
              <div className="space-y-6">
                {detailFocus ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        clearQuery();
                        setReadingCode(null);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-ink/15 bg-white/70 px-3 text-[11px] text-ink-soft transition-colors hover:border-vermilion/40 hover:text-vermilion"
                    >
                      <ArrowLeft size={13} strokeWidth={1.5} aria-hidden />
                      返回档案
                    </button>
                  </div>
                ) : (
                  <NodeProfile />
                )}
                <div id="verse-research" className="scroll-mt-4">
                  <VerseResearch />
                </div>
              </div>
            </div>
            <aside
              id="index-index-scroll"
              className="no-scrollbar min-h-0 min-w-0 overflow-y-auto overscroll-contain border-l border-ink/10 pl-8"
            >
              {isWork ? <FullTextIndex /> : <RelationIndex />}
            </aside>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-[1440px] flex-1 px-3 pb-6 pt-0 sm:px-6">
          <nav
            ref={tabsRef}
            className="sticky top-[var(--history-h,3.5rem)] z-20 -mx-3 border-b border-ink/10 bg-paper/95 px-3 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6"
            aria-label="底部索引分区"
          >
            <div
              role="tablist"
              aria-label="底部索引页签"
              className="flex gap-1.5"
            >
              {TABS.map((tab) => {
                const active = bottomPane === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setBottomPane(tab.key)}
                    className={`min-h-[38px] flex-1 rounded-full border px-2 text-[11px] transition-colors max-sm:min-h-[44px] ${
                      active
                        ? "border-vermilion/50 bg-vermilion/[0.08] text-vermilion-deep"
                        : "border-ink/15 bg-white/70 text-ink-soft hover:border-vermilion/35"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="pt-4">
            {bottomPane === "profile" ? <NodeProfile /> : null}
            {bottomPane === "relations" ? (
              isWork ? <FullTextIndex /> : <RelationIndex />
            ) : null}
            {bottomPane === "verses" ? (
              <div
                id="verse-research"
                className="scroll-mt-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem)+1rem)]"
              >
                <VerseResearch />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

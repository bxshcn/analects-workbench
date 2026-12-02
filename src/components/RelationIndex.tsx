import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { BookOpen, Loader2, RefreshCw } from "lucide-react";
import { Capsule } from "./Capsule";
import {
  DEFAULT_GROUP_VISIBLE,
  ExpandableGroup,
  GroupHeader,
  SourceVerseList,
} from "./IndexGroups";
import { useAnchorNode } from "./NodeProfile";
import { useAnalectsStore } from "../store/analectsStore";
import {
  buildRelationGroups,
  computeCoreNodeIds,
  relationGroupId,
  sortVerses,
  type IndexEdgeItem,
} from "../lib/graph";
import { prefersReducedMotion } from "../hooks/useElementSize";
import { useMediaQuery } from "../hooks/useMediaQuery";
import {
  usePaneViewMemory,
  useRestorablePaneView,
} from "../hooks/usePaneViewMemory";
import {
  indexScrollRunway,
  measureTopAnchor,
  mobileViewStickyLine,
  scrollIndexToTop,
} from "../lib/scroll";
import type { CoreNode } from "../types/data";

export function RelationIndex() {
  {/* 
    anchorId: 当前锚点节点的 ID，可能为 null。 
    verseState: 章句数据，包含节点对应的章句信息。“典籍出处”
    query: 当前查询状态，包含锚点、目标节点、关系类型等信息。
    readingCode: 当前正在阅读的章句代码，可能为 null。
    navigate: 用于导航到指定节点的函数。
    setQuery: 用于设置查询状态的函数。
    setReadingCode: 用于设置当前阅读章句代码的函数。
    setBottomPane: 用于设置底部面板显示内容的函数。
  */}
  const anchorId = useAnalectsStore((state) => state.anchorId);
  const core = useAnalectsStore((state) => state.data.core.data);
  const details = useAnalectsStore((state) => state.data.details.data);
  const coState = useAnalectsStore((state) => state.data.coEdges);
  const detailsStatus = useAnalectsStore((state) => state.data.details.status);
  const verseState = useAnalectsStore((state) => state.data.verses);
  
  const query = useAnalectsStore((state) => state.query);
  const readingCode = useAnalectsStore((state) => state.readingCode);
  const navigate = useAnalectsStore((state) => state.anchorNode);
  const setQuery = useAnalectsStore((state) => state.setQuery);
  const setReadingCode = useAnalectsStore((state) => state.setReadingCode);
  const setBottomPane = useAnalectsStore((state) => state.setBottomPane);
  const retryBackground = useAnalectsStore((state) => state.retryBackground);
  const indexScroll = useAnalectsStore((state) => state.indexScroll);
  const consumeIndexScroll = useAnalectsStore(
    (state) => state.consumeIndexScroll,
  );
  const { node, detailsLoading } = useAnchorNode();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const runwayRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  const setRunwayHeight = useCallback((value: number) => {
    const spacer = runwayRef.current;
    if (spacer) spacer.style.height = `${Math.max(0, value)}px`;
  }, []);

  const jumpToGroup = useCallback(
    (id: string) => {
      const target = document.getElementById(id);
      if (!target) return;
      // 先清空旧余量再测量，避免上一次跳转的 runway 干扰本次计算。
      setRunwayHeight(0);
      setRunwayHeight(indexScrollRunway(id));
      target.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    },
    [setRunwayHeight],
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, CoreNode>();
    for (const item of core?.nodes ?? []) map.set(item.id, item);
    for (const item of Object.values(details ?? {})) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return map;
  }, [core, details]);

  const coreIds = useMemo(() => computeCoreNodeIds(core?.edges ?? []), [core]);

  const groups = useMemo(() => {
    if (!anchorId) return [];
    return buildRelationGroups({
      anchorId,
      nodeById,
      strongEdges: core?.edges ?? [],
      coEdges: coState.data?.edges ?? [],
    });
  }, [anchorId, nodeById, core, coState.data]);

  const anchorName =
    node?.canonical_name ?? nodeById.get(anchorId ?? "")?.canonical_name ?? "当前节点";

  const sourceVerses = useMemo(() => {
    const codes = new Set(node?.source_refs ?? []);
    if (codes.size === 0) return [];
    return sortVerses(
      (verseState.data ?? []).filter((verse) => codes.has(verse.code)),
    );
  }, [node, verseState.data]);

  // 内容指纹：后台数据补齐会改变索引高度，指纹不符时像素级还原失效。
  const signature = useMemo(
    () =>
      [
        ...groups.map((group) => `${group.key}:${group.items.length}`),
        `source:${sourceVerses.length}`,
        `details:${detailsStatus}`,
        `co:${coState.status}`,
        `verses:${verseState.status}`,
      ].join("|"),
    [
      coState.status,
      detailsStatus,
      groups,
      sourceVerses.length,
      verseState.status,
    ],
  );

  // 小屏页签的视图记忆：采样滚动位置、离开前落盘、回来时还原。
  // 桌面端位置由 #index-index-scroll 容器保存，hook 内会自动停用。
  const restoreCandidate = useRestorablePaneView<"relations">({
    pane: "relations",
    anchorId,
    isDesktop,
  });

  const { captureView } = usePaneViewMemory<"relations">({
    snapshot: restoreCandidate,
    anchorId,
    isDesktop,
    sectionRef,
    getSignature: () => signature,
    getStickyLine: () =>
      mobileViewStickyLine(navRef.current?.getBoundingClientRect().height ?? 0),
    getAnchor: measureTopAnchor,
    buildSnapshot: (sample, meta) => ({
      pane: "relations",
      anchorId: meta.anchorId,
      signature: meta.signature,
      sectionTop: sample.sectionTop,
      anchorDomId: sample.anchorDomId,
      anchorResidual: sample.anchorResidual,
      groupsVisible: { ...visibleByKeyRef.current },
      sourceChapters: [...sourceChaptersRef.current],
    }),
    applyRunway: (groupId) => {
      // 先清空旧余量再测量，避免上一次跳转的 runway 干扰本次计算。
      setRunwayHeight(0);
      if (groupId) setRunwayHeight(indexScrollRunway(groupId));
    },
    explicitRequest: indexScroll !== null,
  });

  // 快照不做"消费"处理，而是在每次离开时覆盖，因此同一停留里反复切页签
  // 仍能回到同一处；显式 indexScroll 到来时则只记录一次、不再回头还原。
  const visibleByKeyRef = useRef<Record<string, number>>(
    restoreCandidate?.groupsVisible ?? {},
  );
  const sourceChaptersRef = useRef<number[]>(
    restoreCandidate?.sourceChapters ?? [],
  );

  const handleNavigate = (item: IndexEdgeItem) => {
    captureView();
    navigate(item.other.id, { origin: "index" });
  };

  const handleQuery = (item: IndexEdgeItem) => {
    captureView();
    const direction =
      item.direction === "out" || item.direction === "in" ? item.direction : null;
    setQuery({
      anchorId: anchorId as string,
      targetId: item.other.id,
      relation: item.relation,
      direction,
      verseCodes: item.edge.share_refs,
      edgeKey: `${item.edge.source_id}|${item.edge.relation}|${item.edge.target_id}`,
      origin: "capsule",
    });
    setBottomPane("verses");
  };

  const handleReadVerse = (code: string) => {
    captureView();
    setReadingCode(code);
    setBottomPane("verses");
  };

  useEffect(() => {
    setRunwayHeight(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorId, setRunwayHeight]);

  // 图谱中的节点/关系选择会把滚动目标写入 store；右侧索引在此消费。
  // 移动端索引页签尚未挂载时请求会保留，等挂载后再执行。
  useEffect(() => {
    if (!indexScroll) return;
    const { target, nonce } = indexScroll;
    if (target.kind === "top") {
      setRunwayHeight(0);
      scrollIndexToTop();
    } else {
      jumpToGroup(target.groupId);
    }
    consumeIndexScroll(nonce);
  }, [indexScroll, jumpToGroup, setRunwayHeight, consumeIndexScroll]);

  const isActive = (item: IndexEdgeItem) =>
    readingCode === null &&
    query !== null &&
    query.anchorId === anchorId &&
    query.targetId === item.other.id &&
    query.relation === item.relation &&
    (item.direction === "none"
      ? query.direction === null
      : query.direction === item.direction);

  const versesReady =
    verseState.status === "ready" && detailsStatus === "ready";
  const sourceGroupId = "relation-group-source";
  const hasCoGroup = groups.some(
    (group) => group.key === "none:CO_OCCURS_WITH",
  );
  const quickLinks = [
    ...groups.map((group) => ({
      key: group.key,
      title: group.title,
      count: group.items.length,
      id: relationGroupId(group.key),
    })),
    ...(coState.status !== "ready" && !hasCoGroup
      ? [
          {
            key: "none:CO_OCCURS_WITH",
            title: "共现",
            count: 0,
            id: relationGroupId("none:CO_OCCURS_WITH"),
          },
        ]
      : []),
    {
      key: "source",
      title: "典籍出处",
      count: node?.source_refs.length ?? 0,
      id: sourceGroupId,
    },
  ];

  const renderCapsule = (item: IndexEdgeItem) => {
    const detail = details?.[item.other.id];
    return (
      <Capsule
        key={item.key}
        node={item.other}
        weight={item.edge.weight}
        hasVerses={item.edge.share_refs.length > 0}
        core={coreIds.has(item.other.id)}
        active={isActive(item)}
        versesReady={versesReady}
        gloss={detail?.gloss}
        glossLoading={
          !detail &&
          detailsStatus !== "ready" &&
          detailsStatus !== "error"
        }
        onNavigate={() => handleNavigate(item)}
        onQuery={() => handleQuery(item)}
      />
    );
  };

  return (
    <>
      <section
      ref={sectionRef}
      className="rounded-lg border border-ink/10 bg-white/70 p-4 shadow-paper sm:p-5"
      aria-label="关系索引"
    >
      <div className="flex items-baseline justify-between gap-3 border-b border-ink/10 pb-3">
        <h3 className="text-sm tracking-[0.18em] text-ink">关系索引</h3>
        <p className="text-[10px] text-ink-faint">
          {anchorName} · {groups.reduce((sum, group) => sum + group.items.length, 0)} 条
        </p>
      </div>

      <nav
        ref={navRef}
        className="sticky top-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem))] z-20 -mx-4 mt-3 border-b border-ink/10 bg-paper/95 px-4 py-2 backdrop-blur-sm sm:-mx-5 sm:px-5 lg:top-0"
        aria-label="关系快捷跳转"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[9px] tracking-[0.18em] text-ink-faint">
            跳转
          </span>
          {quickLinks.map((link) => (
            <button
              key={link.key}
              type="button"
              onClick={() => jumpToGroup(link.id)}
              title={`${link.title}，${link.count} 条`}
              className="rounded-full border border-ink/15 bg-white/80 px-2 py-0.5 text-[10px] leading-4 text-ink-soft transition-colors hover:border-vermilion/40 hover:text-vermilion"
            >
              {link.title}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-4 space-y-5">
        {groups.map((group) => (
          <ExpandableGroup
            key={group.key}
            id={relationGroupId(group.key)}
            title={group.title}
            items={group.items}
            render={renderCapsule}
            initialVisible={
              visibleByKeyRef.current[group.key] ?? DEFAULT_GROUP_VISIBLE
            }
            onVisibleChange={(value) => {
              visibleByKeyRef.current[group.key] = value;
            }}
          />
        ))}

        {coState.status !== "ready" ? (
          <section
            id={relationGroupId("none:CO_OCCURS_WITH")}
            aria-label="共现"
            className="scroll-mt-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem)+4rem)] lg:scroll-mt-20"
          >
            <GroupHeader title="共现" count={0} muted />
            {coState.status === "error" ? (
              <div className="mt-2 flex items-center justify-between rounded border border-vermilion/20 bg-vermilion/[0.04] px-3 py-2 text-[11px] text-ink-soft">
                <span>共现数据加载失败</span>
                <button
                  type="button"
                  onClick={() => void retryBackground()}
                  className="flex items-center gap-1 text-vermilion hover:underline"
                >
                  <RefreshCw size={12} strokeWidth={1.5} aria-hidden />
                  重试
                </button>
              </div>
            ) : (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
                <Loader2
                  size={12}
                  strokeWidth={1.5}
                  className="animate-spin"
                  aria-hidden
                />
                数据加载中
              </p>
            )}
          </section>
        ) : null}

        <section
          id={sourceGroupId}
          aria-label="典籍出处"
          className="scroll-mt-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem)+4rem)] lg:scroll-mt-20"
        >
          <GroupHeader
            title="典籍出处"
            count={node?.source_refs.length ?? 0}
            muted={(node?.source_refs.length ?? 0) === 0}
          />
          {detailsLoading && !node ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
              <Loader2
                size={12}
                strokeWidth={1.5}
                className="animate-spin"
                aria-hidden
              />
              数据加载中
            </p>
          ) : verseState.status === "error" ? (
            <div className="mt-2 flex items-center justify-between rounded border border-vermilion/20 bg-vermilion/[0.04] px-2.5 py-1.5 text-[11px] text-ink-soft">
              <span>章句数据加载失败</span>
              <button
                type="button"
                onClick={() => void retryBackground()}
                className="flex items-center gap-1 text-vermilion hover:underline"
              >
                <RefreshCw size={11} strokeWidth={1.5} aria-hidden />
                重试
              </button>
            </div>
          ) : verseState.status !== "ready" ? (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
              <Loader2
                size={12}
                strokeWidth={1.5}
                className="animate-spin"
                aria-hidden
              />
              章句数据加载中
            </p>
          ) : sourceVerses.length === 0 ? (
            <p className="mt-2 text-[11px] text-ink-faint">暂无出处记录</p>
          ) : (
            <SourceVerseList
              verses={sourceVerses}
              readingCode={readingCode}
              onRead={handleReadVerse}
              initialExpanded={restoreCandidate?.sourceChapters}
              autoExpandReading={!restoreCandidate}
              onExpandedChange={(chapters) => {
                sourceChaptersRef.current = chapters;
              }}
            />
          )}
        </section>
      </div>

      <div className="mt-5 border-t border-ink/10 pt-3 text-[10px] leading-relaxed text-ink-faint">
        <p className="flex items-center gap-1.5">
          <BookOpen size={12} strokeWidth={1.5} aria-hidden />
          点击查原文图标，左侧下部展示双方关联章句。
        </p>
        <p className="mt-1">实线为核心节点，虚线为扩展节点。权重为关联章句数。</p>
      </div>
      <div ref={runwayRef} aria-hidden style={{ height: 0 }} />
    </section>

    </>
  );
}



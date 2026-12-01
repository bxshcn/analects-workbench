import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { VerseCapsule } from "./Capsule";
import type { IndexEdgeItem } from "../lib/graph";
import type { Verse } from "../types/data";

export function GroupHeader({
  title,
  count,
  muted,
}: {
  title: string;
  count: number;
  muted?: boolean;
}) {
  return (
    <div
      className={`flex items-baseline justify-between border-b border-dashed border-ink/10 pb-1 ${
        muted ? "opacity-60" : ""
      }`}
    >
      <h4 className="text-[11px] tracking-[0.2em] text-ink-soft">{title}</h4>
      <span className="text-[10px] text-ink-faint">{count}</span>
    </div>
  );
}

export const DEFAULT_GROUP_VISIBLE = 15;

/** 还原快照时避免出现"全部已展示却仍显示收起"的异常值。 */
function clampVisible(value: number, count: number): number {
  return Math.min(
    Math.max(value, DEFAULT_GROUP_VISIBLE),
    Math.max(DEFAULT_GROUP_VISIBLE, count),
  );
}

export function ExpandableGroup({
  title,
  items,
  render,
  id,
  initialVisible = DEFAULT_GROUP_VISIBLE,
  onVisibleChange,
}: {
  title: string;
  items: IndexEdgeItem[];
  render: (item: IndexEdgeItem) => ReactNode;
  id?: string;
  initialVisible?: number;
  onVisibleChange?: (visible: number) => void;
}) {
  const [visible, setVisible] = useState(() =>
    clampVisible(initialVisible, items.length),
  );
  const signature = items.map((item) => item.key).join("|");
  const signatureRef = useRef(signature);
  const changeRef = useRef(onVisibleChange);
  useEffect(() => {
    changeRef.current = onVisibleChange;
  });
  useEffect(() => {
    // 只在分组内容真正变化时收起，避免覆盖快照还原的初始值。
    if (signatureRef.current === signature) return;
    signatureRef.current = signature;
    setVisible(DEFAULT_GROUP_VISIBLE);
  }, [signature]);
  useEffect(() => {
    changeRef.current?.(visible);
  }, [visible]);
  const expanded = visible > DEFAULT_GROUP_VISIBLE;
  const shown = items.slice(0, visible);
  return (
    <section
      id={id}
      aria-label={title}
      className="scroll-mt-[calc(var(--history-h,3.5rem)+var(--mobile-tabs-h,3.25rem)+4rem)] lg:scroll-mt-20"
    >
      <GroupHeader title={title} count={items.length} />
      <div className="mt-2 flex flex-wrap gap-2">
        {shown.map((item) => render(item))}
      </div>
      {items.length > DEFAULT_GROUP_VISIBLE ? (
        <div className="mt-2 flex gap-3 text-[11px]">
          {visible < items.length ? (
            <button
              type="button"
              onClick={() => setVisible(Math.min(items.length, visible + 50))}
              className="text-vermilion hover:underline"
            >
              展开全部
            </button>
          ) : null}
          {expanded ? (
            <button
              type="button"
              onClick={() => setVisible(DEFAULT_GROUP_VISIBLE)}
              className="text-ink-faint hover:text-ink"
            >
              收起
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function SourceVerseList({
  verses,
  readingCode,
  onRead,
  initialExpanded,
  autoExpandReading = true,
  onExpandedChange,
}: {
  verses: Verse[];
  readingCode: string | null;
  onRead: (code: string) => void;
  initialExpanded?: number[];
  autoExpandReading?: boolean;
  onExpandedChange?: (chapters: number[]) => void;
}) {
  /* 当verses发生改变时，对其按章进行分组并排序（包括章本身和其中章句的顺序） */
  const groups = useMemo(() => {
    const map = new Map<
      number,
      { chapter_num: number; chapter_title: string; verses: Verse[] }
    >();
    for (const verse of verses) {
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
  }, [verses]);

  //const signature = verses.map((verse) => verse.code).join("|");
  const [expanded, setExpanded] = useState<Set<number>>(
    () => new Set(initialExpanded ?? []),
  );
  const expandedChangeRef = useRef(onExpandedChange);
  useEffect(() => {
    expandedChangeRef.current = onExpandedChange;
  });
  useEffect(() => {
    expandedChangeRef.current?.([...expanded]);
  }, [expanded]);

  /*
  节数不超过 3 的篇章默认展开；超过 3 的篇章默认只展开第一篇。
  useEffect(() => {
    const initial =
      groups.length <= 3
        ? groups.map((group) => group.chapter_num)
        : groups.slice(0, 1).map((group) => group.chapter_num);
    setExpanded(new Set(initial));
  }, [signature, groups]); */

  useEffect(() => {
    if (!autoExpandReading || !readingCode) return;
    const group = groups.find((item) =>
      item.verses.some((verse) => verse.code === readingCode),
    );
    if (!group) return;
    setExpanded((previous) => {
      if (previous.has(group.chapter_num)) return previous;
      const next = new Set(previous);
      next.add(group.chapter_num);
      return next;
    });
  }, [autoExpandReading, readingCode, groups]);

  const toggle = (chapterNum: number) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(chapterNum)) next.delete(chapterNum);
      else next.add(chapterNum);
      return next;
    });
  };

  const allExpanded =
    groups.length > 0 && groups.every((group) => expanded.has(group.chapter_num));

  return (
    <div className="mt-2">
      {groups.length > 1 ? (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() =>
              setExpanded(
                allExpanded
                  ? new Set()
                  : new Set(groups.map((group) => group.chapter_num)),
              )
            }
            className="text-[10px] text-ink-faint transition-colors hover:text-vermilion"
          >
            {allExpanded ? "收起全部篇" : "展开全部篇"}
          </button>
        </div>
      ) : null}
      <div className="space-y-1.5">
        {groups.map((group) => {
          const open = expanded.has(group.chapter_num);
          return (
            <section
              key={group.chapter_num}
              className="rounded-md border border-ink/10 bg-white/50"
            >
              <button
                type="button"
                onClick={() => toggle(group.chapter_num)}
                aria-expanded={open}
                className="flex min-h-[34px] w-full items-center gap-2 px-2.5 text-left text-[11px] text-ink-soft transition-colors hover:text-vermilion max-sm:min-h-[44px]"
              >
                <ChevronDown
                  size={12}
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
                <div className="flex flex-wrap gap-2 px-2.5 pb-2.5">
                  {group.verses.map((verse) => (
                    <VerseCapsule
                      key={verse.code}
                      label={`[${verse.chapter_title}·${verse.code}]`}
                      active={readingCode === verse.code}
                      onClick={() => onRead(verse.code)}
                    />
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

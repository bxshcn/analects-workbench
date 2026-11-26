import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  arc as d3Arc,
  ribbon as d3Ribbon,
  select,
  zoom as d3Zoom,
  zoomIdentity,
  type ZoomBehavior,
} from "d3";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { createPortal } from "react-dom";
import { Checkbox } from "./Checkbox";
import { ChartTooltip } from "./ChartTooltip";
import {
  prefersReducedMotion,
  useElementSize,
  useTweenedAngles,
} from "../hooks/useElementSize";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useViewportSize } from "../hooks/useViewportSize";
import { computePersonChord, type PersonArc, type ChordRibbon } from "../lib/chord";
import { edgeKey } from "../lib/graph";
import { scrollDetailTo } from "../lib/scroll";
import {
  NODE_TYPE_LABEL,
  RELATION_ZH,
  TAB1_LOG_ARC,
  TAB1_RELATIONS,
  personColor,
} from "../lib/constants";
import { useAnalectsStore, type FocusState } from "../store/analectsStore";
import type { CoreEdge, CoreNode } from "../types/data";

interface TipState {
  x: number;
  y: number;
  kind: "node" | "edge";
  key: string;
}

const GLOSS_PREVIEW_LENGTH = 72;

function previewText(text: string, max = GLOSS_PREVIEW_LENGTH): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const characters = Array.from(clean);
  if (characters.length <= max) return clean;
  return `${characters.slice(0, max).join("")}…`;
}

function edgeOpacityMap(
  focus: FocusState | null,
  persons: PersonArc[],
  ribbons: ChordRibbon[],
): {
  nodeOpacity: Map<string, number>;
  edgeOpacity: Map<string, number>;
  highlight: string | null;
} {
  const nodeOpacity = new Map<string, number>();
  const edgeOpacity = new Map<string, number>();
  const incident = new Map<string, Set<string>>();
  const neighbors = new Map<string, Set<string>>();

  for (const person of persons) {
    nodeOpacity.set(person.node.id, 1);
    incident.set(person.node.id, new Set());
    neighbors.set(person.node.id, new Set());
  }
  for (const ribbon of ribbons) {
    const key = edgeKey(ribbon.edge);
    edgeOpacity.set(key, 0.18);
    incident.get(ribbon.source.node.id)?.add(key);
    incident.get(ribbon.target.node.id)?.add(key);
    neighbors.get(ribbon.source.node.id)?.add(ribbon.target.node.id);
    neighbors.get(ribbon.target.node.id)?.add(ribbon.source.node.id);
  }

  if (!focus) return { nodeOpacity, edgeOpacity, highlight: null };

  if (focus.kind === "node") {
    const keep = new Set<string>([
      focus.nodeId,
      ...(neighbors.get(focus.nodeId) ?? []),
    ]);
    for (const person of persons) {
      nodeOpacity.set(person.node.id, keep.has(person.node.id) ? 1 : 0.03);
    }
    for (const ribbon of ribbons) {
      const key = edgeKey(ribbon.edge);
      edgeOpacity.set(key, incident.get(focus.nodeId)?.has(key) ? 0.85 : 0.03);
    }
    return { nodeOpacity, edgeOpacity, highlight: null };
  }

  const endpoints = new Set<string>([focus.sourceId, focus.targetId]);
  const secondaryEdges = new Set<string>();
  for (const nodeId of endpoints) {
    for (const key of incident.get(nodeId) ?? []) {
      if (key !== focus.edgeKey) secondaryEdges.add(key);
    }
  }
  const secondaryNodes = new Set<string>(endpoints);
  for (const ribbon of ribbons) {
    if (secondaryEdges.has(edgeKey(ribbon.edge))) {
      secondaryNodes.add(ribbon.source.node.id);
      secondaryNodes.add(ribbon.target.node.id);
    }
  }
  for (const person of persons) {
    nodeOpacity.set(person.node.id, secondaryNodes.has(person.node.id) ? 0.3 : 0.03);
  }
  for (const nodeId of endpoints) nodeOpacity.set(nodeId, 1);
  for (const ribbon of ribbons) {
    const key = edgeKey(ribbon.edge);
    if (key === focus.edgeKey) edgeOpacity.set(key, 1);
    else if (secondaryEdges.has(key)) edgeOpacity.set(key, 0.3);
    else edgeOpacity.set(key, 0.03);
  }
  return { nodeOpacity, edgeOpacity, highlight: focus.edgeKey };
}


export function PersonChordTab() {
  const core = useAnalectsStore((state) => state.data.core.data);
  const details = useAnalectsStore((state) => state.data.details.data);
  const relations = useAnalectsStore((state) => state.tab1Relations);
  const locked = useAnalectsStore((state) => state.focus);
  const hovered = useAnalectsStore((state) => state.hover);
  const setHover = useAnalectsStore((state) => state.setHover);
  const setLocked = useAnalectsStore((state) => state.setLocked);
  const anchorNode = useAnalectsStore((state) => state.anchorNode);
  const anchorEdge = useAnalectsStore((state) => state.anchorEdge);
  const setBottomPane = useAnalectsStore((state) => state.setBottomPane);
  const clearFocus = useAnalectsStore((state) => state.clearFocus);

  const [containerRef, size] = useElementSize<HTMLDivElement>();
  const [tip, setTip] = useState<TipState | null>(null);
  const [tipFrozen, setTipFrozen] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const switchTimer = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehavior = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const viewport = useViewportSize();
  const [viewTransform, setViewTransform] = useState(zoomIdentity);

  const geometry = useMemo(
    () =>
      computePersonChord({
        nodes: core?.nodes ?? [],
        edges: core?.edges ?? [],
        relations,
        logArc: TAB1_LOG_ARC,
      }),
    [core, relations],
  );

  const personById = useMemo(
    () => new Map(geometry.persons.map((person) => [person.node.id, person])),
    [geometry],
  );
  const ribbonByKey = useMemo(
    () => new Map(geometry.ribbons.map((ribbon) => [edgeKey(ribbon.edge), ribbon])),
    [geometry],
  );

  const targets = useMemo(
    () => [
      ...geometry.persons.map((person) => ({
        key: `p:${person.node.id}`,
        values: [person.startAngle, person.endAngle],
      })),
      ...geometry.persons.flatMap((person) =>
        [...person.outgoing, ...person.incoming].map((slice) => ({
          key: `s:${person.node.id}:${slice.end}:${edgeKey(slice.edge)}`,
          values: [slice.startAngle, slice.endAngle],
        })),
      ),
      ...geometry.ribbons.map((ribbon) => ({
        key: `r:${edgeKey(ribbon.edge)}`,
        values: [
          ribbon.sourceStartAngle,
          ribbon.sourceEndAngle,
          ribbon.targetStartAngle,
          ribbon.targetEndAngle,
        ],
      })),
    ],
    [geometry],
  );
  const tweened = useTweenedAngles(targets, true);
  const angleByKey = useMemo(
    () => new Map(tweened.map((item) => [item.key, item.values])),
    [tweened],
  );

  const effectiveFocus = useMemo(() => {
    const candidate = locked ?? hovered;
    if (!candidate) return null;
    if (candidate.kind === "node") {
      return personById.has(candidate.nodeId) ? candidate : null;
    }
    return ribbonByKey.has(candidate.edgeKey) ? candidate : null;
  }, [hovered, locked, personById, ribbonByKey]);

  const { nodeOpacity, edgeOpacity, highlight } = useMemo(
    () => edgeOpacityMap(effectiveFocus, geometry.persons, geometry.ribbons),
    [effectiveFocus, geometry],
  );

  const width = size.width || 800;
  const height = size.height || 600;
  const minSide = Math.min(width, height);
  const filterScale = Math.min(
    1,
    Math.max(
      0.6,
      Math.min(viewport.width / 1440, viewport.height / 900),
    ),
  );
  const filterWidth = Math.max(132, Math.round(218 * filterScale));
  const margin = Math.min(96, Math.max(52, minSide * 0.16));
  const radius = Math.max(36, minSide / 2 - margin);
  const cx = width / 2;
  const cy = height / 2;

  const outerArc = useMemo(
    () =>
      d3Arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(Math.max(1, radius - 14))
        .outerRadius(radius),
    [radius],
  );
  const innerArc = useMemo(
    () =>
      d3Arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(Math.max(1, radius - 20))
        .outerRadius(Math.max(2, radius - 6)),
    [radius],
  );
  const hitArc = useMemo(
    () =>
      d3Arc<{ startAngle: number; endAngle: number }>()
        .innerRadius(radius)
        .outerRadius(radius + 15),
    [radius],
  );
  const ribbonPath = useMemo(() => d3Ribbon(), []);

  const clearHideTimer = () => {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const clearSwitchTimer = () => {
    if (switchTimer.current !== null) {
      window.clearTimeout(switchTimer.current);
      switchTimer.current = null;
    }
  };

  const scheduleTipHide = () => {
    clearHideTimer();
    clearSwitchTimer();
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = null;
      setTip(null);
      setHover(null);
    }, 160);
  };

  const commitTip = (
    x: number,
    y: number,
    kind: "node" | "edge",
    key: string,
  ) => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    setTip({ x, y, kind, key });
  };

  const setTipFromEvent = (
    event: ReactMouseEvent,
    kind: "node" | "edge",
    key: string,
  ) => {
    if (tipFrozen) return;
    if (tip && tip.key !== key) return;
    setTip({ x: event.clientX, y: event.clientY, kind, key });
  };

  const switchTipFromEvent = (
    event: ReactMouseEvent,
    kind: "node" | "edge",
    key: string,
    hover: FocusState,
  ) => {
    if (locked) return;
    clearHideTimer();
    setTipFrozen(false);
    if (!tip || tip.key === key) {
      setHover(hover);
      commitTip(event.clientX, event.clientY, kind, key);
      return;
    }
    const x = event.clientX;
    const y = event.clientY;
    clearSwitchTimer();
    switchTimer.current = window.setTimeout(() => {
      switchTimer.current = null;
      setHover(hover);
      commitTip(x, y, kind, key);
    }, 80);
  };

  const handleTipEnter = () => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(true);
  };

  const handleTipLeave = () => {
    setTipFrozen(false);
    scheduleTipHide();
  };

  const handleNodeEnter = (event: ReactMouseEvent, node: CoreNode) => {
    if (locked) return;
    switchTipFromEvent(
      event,
      "node",
      node.id,
      { kind: "node", nodeId: node.id, key: `node:${node.id}` },
    );
  };

  const handleNodeMove = (event: ReactMouseEvent, node: CoreNode) => {
    if (locked) return;
    setTipFromEvent(event, "node", node.id);
  };

  const handleEdgeEnter = (event: ReactMouseEvent, edge: CoreEdge) => {
    if (locked) return;
    const key = edgeKey(edge);
    switchTipFromEvent(
      event,
      "edge",
      key,
      {
        kind: "edge",
        edgeKey: key,
        sourceId: edge.source_id,
        targetId: edge.target_id,
        relation: edge.relation,
        key: `edge:${key}`,
      },
    );
  };

  const handleEdgeMove = (event: ReactMouseEvent, edge: CoreEdge) => {
    if (locked) return;
    setTipFromEvent(event, "edge", edgeKey(edge));
  };

  const handleClickNode = (node: CoreNode) => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    anchorNode(node.id, {
      origin: "canvas",
      toast: false,
    });
    setLocked({
      kind: "node",
      nodeId: node.id,
      key: `node:${node.id}`,
    });
    setBottomPane("profile");
    setTip(null);
    scrollToIndex();
    window.requestAnimationFrame(() => scrollDetailTo("node-profile"));
  };

  const handleClickEdge = (edge: CoreEdge) => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    anchorEdge(edge, { origin: "canvas" });
    setBottomPane("verses");
    setTip(null);
    scrollToIndex();
    window.requestAnimationFrame(() => scrollDetailTo("verse-research"));
  };

  const clearBlank = () => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    clearFocus();
    setTip(null);
  };

  const scrollToIndex = () => {
    document.getElementById("index-panel")?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  };

  const openNodeDetail = (nodeId: string) => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    anchorNode(nodeId, { origin: "canvas", toast: false });
    setBottomPane("profile");
    setTip(null);
    scrollToIndex();
    window.requestAnimationFrame(() => scrollDetailTo("node-profile"));
  };

  const openEdgeVerses = (edge: CoreEdge) => {
    clearHideTimer();
    clearSwitchTimer();
    setTipFrozen(false);
    anchorEdge(edge, { origin: "canvas" });
    setBottomPane("verses");
    setTip(null);
    scrollToIndex();
    window.requestAnimationFrame(() => scrollDetailTo("verse-research"));
  };

  const tipNode = tip?.kind === "node" ? personById.get(tip.key) : undefined;
  const tipEdge = tip?.kind === "edge" ? ribbonByKey.get(tip.key) : undefined;
  const tipGloss = tipNode ? (details?.[tipNode.node.id]?.gloss ?? "") : "";

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const behavior = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.6, 3])
      .extent([
        [0, 0],
        [width, height],
      ])
      .clickDistance(6)
      .on("zoom", (event) => {
        setViewTransform(event.transform);
      });
    const selection = select(svg);
    selection.call(behavior);
    zoomBehavior.current = behavior;
    return () => {
      selection.on(".zoom", null);
      zoomBehavior.current = null;
    };
  }, [width, height]);

  useEffect(() => {
    const svg = svgRef.current;
    const behavior = zoomBehavior.current;
    if (!svg || !behavior) return;
    select(svg).call(behavior.transform, zoomIdentity);
    setViewTransform(zoomIdentity);
  }, [relations]);

  useEffect(() => {
    return () => {
      clearHideTimer();
      clearSwitchTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (locked) {
      clearHideTimer();
      clearSwitchTimer();
      setTipFrozen(false);
      setTip(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  useEffect(() => {
    if (!locked) return;
    const valid =
      locked.kind === "node"
        ? personById.has(locked.nodeId)
        : ribbonByKey.has(locked.edgeKey);
    if (!valid) {
      setLocked(null);
      setHover(null);
    }
  }, [locked, personById, ribbonByKey, setLocked, setHover]);


  return (
    <div
      ref={containerRef}
      id="tabpanel-person"
      role="tabpanel"
      aria-labelledby="tab-person"
      className="paper-texture relative h-full w-full"
      onClick={clearBlank}
    >
      {relations.length === 0 ? (
        <div className="grid h-full place-items-center px-6">
          <div className="max-w-sm rounded-lg border border-dashed border-ink/20 bg-paper/70 px-8 py-10 text-center">
            <p className="text-base tracking-[0.12em] text-ink-soft">
              请选择一类关系
            </p>
            <p className="mt-2 text-xs leading-relaxed text-ink-faint">
              在左下角筛选卡中选择赞美、批评或品评，弦图将即刻重建。
            </p>
          </div>
        </div>
      ) : geometry.persons.length === 0 ? (
        <div className="grid h-full place-items-center px-6 text-sm text-ink-faint">
          当前筛选暂无人物关联记录
        </div>
      ) : (
        <svg
          ref={svgRef}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="chart-surface block h-full w-full"
          style={{ touchAction: "none" }}
          role="group"
          aria-label={`人物关系有向弦图，${geometry.persons.length} 位人物，${geometry.edgeCount} 条关系`}
          onClick={(event) => {
            event.stopPropagation();
            clearBlank();
          }}
        >
          <g
            transform={`translate(${viewTransform.x},${viewTransform.y}) scale(${viewTransform.k})`}
          >
          <g transform={`translate(${cx},${cy})`}>
            {geometry.ribbons.map((ribbon) => {
              const key = edgeKey(ribbon.edge);
              const angles = angleByKey.get(`r:${key}`) ?? [
                ribbon.sourceStartAngle,
                ribbon.sourceEndAngle,
                ribbon.targetStartAngle,
                ribbon.targetEndAngle,
              ];
              const path =
                ribbonPath({
                  source: {
                    startAngle: angles[0],
                    endAngle: angles[1],
                    radius,
                    index: 0,
                  },
                  target: {
                    startAngle: angles[2],
                    endAngle: angles[3],
                    radius: Math.max(2, radius - 6),
                    index: 0,
                  },
                } as unknown as Parameters<typeof ribbonPath>[0]) ?? "";
              const opacity = edgeOpacity.get(key) ?? 0.18;
              const isHighlight = highlight === key;
              const sourceColor = personColor(ribbon.source.node.id);
              const label = `${ribbon.source.node.canonical_name} ${RELATION_ZH[ribbon.relation]} ${ribbon.target.node.canonical_name}`;
              return (
                <g key={key}>
                  <path
                    d={path}
                    fill={sourceColor}
                    fillOpacity={isHighlight ? 0.8 : opacity}
                    stroke={isHighlight ? sourceColor : "none"}
                    strokeWidth={isHighlight ? 1.6 : 0}
                    style={{
                      transition: "fill-opacity 180ms ease, stroke-width 180ms ease",
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={label}
                    onMouseEnter={(event) => handleEdgeEnter(event, ribbon.edge)}
                    onMouseMove={(event) => handleEdgeMove(event, ribbon.edge)}
                    onMouseLeave={scheduleTipHide}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleClickEdge(ribbon.edge);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        handleClickEdge(ribbon.edge);
                      }
                    }}
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: "stroke" }}
                    onMouseEnter={(event) => handleEdgeEnter(event, ribbon.edge)}
                    onMouseMove={(event) => handleEdgeMove(event, ribbon.edge)}
                    onMouseLeave={scheduleTipHide}
                    onClick={(event) => {
                      event.stopPropagation();
                      handleClickEdge(ribbon.edge);
                    }}
                  />
                </g>
              );
            })}


            {geometry.persons.map((person, index) => {
              const angles = angleByKey.get(`p:${person.node.id}`) ?? [
                person.startAngle,
                person.endAngle,
              ];
              const startAngle = angles[0];
              const endAngle = angles[1];
              const opacity = nodeOpacity.get(person.node.id) ?? 1;
              const personFill = personColor(person.node.id);
              const mid = (startAngle + endAngle) / 2;
              // D3 弧角从 12 点方向起算，x 用 sin、y 用 -cos；
              // 文字沿切线方向书写，与径向严格垂直。
              const flip = mid > Math.PI / 2 && mid < (Math.PI * 3) / 2;
              const rotation = (mid * 180) / Math.PI + (flip ? 180 : 0);
              const labelRadius = radius + (index % 2 === 0 ? 14 : 28);
              const lx = Math.sin(mid) * labelRadius;
              const ly = -Math.cos(mid) * labelRadius;
              const sliceAngles = (slice: PersonArc["outgoing"][number]) =>
                angleByKey.get(
                  `s:${person.node.id}:${slice.end}:${edgeKey(slice.edge)}`,
                ) ?? [slice.startAngle, slice.endAngle];

              return (
                <g
                  key={person.node.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`${person.node.canonical_name}，${NODE_TYPE_LABEL[person.node.type]}`}
                  onMouseEnter={(event) => handleNodeEnter(event, person.node)}
                  onMouseMove={(event) => handleNodeMove(event, person.node)}
                  onMouseLeave={scheduleTipHide}
                  onClick={(event) => {
                    event.stopPropagation();
                    handleClickNode(person.node);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      handleClickNode(person.node);
                    }
                  }}
                  style={{ opacity, transition: "opacity 180ms ease" }}
                >
                  {person.outgoing.map((slice) => {
                    const [sliceStart, sliceEnd] = sliceAngles(slice);
                    return (
                      <path
                        key={`out-${edgeKey(slice.edge)}`}
                        className="node-arc"
                        d={outerArc({ startAngle: sliceStart, endAngle: sliceEnd }) ?? ""}
                        fill={personFill}
                        stroke="#FAF8F5"
                        strokeWidth={0.6}
                      />
                    );
                  })}
                  {person.incoming.map((slice) => {
                    const [sliceStart, sliceEnd] = sliceAngles(slice);
                    return (
                      <path
                        key={`in-${edgeKey(slice.edge)}`}
                        className="node-arc"
                        d={innerArc({ startAngle: sliceStart, endAngle: sliceEnd }) ?? ""}
                        fill={personFill}
                        stroke="#FAF8F5"
                        strokeWidth={0.6}
                      />
                    );
                  })}
                  <path
                    d={hitArc({ startAngle, endAngle }) ?? ""}
                    fill="transparent"
                    aria-hidden
                  />
                  <line
                    x1={Math.sin(mid) * (radius + 2)}
                    y1={-Math.cos(mid) * (radius + 2)}
                    x2={Math.sin(mid) * (labelRadius - 3)}
                    y2={-Math.cos(mid) * (labelRadius - 3)}
                    stroke={personFill}
                    strokeOpacity={0.5}
                    strokeWidth={0.8}
                    aria-hidden
                  />
                  <text
                    transform={`translate(${lx},${ly}) rotate(${rotation})`}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={person.node.canonical_name.length > 3 ? 8.5 : 9.5}
                    fill="#2B2B2B"
                    className="svg-label"
                    style={{ userSelect: "none" }}
                  >
                    {person.node.canonical_name}
                  </text>
                </g>
              );
            })}
          </g>
          </g>
        </svg>
      )}


      <div className="pointer-events-none absolute left-5 top-4 select-none">
        <p className="text-[11px] tracking-[0.22em] text-ink-faint">
          人物关系有向弦图
        </p>
        <p className="mt-1 text-[10px] text-ink-faint">
          {geometry.persons.length} 位人物 · {geometry.edgeCount} 条关系 · 外圈为主动端
        </p>
      </div>

      <RelationFilter scale={filterScale} width={filterWidth} />

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          scrollToIndex();
        }}
        aria-label="查看底部索引"
        title="查看底部索引"
        className="absolute bottom-3 right-3 z-20 flex min-h-[40px] items-center gap-1 rounded-full border border-ink/15 bg-paper/80 px-3 text-[11px] text-ink-soft shadow-paper backdrop-blur-sm transition-colors hover:border-vermilion/40 hover:text-vermilion max-sm:min-h-[44px]"
      >
        索引
        <ChevronDown size={13} strokeWidth={1.5} aria-hidden />
      </button>

      {tip && tipNode ? (
        <ChartTooltip
          key={`node-${tip.key}`}
          x={tip.x}
          y={tip.y}
          onEnter={handleTipEnter}
          onLeave={handleTipLeave}
        >
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="text-[13.5px] font-semibold leading-snug text-ink">
              {tipNode.node.canonical_name}
            </span>
            {tipNode.node.alias?.length ? (
              <span className="break-words text-[10.5px] font-normal text-ink-faint">
                （{tipNode.node.alias.join("、")}）
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[11.5px] leading-[1.7] text-ink-soft">
            {tipGloss ? previewText(tipGloss) : "暂无释义"}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                openNodeDetail(tipNode.node.id);
              }}
              className="ml-1 inline-flex min-h-[24px] items-center align-baseline text-[11px] font-medium text-vermilion hover:underline"
            >
              详情
            </button>
          </p>
        </ChartTooltip>
      ) : null}

      {tip && tipEdge ? (
        <ChartTooltip
          key={`edge-${tip.key}`}
          x={tip.x}
          y={tip.y}
          onEnter={handleTipEnter}
          onLeave={handleTipLeave}
        >
          <p className="break-words text-[13.5px] font-semibold leading-snug text-ink">
            <span>{tipEdge.source.node.canonical_name}</span>
            <span className="text-ink-faint/60"> · </span>
            <span className="text-vermilion">{RELATION_ZH[tipEdge.relation]}</span>
            <span className="text-ink-faint/60"> · </span>
            <span>{tipEdge.target.node.canonical_name}</span>
          </p>
          <div className="mt-1 flex items-center gap-1 text-[11px]">
            <span className="tabular-nums font-medium text-ink">
              {tipEdge.edge.share_refs.length}
            </span>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                openEdgeVerses(tipEdge.edge);
              }}
              className="inline-flex min-h-[28px] items-center text-ink-soft underline decoration-ink/20 underline-offset-2 transition-colors hover:text-vermilion"
            >
              关联章句
            </button>
          </div>
        </ChartTooltip>
      ) : null}
    </div>
  );
}

function RelationFilter({ scale, width }: { scale: number; width: number }) {
  const relations = useAnalectsStore((state) => state.tab1Relations);
  const selectRelation = useAnalectsStore((state) => state.selectTab1Relation);
  const isSmallScreen = useMediaQuery("(max-width: 767px)");
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isSmallScreen) setOpen(false);
  }, [isSmallScreen]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => {
      const panel = document.getElementById("mobile-relation-filter");
      const input =
        panel?.querySelector<HTMLInputElement>(
          'input[type="radio"]:checked',
        ) ?? panel?.querySelector<HTMLInputElement>('input[type="radio"]');
      input?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(frame);
    };
  }, [open]);

  const options = (
    <div className="space-y-0.5" role="radiogroup" aria-label="关系筛选">
      {TAB1_RELATIONS.map((relation) => (
        <Checkbox
          key={relation}
          checked={relations.includes(relation)}
          onChange={() => {
            selectRelation(relation);
            if (isSmallScreen) setOpen(false);
          }}
          label={RELATION_ZH[relation]}
          variant="radio"
          name="tab1-relation"
        />
      ))}
    </div>
  );

  if (!isSmallScreen) {
    return (
      <div
        className="filter-card absolute bottom-3 left-3 z-20 rounded-lg text-ink"
        style={{
          width,
          padding: Math.max(8, Math.round(12 * scale)),
        }}
        onClick={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="mb-2 text-[10px] tracking-[0.22em] text-ink-faint">
          关系筛选
        </p>
        {options}
      </div>
    );
  }

  const active = relations[0] ? RELATION_ZH[relations[0]] : "筛选";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-relation-filter"
        aria-label={`关系筛选：${active}`}
        title={`关系筛选：${active}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        onMouseDown={(event) => event.stopPropagation()}
        className="filter-card absolute bottom-3 left-3 z-20 grid h-11 w-11 place-items-center rounded-lg bg-paper/90 text-ink shadow-paper"
      >
        <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden />
        <span className="mt-0.5 text-[8px] leading-none text-ink-soft">
          {active.slice(0, 1)}
        </span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-40">
              <button
                type="button"
                aria-label="关闭关系筛选"
                className="absolute inset-0 bg-transparent"
                onClick={() => setOpen(false)}
              />
              <div
                id="mobile-relation-filter"
                role="dialog"
                aria-label="关系筛选"
                className="filter-card absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 rounded-xl p-4 text-ink shadow-float"
                onClick={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] tracking-[0.22em] text-ink-faint">
                    关系筛选
                  </p>
                  <button
                    type="button"
                    aria-label="关闭关系筛选"
                    onClick={() => {
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    className="grid h-8 w-8 place-items-center rounded-full text-ink-faint transition-colors hover:bg-ink/5 hover:text-ink"
                  >
                    <X size={15} strokeWidth={1.5} aria-hidden />
                  </button>
                </div>
                {options}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}


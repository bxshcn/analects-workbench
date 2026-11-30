const DEFAULT_PREVIEW_LENGTH = 72;

/**
 * 将长释义压缩为单行摘要，保留原有空白归一化规则。
 * 图表 tooltip 与索引 tooltip 共用，避免两处截断行为不一致。
 */
export function previewText(
  text: string,
  max = DEFAULT_PREVIEW_LENGTH,
): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const characters = Array.from(clean);
  if (characters.length <= max) return clean;
  return `${characters.slice(0, max).join("")}…`;
}

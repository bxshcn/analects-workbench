import { describe, expect, it } from "vitest";
import { previewText } from "./text";

describe("previewText", () => {
  it("长文本截断并追加省略号", () => {
    const text = "一".repeat(80);
    expect(previewText(text, 72)).toBe(`${"一".repeat(72)}…`);
  });

  it("短文本保持原样", () => {
    expect(previewText("仁者爱人", 72)).toBe("仁者爱人");
  });

  it("折叠连续空白", () => {
    expect(previewText(" 甲\n\n  乙 ", 72)).toBe("甲 乙");
  });
});

import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function readIndexHtml(): string {
  return readFileSync(resolve(process.cwd(), "index.html"), "utf8");
}

describe("社交预览元信息", () => {
  it("使用 %SITE_URL% 占位并由构建配置替换", () => {
    const html = readIndexHtml();
    const ogImage = html.match(
      /property="og:image"[\s\S]*?content="([^"]+)"/,
    )?.[1];
    const twitterImage = html.match(
      /name="twitter:image"[\s\S]*?content="([^"]+)"/,
    )?.[1];

    expect(ogImage).toBe("%SITE_URL%/og-preview-v2.jpg");
    expect(twitterImage).toBe(ogImage);
    expect(html).not.toContain('content="/og-preview.jpg"');
    expect(
      existsSync(resolve(process.cwd(), "public", "og-preview-v2.jpg")),
    ).toBe(true);

    const viteConfig = readFileSync(
      resolve(process.cwd(), "vite.config.ts"),
      "utf8",
    );
    expect(viteConfig).toContain("transformIndexHtml");
    expect(viteConfig).toContain("VITE_SITE_URL");

    const envExample = readFileSync(
      resolve(process.cwd(), ".env.example"),
      "utf8",
    );
    expect(envExample).toContain("VITE_SITE_URL");
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import App from "./App";

function readJson(file: string): unknown {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "public", "data", file), "utf8"),
  );
}

const payloads: Record<string, unknown> = {
  "core-graph.json": readJson("core-graph.json"),
  "node-details.json": readJson("node-details.json"),
  "co-edges.json": readJson("co-edges.json"),
  "verses.json": readJson("verses.json"),
};

function jsonResponse(data: unknown): Response {
  return { ok: true, status: 200, json: async () => data } as Response;
}

describe("App real data", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = String(input);
        const key = Object.keys(payloads).find((name) => url.includes(name));
        return key
          ? jsonResponse(payloads[key])
          : ({ ok: false, status: 404, json: async () => ({}) } as Response);
      }),
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("真实规模数据可渲染人物关系弦图", async () => {
    render(<App />);
    expect(await screen.findByText("人物关系网络")).toBeTruthy();
    const personSvg = document.querySelector('svg[aria-label*="人物关系网络"]');
    expect(personSvg).toBeTruthy();
    expect(personSvg?.querySelectorAll("path").length).toBeGreaterThan(100);
    expect(personSvg?.querySelectorAll("text").length).toBeGreaterThan(20);
  });

  it("桌面端同时展示节点档案与关系索引", async () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    });
    render(<App />);
    const person = await screen.findByRole("button", {
      name: /孔子，人物/,
    });
    fireEvent.click(person);

    expect(await screen.findByText("概要释义")).toBeTruthy();
    expect(await screen.findByLabelText("关系快捷跳转")).toBeTruthy();
  });

  it("固定论语入口可打开按篇分组的全文索引", async () => {
    render(<App />);
    const pinned = await screen.findByRole("button", {
      name: "论语，典籍，固定入口",
    });
    fireEvent.click(pinned);
    expect(
      await screen.findByRole("heading", { name: /《论语》全文索引/ }),
    ).toBeTruthy();
    expect(await screen.findByText(/20 篇 · 512 章/)).toBeTruthy();
    const chapterNav = screen.getByLabelText("篇目快捷跳转");
    fireEvent.click(within(chapterNav).getByRole("button", { name: "为政" }));
    expect(await screen.findByText(/\[为政·2\.1\]/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "档案" }));
    expect(await screen.findByText("全文典籍")).toBeTruthy();
  });
});

import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const siteUrl = (
    process.env.VITE_SITE_URL ||
    env.VITE_SITE_URL ||
    "https://analects.bxshcn.workers.dev"
  ).replace(/\/$/, "");

  return {
    plugins: [
      react(),
      {
        name: "html-site-url",
        transformIndexHtml(html) {
          return html.replaceAll("%SITE_URL%", siteUrl);
        },
      },
    ],
    server: {
      port: 5173,
    },
    build: {
      target: "es2022",
      chunkSizeWarningLimit: 900,
    },
  };
});

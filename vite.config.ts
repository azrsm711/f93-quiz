import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";

const PROJECT_ROOT = import.meta.dirname;

/**
 * Adds the Umami analytics tag only when both analytics variables are set.
 * Before, index.html shipped `%VITE_ANALYTICS_ENDPOINT%` placeholders that made a broken request on every load.
 */
export function analyticsTag(endpoint?: string, websiteId?: string): Plugin {
  return {
    name: "f93-analytics-tag",
    transformIndexHtml() {
      if (!endpoint || !websiteId) return [];
      const src = `${endpoint.replace(/\/+$/, "")}/umami`;
      return [{ tag: "script", attrs: { defer: true, src, "data-website-id": websiteId }, injectTo: "body" }];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, PROJECT_ROOT, "VITE_");
  return {
    plugins: [react(), tailwindcss(), analyticsTag(env.VITE_ANALYTICS_ENDPOINT, env.VITE_ANALYTICS_WEBSITE_ID)],
    resolve: {
      alias: {
        "@": path.resolve(PROJECT_ROOT, "client", "src"),
        "@shared": path.resolve(PROJECT_ROOT, "shared"),
        "@assets": path.resolve(PROJECT_ROOT, "attached_assets"),
      },
    },
    envDir: PROJECT_ROOT,
    root: path.resolve(PROJECT_ROOT, "client"),
    publicDir: path.resolve(PROJECT_ROOT, "client", "public"),
    build: {
      outDir: path.resolve(PROJECT_ROOT, "dist/public"),
      emptyOutDir: true,
      rollupOptions: {
        output: {
          // Split the big libraries so the quiz itself downloads and parses first on phones.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("/three/")) return "three";
            if (id.includes("@supabase")) return "supabase";
            if (id.includes("framer-motion") || id.includes("motion-dom") || id.includes("motion-utils")) return "motion";
            if (id.includes("embla-carousel")) return "carousel";
            if (/node_modules\/(\.pnpm\/[^/]+\/node_modules\/)?(react|react-dom|scheduler)\//.test(id)) return "react";
            return undefined;
          },
        },
      },
    },
    server: {
      // Only this computer can reach the dev server. Never expose it to the network
      // (--host): see GHSA-p4f5-76q4-ffq7.
      host: "localhost",
      allowedHosts: ["localhost", "127.0.0.1"],
      fs: {
        strict: true,
        deny: ["**/.*"],
      },
    },
  };
});

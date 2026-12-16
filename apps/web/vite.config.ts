import { createHash } from "node:crypto";
import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";
import { shellScript } from "./src/lib/page-shell.js";

/**
 * Serves and emits the script that paints the page's skeleton before the bundle runs (layout
 * reserve design), and loads it from `index.html` after `#app`. A content-hashed file under
 * `assets/`, so it caches like the bundle; the CSP allows no inline script.
 */
function pageShellScript(): Plugin {
  const source = shellScript();
  const hash = createHash("sha256").update(source).digest("hex").slice(0, 10);
  const fileName = `assets/page-shell-${hash}.js`;
  return {
    name: "tectonic-page-shell",
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, (_req, res) => {
        res.setHeader("Content-Type", "text/javascript");
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName, source });
    },
    transformIndexHtml() {
      return [{ tag: "script", attrs: { src: `/${fileName}` }, injectTo: "body" }];
    },
  };
}

export default defineConfig({
  plugins: [vue(), pageShellScript()],
  server: { port: 4710, strictPort: true, proxy: { "/api": "http://127.0.0.1:4711" } },
  build: { target: "es2022" },
});

import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [vue()],
  server: { port: 4710, strictPort: true, proxy: { "/api": "http://127.0.0.1:4711" } },
  build: { target: "es2022" },
});

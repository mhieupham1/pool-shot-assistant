import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  server: {
    allowedHosts: ["20cf-1-52-8-251.ngrok-free.app"],
  },
  build: {
    target: "es2022",
    outDir: "dist",
  },
});

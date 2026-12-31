import { defineConfig } from "vite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

function copyPunkterFiles() {
  return {
    name: "copy-punkter-files",
    closeBundle() {
      const outDir = path.join(rootDir, "dist");

      fs.copyFileSync(
        path.join(rootDir, "service-worker.js"),
        path.join(outDir, "service-worker.js")
      );

      fs.copyFileSync(
        path.join(rootDir, "manifest.json"),
        path.join(outDir, "manifest.json")
      );

      fs.cpSync(
        path.join(rootDir, "assets"),
        path.join(outDir, "assets"),
        { recursive: true }
      );

      fs.cpSync(
        path.join(rootDir, "css"),
        path.join(outDir, "css"),
        { recursive: true }
      );
    }
  };
}

export default defineConfig({
  base: "/punkter/",
  publicDir: false,
  plugins: [copyPunkterFiles()],
  build: {
    outDir: path.join(rootDir, "dist"),
    emptyOutDir: true
  }
});
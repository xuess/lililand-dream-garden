import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { buildServiceWorker } from "./pwa/sw-template.js";

function walkFiles(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, base, out);
    else out.push(relative(base, full).split(sep).join("/"));
  }
  return out;
}

/**
 * Production-only hardening:
 *  1. Adds a strict Content-Security-Policy meta tag (inline device-profile
 *     script allowed by SHA-256 hash; no third-party origins can load).
 *  2. Generates dist/sw.js with a content-hash cache version and the relative
 *     list of built files to precache. Relative URLs + Vite base "./" let the
 *     same artifact run at localhost root or a GitHub Pages project sub-path.
 *  3. Writes .nojekyll for GitHub Pages.
 */
function lililandProductionKit() {
  let outDir = resolve("dist");
  return {
    name: "lililand-production-kit",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const indexPath = join(outDir, "index.html");
      let html = readFileSync(indexPath, "utf8");

      if (!html.includes("Content-Security-Policy")) {
        const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);
        const scriptHashes = inlineScripts.map(
          (code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
        );
        const csp = [
          "default-src 'self'",
          `script-src 'self' ${scriptHashes.join(" ")}`.trim(),
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self'",
          "connect-src 'self'",
          "media-src 'none'",
          "object-src 'none'",
          "frame-src 'none'",
          "worker-src 'self'",
          "manifest-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join("; ");
        html = html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
        );
        writeFileSync(indexPath, html);
      }

      // GitHub Pages can serve dotfiles; .nojekyll prevents any legacy Jekyll pass.
      writeFileSync(join(outDir, ".nojekyll"), "");

      const files = walkFiles(outDir)
        .filter((file) => file !== "sw.js" && file !== ".nojekyll" && !file.endsWith(".map"))
        .sort();
      // Relative to the service worker scope: "" = app root, "index.html", "assets/…"
      const precache = ["", ...files.filter((file) => file !== "index.html"), "index.html"];
      const fingerprint = createHash("sha256");
      for (const file of files) {
        fingerprint.update(file);
        fingerprint.update(readFileSync(join(outDir, file)));
      }
      const version = fingerprint.digest("hex").slice(0, 12);
      writeFileSync(join(outDir, "sw.js"), buildServiceWorker({ version, precache }));
      console.log(`[lililand] CSP added · sw.js v${version} · precache ${precache.length} files · base=./`);
    },
  };
}

export default defineConfig(({ command }) => ({
  // "./" keeps every built asset relative so GitHub Pages project sites
  // (https://<user>.github.io/<repo>/) work without hardcoded repository names.
  // Dev keeps "/" so localhost routes behave as before.
  base: command === "build" ? "./" : "/",
  plugins: [lililandProductionKit()],
  server: {
    host: "0.0.0.0",
    port: 5188,
  },
  preview: {
    host: "0.0.0.0",
    port: 5189,
  },
  build: {
    chunkSizeWarningLimit: 900,
  },
}));

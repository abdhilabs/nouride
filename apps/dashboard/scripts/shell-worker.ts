/**
 * The shell's service worker, written by the build: `dist/sw.js`, and the build's name in `index.html`.
 *
 * The worker itself is `src/shell-worker/worker.ts`; this names the build and lists its shell:
 * - **the build** is the release and a hash of `index.html` as Vite wrote it and of the worker's own code. That file
 *   names every hashed script the build has (directly, or through the entry's own imports), so two builds with any
 *   file different have two names, and so do two workers;
 *   the release in front makes the name readable in a cache's list. It goes into `index.html` as
 *   `<meta name="nouride-build">`, which the page reads for its own build and the worker for the server's;
 * - **the shell** is what an opening needs before anything else: `index.html`, every file it names (the entry, its
 *   preloads, the stylesheet, the font, `theme-boot.js`, the manifest and the touch icon) and the manifest's icons. A
 *   page's own chunk and the rest of `assets/*` are kept by the worker as they are first asked for, not all at once: the
 *   whole build is 7 MB, and a new one is fetched by every installed dashboard on each update.
 *
 * From the files on disk, after every other plugin wrote its part (`precompress.ts` says why: a bundle still being
 * written is not what is served).
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { transformWithOxc, type Plugin } from "vite";

const BASE = "/dashboard/";
const WORKER_SOURCE = join(import.meta.dirname, "../src/shell-worker/worker.ts");

/** What `writeShellWorker` decided: the build's name, and the shell, as paths under `/dashboard/`. */
export interface ShellBuild {
  build: string;
  shell: string[];
}

/** The build's name and its shell, from `index.html` as Vite wrote it, the manifest beside it and the worker's code. */
export function shellOf(html: string, manifest: string, version: string, worker: string): ShellBuild {
  const build = `${version}-${createHash("sha256").update(html).update("\0").update(worker).digest("hex").slice(0, 12)}`;
  const named = [...html.matchAll(/\s(?:src|href)="\/dashboard\/([^"?#]+)"/g)].map((match) => match[1] as string);
  const icons = ((JSON.parse(manifest) as { icons?: { src: string }[] }).icons ?? []).map((icon) => icon.src.replace(/^\/dashboard\//, ""));
  return { build, shell: [...new Set(["index.html", ...named, ...icons])] };
}

/** `index.html` with the build's name in it, right after the charset (which has to stay first). */
export function withBuild(html: string, build: string): string {
  if (/name="nouride-build"/.test(html)) throw new Error("shell-worker: index.html already names a build");
  const named = html.replace(/(<meta charset="[^"]*"\s*\/?>)/i, `$1\n    <meta name="nouride-build" content="${build}" />`);
  if (named === html) throw new Error("shell-worker: index.html has no <meta charset> to put the build after");
  return named;
}

/** Names the build in `<outDir>/index.html` and writes `<outDir>/sw.js`. Separate from the plugin so a test can hand it a directory. */
export async function writeShellWorker(outDir: string, version: string): Promise<ShellBuild> {
  const indexPath = join(outDir, "index.html");
  const html = readFileSync(indexPath, "utf8");
  const { code } = await transformWithOxc(readFileSync(WORKER_SOURCE, "utf8"), WORKER_SOURCE, { lang: "ts" });
  const decided = shellOf(html, readFileSync(join(outDir, "manifest.webmanifest"), "utf8"), version, code);
  // A classic worker, not a module one (older Safari runs only these): the module's exports become plain declarations.
  const script = [
    "// Nouride's dashboard shell worker, written by the build: apps/dashboard/src/shell-worker/worker.ts.",
    code.replace(/^export\s+/gm, ""),
    // By its name as written, never `shellWorker.name` from an import: Vite bundles this config, and a bundler renames
    // a function that clashes with another (`shellWorker$1`), which left a script calling nothing. The tests run the
    // script this writes, from a real build too.
    `shellWorker(self, ${JSON.stringify(decided.build)}, ${JSON.stringify(decided.shell)});`,
    "",
  ].join("\n");
  writeFileSync(join(outDir, "sw.js"), script);
  writeFileSync(indexPath, withBuild(html, decided.build));
  return decided;
}

export function shellWorker(version: string): Plugin {
  let outDir = "dist";
  return {
    name: "nouride:shell-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      if (config.base !== BASE) throw new Error(`shell-worker: the dashboard is served under ${BASE}, not ${config.base}`);
    },
    writeBundle: {
      order: "post",
      async handler() {
        await writeShellWorker(outDir, version);
      },
    },
  };
}

/**
 * A code block drawn one element per line, as `web_fetch` turns it into Markdown.
 *
 * Found while checking issue #43: nouride.com's own docs came back with an empty line under every line of every code
 * block, and the indentation gone. Expressive Code (Starlight) draws each line as `div.ec-line > div.code`, Prism
 * (Docusaurus) as `div.token-line` ending in a `<br>`, and the converter read each of those `div`s as a paragraph.
 * Shiki (VitePress) and GitHub write a line per newline, which already came through, and must still.
 *
 * Each fixture is a `<pre>` saved from the real page: nouride.com's agents and CLI reference pages,
 * docusaurus.io's installation page, vitepress.dev's getting started and github.com/oven-sh/bun's README.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { htmlToMarkdown } from "@/modules/tools/builtins/html/index.ts";

const fixture = (name: string) => readFileSync(fileURLToPath(new URL(`../fixtures/html/${name}`, import.meta.url)), "utf8");

/** The fenced block a page holding only this `<pre>` becomes, its fence lines included. */
function fenced(pre: string): string {
  const md = htmlToMarkdown(`<!doctype html><html><head><title>Docs</title></head><body><main><h1>Docs</h1>${pre}</main></body></html>`);
  const block = /```[^\n]*\n[\s\S]*?\n```/.exec(md);
  if (!block) throw new Error(`no fenced block in:\n${md}`);
  return block[0];
}

describe("one element per line", () => {
  test("Expressive Code: every line once, the blank lines the source has, and no other", () => {
    expect(fenced(fixture("expressive-code-mcp-library.html"))).toBe(
      [
        "```toml",
        "# agents/mcp.toml: the library",
        "[[servers]]",
        'name = "nouva-mcp"',
        'transport = "stdio"',
        'command = "python3"',
        'args = ["/path/to/server.py"]',
        'env = { MEMORY_DIR = "/data/memory" }',
        'env_secrets = { GITHUB_TOKEN = "github_token" }   # variable = the NAME of a secret, never the value',
        "",
        "[[servers]]",
        'name = "browser"',
        'transport = "streamable-http"',
        'url = "https://mcp.example.com/mcp"',
        'auth_secret = "example-mcp-token"      # the NAME of a secret, never the value',
        'headers = { "X-Client" = "nouride" }',
        'header_secrets = { "x-app-key" = "example-app-key" }   # header = the NAME of a secret',
        "",
        "[servers.identity]                     # off unless written: who each call is made for",
        'header = "x-app-sender"',
        'format = "{person_key}"                # or {account}, {accounts}',
        'on_unknown = "omit"                    # or "fail"',
        "```",
      ].join("\n"),
    );
  });

  test("Expressive Code: a line's indentation is kept", () => {
    const block = fenced(fixture("expressive-code-indent.html"));
    expect(block).toContain("nouride mcp-server token create --person <key> --agents <id,id> --label <client> \\\n  [--scopes memory,memory:write,personas] [--ttl <days>]\n");
    expect(block.split("\n")).toHaveLength(7);
  });

  test("Prism: a line ending in its own <br> is still one line, indented as written", () => {
    expect(fenced(fixture("docusaurus-prism.html"))).toBe(
      ["```json", "{", '  "dependencies": {', '    "@docusaurus/core": "3.10.2",', '    "@docusaurus/preset-classic": "3.10.2",', "    // ...", "  }", "}", "```"].join("\n"),
    );
  });

  test("two empty lines in a row are the code's, not formatting to fold", () => {
    const line = (text: string) => `<div class="ec-line"><div class="code">${text}</div></div>`;
    expect(fenced(`<pre data-language="py"><code>${line("a = 1")}${line("\n")}${line("\n")}${line("<span class=\"indent\">    </span>b = 2")}</code></pre>`)).toBe(
      "```py\na = 1\n\n\n    b = 2\n```",
    );
  });
});

describe("a line per newline, which already came through", () => {
  test("Shiki (VitePress): its one blank line and its indentation", () => {
    expect(fenced(fixture("vitepress-shiki.html"))).toBe(
      ["```", "export default {", "  // site-level options", "  title: 'VitePress',", "  description: 'Just playing around.',", "", "  themeConfig: {", "    // theme-level options", "  }", "}", "```"].join("\n"),
    );
  });

  test("GitHub's README: four lines, its spacing as written", () => {
    expect(fenced(fixture("github-readme.html"))).toBe(
      [
        "```",
        "bun test                      # run tests",
        "bun run start                 # run the `start` script in `package.json`",
        "bun install <pkg>             # install a package",
        "bunx cowsay 'Hello, world!'   # execute a package",
        "```",
      ].join("\n"),
    );
  });
});

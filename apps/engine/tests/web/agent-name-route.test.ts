/**
 * An agent's name changed from its Settings tab: operator and up, one line, written as `[agent] display_name` in its
 * pack and as the `Name:` line of its IDENTITY.md, and the agent reloaded. Its id is not something a route changes.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { openDatabase, type SqliteDb } from "@nouride/runtime";
import { migrate } from "@/db/index.ts";
import { AuditLog } from "@/commons/audit.store.ts";
import { UserStore } from "@/modules/users/users.store.ts";
import { DEFAULT_CONFIG } from "@/modules/config/defaults.ts";
import { mountControlRoutes } from "@/modules/web/control/index.ts";
import type { ControlDeps } from "@/modules/web/control/types.ts";
import { cheapPasswords } from "../helpers.ts";

const TOKEN = "control-token-for-tests-0000000000";
/** A pack as a person keeps one: a comment, a key of the same table after the name, and another table. */
const PACK = '# Nouva, the front desk\n[agent]\ndisplay_name = "Nouva"\nemoji = "🌙"\n\n[llm]\nprovider = "nougate"\nmodel = "m"\n';
let dir = "";
let db: SqliteDb;
let app: Hono;
let reloaded: string[];
let audit: AuditLog;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "name-route-"));
  mkdirSync(join(dir, "nouva"));
  writeFileSync(join(dir, "nouva", "IDENTITY.md"), "# IDENTITY\n\n- **Name:** Nouva\n- **Headline:** Assistant\n- **Emoji:** 🌙\n");
  writeFileSync(join(dir, "nouva", "config.toml"), PACK);
  db = openDatabase(join(dir, "t.db"));
  await migrate(db);
  reloaded = [];
  audit = new AuditLog(db);
  const users = new UserStore({ db, passwords: cheapPasswords });
  await users.create({ username: "vic", password: "viewer-password-1", role: "viewer", createdBy: "test" });
  app = new Hono();
  mountControlRoutes(app, {
    ctx: { config: structuredClone(DEFAULT_CONFIG), db, gateways: new Map(), startedAt: Date.now(), status: "ready", agentCount: 1, providerErrors: new Map() },
    token: TOKEN,
    audit,
    users,
    files: {},
    registry: {
      get: (id: string) => (id === "nouva" ? { dir: join(dir, "nouva"), config: { displayName: "Nouva" } } : id === "bare" ? { dir: join(dir, "bare"), config: {} } : undefined),
      reload: async (id: string) => void reloaded.push(id),
    },
  } as unknown as ControlDeps);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const call = (path: string, body: unknown, cookie?: string) =>
  app.request(
    `/api/control${path}`,
    { method: "POST", headers: { ...(cookie ? { cookie } : { "x-nouride-token": TOKEN }), "content-type": "application/json" }, body: JSON.stringify(body) },
    { clientAddress: "203.0.113.10" },
  );
const identity = () => readFileSync(join(dir, "nouva", "IDENTITY.md"), "utf8");

const pack = () => readFileSync(join(dir, "nouva", "config.toml"), "utf8");
const audited = () => (audit.flush(), db.prepare("SELECT action, agent_id, details FROM audit_log WHERE action = 'agent_name_changed'").all() as { action: string; agent_id: string; details: string }[]).map((row) => ({ agent: row.agent_id, ...JSON.parse(row.details) }));

describe("an agent's name", () => {
  test("is written in its pack and as its Name line, nothing else of either moved, and the agent reloaded", async () => {
    const res = await call("/agents/nouva/name", { name: "  Nova   the\n second " });
    expect(await res.json()).toEqual({ ok: true, name: "Nova the second" });
    expect(pack()).toBe(PACK.replace('display_name = "Nouva"', 'display_name = "Nova the second"'));
    expect(identity()).toBe("# IDENTITY\n\n- **Name:** Nova the second\n- **Headline:** Assistant\n- **Emoji:** 🌙\n");
    expect(reloaded).toEqual(["nouva"]);
    expect(audited()).toEqual([{ agent: "nouva", name: "Nova the second", before: "Nouva" }]);
  });

  test("an IDENTITY.md with no Name line, or none at all, is left as it is: the pack alone holds the name", async () => {
    writeFileSync(join(dir, "nouva", "IDENTITY.md"), "# Who I am\n\nI keep the front desk.\n");
    expect((await call("/agents/nouva/name", { name: "Nova" })).status).toBe(200);
    expect(identity()).toBe("# Who I am\n\nI keep the front desk.\n");
    expect(pack()).toContain('display_name = "Nova"');
    rmSync(join(dir, "nouva", "IDENTITY.md"));
    expect((await call("/agents/nouva/name", { name: "Nova II" })).status).toBe(200);
    expect(pack()).toContain('display_name = "Nova II"');
  });

  test("a name line written another way keeps its own marks", async () => {
    writeFileSync(join(dir, "nouva", "IDENTITY.md"), "# IDENTITY\nName: Nouva\nRole: front desk\n");
    await call("/agents/nouva/name", { name: "Nova" });
    expect(identity()).toBe("# IDENTITY\nName: Nova\nRole: front desk\n");
  });

  test("past 60 characters, or empty, or not a text, is refused and both files are left as they were", async () => {
    for (const name of ["x".repeat(61), "   ", 7, undefined]) {
      const res = await call("/agents/nouva/name", { name });
      expect(res.status).toBe(400);
    }
    expect(pack()).toBe(PACK);
    expect(identity()).toContain("- **Name:** Nouva");
    expect(reloaded).toEqual([]);
    expect((await call("/agents/nouva/name", { name: "x".repeat(60) })).status).toBe(200);
  });

  test("an agent that is not there, and one whose pack has no settings file, are said so and nothing is written", async () => {
    expect((await call("/agents/ghost/name", { name: "Ghost" })).status).toBe(404);
    mkdirSync(join(dir, "bare"));
    const res = await call("/agents/bare/name", { name: "Bare" });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { plain: string }).plain).toBe("This agent's settings file is missing, so its name cannot be saved.");
    expect(reloaded).toEqual([]);
  });

  test("is an operator's to change: a viewer is refused", async () => {
    const login = await call("/auth/login", { username: "vic", password: "viewer-password-1" });
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect((await call("/agents/nouva/name", { name: "Mine now" }, cookie)).status).toBe(403);
    expect(pack()).toBe(PACK);
  });

  test("its id is not a route's to change: the same word as an action is refused, the pack untouched", async () => {
    const res = await call("/agents/nouva/id", { id: "nova" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(pack()).toBe(PACK);
  });
});

/**
 * Set it up on a coding CLI's card, for a CLI a person added that Nouride does not install itself: asked of the
 * orchestrator where a package manager installs it, else said as whoever runs the server's to do. A built-in one an
 * admin installs from its card (`cli-job.test.ts`).
 */

import { describe, expect, test } from "bun:test";
import { byInstaller, setUpMessage } from "@/commons/lib/set-up";

describe("Set it up", () => {
  test("a package manager's install is offered to the orchestrator", () => {
    for (const install of ["npm i -g @agentclientprotocol/codex-acp", "pipx install some-acp", "cargo install mine-acp"]) {
      expect({ install, offered: byInstaller(install) }).toEqual({ install, offered: true });
    }
  });

  test("a person's own CLI that installs some other way is not: whoever runs the server does it", () => {
    expect(byInstaller("curl -fsSL https://example.com/install.sh | bash")).toBe(false);
    expect(byInstaller("nouride agents update codex")).toBe(false);
  });

  test("the orchestrator is asked for the CLI with what Nouride needs of it", () => {
    expect(setUpMessage("Mine")).toBe("Please install Mine on this server, with what Nouride needs to use it as an agent (its ACP adapter), and tell me when it is ready to sign in.");
  });
});

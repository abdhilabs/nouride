/**
 * A coding CLI its maker installs with a script of its own (`CliRow.script`): Antigravity, Cursor, Grok Build. Run as
 * `tools run` runs an install: this user, the shared HOME, then shared with every agent. The installer leaves the CLI
 * in that HOME; it is copied into the install's `opt/<id>` and linked into its `bin` under the name it is started by.
 */

import type { CliRow } from "@nouride/acp";

/**
 * The install, its words handed in as arguments and never written into it: the script's address, where it leaves the
 * CLI under HOME, the CLI's id, `folder` or `file`, and the name it is started by. A copy, not a link into HOME: Grok's
 * installer leaves it in `~/.grok`, which is not a folder shared with every agent.
 */
const SCRIPT_INSTALL = `set -eu
curl -fsSL "$1" | bash
real=$(readlink -f "$HOME/$2" || true)
[ -f "$real" ] || { echo "the installer left nothing at ~/$2" >&2; exit 1; }
to="$(cd "$NOURIDE_BIN/.." && pwd)/opt/$3"
rm -rf "$to" && mkdir -p "$to"
if [ "$4" = folder ]; then cp -R "$(dirname "$real")/." "$to/"; else cp "$real" "$to/"; fi
ln -sfn "$to/$(basename "$real")" "$NOURIDE_BIN/$5"`;

/** The command that installs a script-installed CLI, as `tools run` runs a command. */
export function scriptInstall(row: CliRow & { script: NonNullable<CliRow["script"]> }): string[] {
  const { url, binary, folder } = row.script;
  return ["bash", "-c", SCRIPT_INSTALL, "install", url, binary, row.id, folder ? "folder" : "file", row.command];
}

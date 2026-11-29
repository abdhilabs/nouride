/**
 * Said wherever a coding CLI is picked or set up: it is a program of its own on the server, with memory of its own on
 * top of Nouride's. A person on a small box picked one, on the setup's word that it needs no API key, and was told
 * nothing of what it takes to run. One sentence, the same in the setup and on Models.
 */

import { MemoryStick } from "lucide-react";

const CLI_MEMORY_HINT =
  "A coding app runs as a program of its own on this server and needs memory of its own, on top of Nouride's. Not recommended where the server has little to spare, for example a box with 512 MB of RAM.";

export function CliMemoryHint() {
  return (
    <p className="text-base-content/65 flex items-start gap-2 text-xs" data-cli-memory-hint>
      <MemoryStick size={14} className="text-warning mt-0.5 shrink-0" aria-hidden="true" />
      <span>{CLI_MEMORY_HINT}</span>
    </p>
  );
}

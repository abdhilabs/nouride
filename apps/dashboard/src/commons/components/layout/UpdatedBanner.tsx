/**
 * "Nouride was updated", in a strip above the page. A reload, not a forced one: something typed in a form here would go
 * with the page.
 *
 * Two ways a tab learns it: the shell's service worker kept a new build while something was being typed
 * (`NewBuildBar`, `commons/lib/shell-worker.ts`), or, where no worker runs, the tab's code is older than the daemon it
 * talks to (`UpdatedBanner`, `commons/lib/bundle.ts`).
 */

import { useSyncExternalStore } from "react";
import { RotateCw } from "lucide-react";
import { reloadPage } from "@/commons/lib/reload";
import { newBuildWaiting, onNewBuildWaiting } from "@/commons/lib/shell-worker";

const STRIP = "alert alert-info bg-info/10 text-info border-0 border-b border-info/20 rounded-none px-4 py-2 text-xs flex flex-wrap items-center gap-2 shrink-0";

function ReloadButton() {
  return (
    <button type="button" className="btn btn-info btn-xs gap-1" onClick={reloadPage}>
      <RotateCw size={12} aria-hidden="true" /> Reload
    </button>
  );
}

export function UpdatedBanner({ running }: { running: string }) {
  return (
    <div role="status" className={STRIP}>
      <span className="font-medium flex-1 min-w-0">Nouride was updated to {running}. This page is still the dashboard from before.</span>
      <ReloadButton />
    </div>
  );
}

/** Whether the shell's worker is waiting on a reload: the bar below is then the page's word on the update. */
export function useNewBuildWaiting(): boolean {
  return useSyncExternalStore(onNewBuildWaiting, newBuildWaiting, () => false);
}

export function NewBuildBar() {
  return (
    <div role="status" aria-live="polite" className={STRIP}>
      <span className="font-medium flex-1 min-w-0">Nouride was updated.</span>
      <ReloadButton />
    </div>
  );
}

/**
 * A coding CLI installed or updated from its card, for an admin: Install, Update to a version, or Go back to the one
 * before a failed check. The daemon runs it (`external-agents/cli-jobs.ts`) and the card reads its job: asked once when
 * the card is drawn, so a job started before a reload is picked up, then every second and a half while it runs.
 *
 * An update stops that CLI's agents for a minute or two, so it asks once and says so; an install asks nothing. While it
 * runs, the step in plain words and the button held; the installer's lines under Details. When it ends, the CLIs, their
 * accounts and the agent's CLI are asked again, and the card says how it went: done, or why not, with the way back where
 * there is one. These replace the buttons that asked the orchestrator to do it in a chat.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { CheckCircle2, Download, RotateCcw, TriangleAlert } from "lucide-react";
import type { CliJobView } from "@nouride/wire";
import { api } from "@/commons/lib/api";
import { useConfirm } from "@/commons/components/ui/confirm";
import { Details } from "@/commons/components/ui/Details";
import { ErrorNote } from "@/commons/components/ui/ui";
import { Spinner } from "@/commons/components/ui/Spinner";

/** What the card offers: an install, an update to a version, or the version before put back. */
export type CliOffer = { kind: "install" } | { kind: "update"; version: string; label: string } | { kind: "back"; version: string };

const POLL_MS = 1_500;

const running = (job: CliJobView | null | undefined): boolean => Boolean(job && job.phase !== "done" && job.phase !== "failed");

/** The step a running job is at, in plain words. */
function jobStep(name: string, job: CliJobView): string {
  const update = job.action === "update";
  switch (job.phase) {
    case "waiting":
      return `Waiting for ${name}'s agents to finish what they are doing.`;
    case "installing":
      return update ? `Installing the new version of ${name}.` : `Installing ${name}.`;
    default:
      return update ? `Checking that ${name} works with Nouride.` : `Checking that ${name} starts on this server.`;
  }
}

const label = (offer: CliOffer): string => (offer.kind === "install" ? "Install" : offer.kind === "update" ? `Update to ${offer.label}` : `Go back to ${offer.version}`);

export function CliJob({ cli, name, offer }: { cli: string; name: string; offer: CliOffer | null }) {
  const queryClient = useQueryClient();
  const { ask, dialog } = useConfirm();
  const key = ["cli-job", cli];
  const job = useQuery({ queryKey: key, queryFn: () => api.cliJob(cli), retry: false, refetchInterval: (query) => (running(query.state.data?.job) ? POLL_MS : false) });
  const start = useMutation({
    mutationFn: (chosen: CliOffer) => (chosen.kind === "install" ? api.installCli(cli) : api.updateCli(cli, chosen.kind === "back" ? chosen.version : undefined)),
    onSuccess: (answer) => queryClient.setQueryData(key, answer),
  });
  const now = job.data?.job ?? null;
  const busy = running(now);

  // Ended while this card watched it: what the page shows of the CLI is asked again.
  const was = useRef(busy);
  useEffect(() => {
    if (was.current && !busy) {
      for (const stale of [["cli-accounts"], ["external-clis"], ["agent-cli"]]) void queryClient.invalidateQueries({ queryKey: stale });
    }
    was.current = busy;
  }, [busy, queryClient]);

  // A failed update with a version that passed before: that is what is offered, whatever the page offered.
  const shown = now?.phase === "failed" && now.wayBack ? ({ kind: "back", version: now.wayBack } as const) : offer;
  const press = async (chosen: CliOffer) => {
    if (chosen.kind !== "install") {
      const yes = await ask({
        title: chosen.kind === "update" ? `Update ${name} to ${chosen.label}?` : `Put ${name} back to ${chosen.version}?`,
        body: `${name}'s agents stop for a minute or two while it installs, and answer again once it is checked. If one is in the middle of something, that is finished first.`,
        confirmLabel: chosen.kind === "update" ? "Update" : "Go back",
        danger: false,
      });
      if (!yes) return;
    }
    start.mutate(chosen);
  };

  if (!shown && !now) return null;
  return (
    <div className="space-y-2" data-cli-job={now?.phase ?? "none"}>
      {now && busy ? (
        <p className="flex items-center gap-2 text-xs text-base-content/75" role="status">
          <Spinner /> {jobStep(name, now)}
        </p>
      ) : now?.phase === "done" && now.changed ? (
        <p className="text-success flex items-center gap-1.5 text-xs" role="status">
          <CheckCircle2 size={14} aria-hidden="true" /> {now.action === "update" ? `${name} is updated.` : `${name} is installed. Sign in to it to use it.`}
        </p>
      ) : now?.phase === "failed" ? (
        <p className="text-warning flex items-center gap-1.5 text-xs" role="alert">
          <TriangleAlert size={14} className="shrink-0" aria-hidden="true" /> {now.plain}
        </p>
      ) : null}
      {shown ? (
        <button type="button" className="btn btn-primary btn-sm gap-1.5 rounded-xl" disabled={busy || start.isPending} onClick={() => void press(shown)}>
          {shown.kind === "back" ? <RotateCcw size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} {label(shown)}
        </button>
      ) : null}
      {now && (now.output.length > 0 || now.problem) ? (
        <Details>
          {now.problem ? <p className="break-words">{now.problem}</p> : null}
          {now.output.length > 0 ? <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px]">{now.output.join("\n")}</pre> : null}
        </Details>
      ) : null}
      <ErrorNote error={start.error} />
      {dialog}
    </div>
  );
}

/**
 * A coding CLI installed, updated or uninstalled from its card, for an admin: Install, Update to a version, Go back to
 * the one before a failed check, or Uninstall. The daemon runs it (`external-agents/cli-jobs.ts`) and the card reads its
 * job: asked once when the card is drawn, so a job started before a reload is picked up, then every second and a half
 * while it runs.
 *
 * An update stops that CLI's agents for a minute or two, so it asks once and says so; an uninstall stops them until it
 * is installed again, so it asks and names them; an install asks nothing. While it runs, the step in plain words and the
 * buttons held. When it ends, the CLIs, their accounts and the agent's CLI are asked again, and the card says how it
 * went: done, or why not, with the way back where there is one.
 *
 * What the installer printed is not drawn here: it goes inside the card's one Details (`CliJobLog`). An update that had
 * just run left a second Details under the first, two rows of the same word.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { CheckCircle2, Download, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import type { CliJobView } from "@nouride/wire";
import { api } from "@/commons/lib/api";
import { useConfirm } from "@/commons/components/ui/confirm";
import { ErrorNote } from "@/commons/components/ui/ui";
import { Spinner } from "@/commons/components/ui/Spinner";

/** What the card offers: an install, an update to a version, or the version before put back. */
export type CliOffer = { kind: "install" } | { kind: "update"; version: string; label: string } | { kind: "back"; version: string };

/** An uninstall on offer, with what its question says: who answers with the CLI now, and whether it has accounts. */
export interface CliUninstall {
  agents: readonly string[];
  accounts: boolean;
}

const POLL_MS = 1_500;

const running = (job: CliJobView | null | undefined): boolean => Boolean(job && job.phase !== "done" && job.phase !== "failed");

/**
 * The CLI's job, one read for the card however many of its parts draw from it: its line, its row's glance and its
 * Details. An admin's to read; anyone else is told nothing of it.
 */
export function useCliJob(cli: string, enabled = true): CliJobView | null {
  const job = useQuery({ queryKey: ["cli-job", cli], queryFn: () => api.cliJob(cli), retry: false, enabled: enabled && cli !== "", refetchInterval: (query) => (running(query.state.data?.job) ? POLL_MS : false) });
  return job.data?.job ?? null;
}

/** The step a running job is at, in plain words. */
function jobStep(name: string, job: CliJobView): string {
  if (job.phase === "waiting") return `Waiting for ${name}'s agents to finish what they are doing.`;
  if (job.action === "uninstall") return job.phase === "removing" ? `Removing ${name} from this server.` : `Checking that ${name} is gone.`;
  const update = job.action === "update";
  if (job.phase === "installing") return update ? `Installing the new version of ${name}.` : `Installing ${name}.`;
  return update ? `Checking that ${name} works with Nouride.` : `Checking that ${name} starts on this server.`;
}

/** How it went, where something changed: the version the card shows now named, since "is updated" said to which of nothing. */
function doneWords(name: string, job: CliJobView, shows: string | null | undefined, signedIn: boolean): string {
  if (job.action === "uninstall") return `${name} is uninstalled.`;
  if (job.action === "update") return shows ? `Updated to ${shows}.` : `${name} is updated.`;
  return `${shows ?? name} is installed. ${signedIn ? "Its accounts are signed in as before." : "Sign in to it to use it."}`;
}

/** A job in a word or two, for the CLI's closed row: running, or one that did not finish. Null where there is nothing to say. */
export function jobGlance(job: CliJobView | null): { words: string; failed: boolean } | null {
  if (!job) return null;
  if (running(job)) return { words: job.action === "install" ? "Installing" : job.action === "update" ? "Updating" : "Uninstalling", failed: false };
  if (job.phase === "failed") return { words: `The ${job.action} did not finish`, failed: true };
  return null;
}

const label = (offer: CliOffer): string => (offer.kind === "install" ? "Install" : offer.kind === "update" ? `Update to ${offer.label}` : `Go back to ${offer.version}`);

const listed = (names: readonly string[]): string => new Intl.ListFormat("en", { style: "long", type: "conjunction" }).format(names);

/** What the uninstall's question says: who stops answering, and that the accounts are not what goes. */
export function uninstallQuestion(name: string, uninstall: CliUninstall): string {
  // "Stay signed in" was said of an account that was not: what is kept is the account as it is, its sign-in with it.
  const kept = uninstall.accounts ? " Its accounts are kept as they are, sign-ins included, for when you install it again." : " You can install it again from here.";
  if (uninstall.agents.length === 0) return `${name} is removed from this server.${kept}`;
  const one = uninstall.agents.length === 1;
  const who = `${listed(uninstall.agents)} ${one ? "answers" : "answer"} with ${name} and will not answer until it is installed again.`;
  return `${who} If ${one ? "it is" : "one is"} in the middle of something, that is finished first.${kept}`;
}

interface Props {
  cli: string;
  name: string;
  offer: CliOffer | null;
  /** The CLI's own version as the card shows it now ("Claude Code 2.1.331"), named when an update or an install ends. */
  shows?: string | null | undefined;
  /** Whether an account of it is signed in: an install over kept accounts does not ask for a sign-in. */
  signedIn?: boolean;
  /** Offered where Nouride installed the CLI that is there; absent, no Uninstall. */
  uninstall?: CliUninstall | null | undefined;
}

export function CliJob({ cli, name, offer, shows, signedIn = false, uninstall }: Props) {
  const queryClient = useQueryClient();
  const { ask, dialog } = useConfirm();
  const key = ["cli-job", cli];
  const now = useCliJob(cli);
  const start = useMutation({
    mutationFn: (chosen: CliOffer | "uninstall") =>
      chosen === "uninstall" ? api.uninstallCli(cli) : chosen.kind === "install" ? api.installCli(cli) : api.updateCli(cli, chosen.kind === "back" ? chosen.version : undefined),
    onSuccess: (answer) => queryClient.setQueryData(key, answer),
  });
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
  const remove = async (asked: CliUninstall) => {
    if (await ask({ title: `Uninstall ${name}?`, body: uninstallQuestion(name, asked), confirmLabel: "Uninstall", danger: true })) start.mutate("uninstall");
  };

  if (!shown && !now && !uninstall) return null;
  return (
    <div className="space-y-2" data-cli-job={now?.phase ?? "none"}>
      {now && busy ? (
        <p className="flex items-center gap-2 text-xs text-base-content/75" role="status">
          <Spinner /> {jobStep(name, now)}
        </p>
      ) : now?.phase === "done" && now.changed ? (
        <p className="text-success flex items-center gap-1.5 text-xs" role="status">
          <CheckCircle2 size={14} className="shrink-0" aria-hidden="true" /> {doneWords(name, now, shows, signedIn)}
        </p>
      ) : now?.phase === "failed" ? (
        <p className="text-warning flex items-center gap-1.5 text-xs" role="alert">
          <TriangleAlert size={14} className="shrink-0" aria-hidden="true" /> {now.plain}
        </p>
      ) : null}
      {shown || uninstall ? (
        // One row for what can be pressed: what puts a version on it at the start, what takes the CLI off at the end.
        <div className="flex flex-wrap items-center gap-2">
          {shown ? (
            <button type="button" className="btn btn-primary btn-sm gap-1.5 rounded-xl" disabled={busy || start.isPending} onClick={() => void press(shown)}>
              {shown.kind === "back" ? <RotateCcw size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />} {label(shown)}
            </button>
          ) : null}
          {uninstall ? (
            <button type="button" className="btn btn-ghost btn-sm gap-1.5 rounded-xl text-base-content/70 hover:bg-error/10 hover:text-error sm:ml-auto" disabled={busy || start.isPending} onClick={() => void remove(uninstall)}>
              <Trash2 size={14} aria-hidden="true" /> Uninstall
            </button>
          ) : null}
        </div>
      ) : null}
      <ErrorNote error={start.error} />
      {dialog}
    </div>
  );
}

/** Whether a CLI's job has something for the card's Details: what the installer printed, or what failed in its own words. */
export const jobHasLog = (job: CliJobView | null): boolean => Boolean(job && (job.output.length > 0 || job.problem));

/**
 * What the installer printed and what failed, for inside the card's one Details: while a job runs and for the ten
 * minutes it is kept after. Nothing where there is none.
 */
export function CliJobLog({ job }: { job: CliJobView | null }) {
  if (!job || !jobHasLog(job)) return null;
  return (
    <div className="space-y-1.5" data-cli-job-log={job.action}>
      <p>From the {job.action}:</p>
      {job.problem ? <p className="break-words">{job.problem}</p> : null}
      {job.output.length > 0 ? <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px]">{job.output.join("\n")}</pre> : null}
    </div>
  );
}

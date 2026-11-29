/**
 * Said where the orchestrator answers through a coding CLI: one person's subscription answers everyone who reaches it.
 *
 * The orchestrator takes every message that names no agent, a group's and a room's among them, and on a coding CLI
 * each is answered from the plan of the one account the CLI is signed in with. A person who pairs a family member or
 * adds the bot to a group was told nothing of that, and a maker's terms are about who a subscription is for. Shown on
 * the two pages where it is decided: Access, where others are let in, and Models, where the account is. It counts
 * nobody: it is read before the first person is let in, which is when it is of use. Nothing is drawn where the
 * orchestrator is on a model, or there is none.
 */

import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Users } from "lucide-react";
import type { CliAccountsView, StatusPayload } from "@nouride/wire";
import { api } from "@/commons/lib/api";

export interface SharedPlanOf {
  /** The orchestrator, as it is called. */
  agent: string;
  /** The coding CLI it answers through, as it is called. */
  cli: string;
  maker?: string;
  /** The maker's terms, where the CLI's row names the page. */
  terms?: string;
}

/** Whose plan answers, where the orchestrator is on a coding CLI; null where it is on a model or there is none. */
export function sharedPlanOf(status: Pick<StatusPayload, "orchestrator" | "agents"> | undefined, clis: readonly CliAccountsView[]): SharedPlanOf | null {
  const agent = status?.orchestrator ? status.agents.find((one) => one.id === status.orchestrator) : undefined;
  if (!agent?.external) return null;
  const cli = clis.find((one) => one.id === agent.external?.cli);
  return {
    agent: agent.displayName || agent.id,
    cli: cli?.name ?? agent.external.name ?? agent.external.cli,
    ...(cli?.maker ? { maker: cli.maker } : {}),
    ...(cli?.terms ? { terms: cli.terms } : {}),
  };
}

export function SharedPlan() {
  const status = useQuery({ queryKey: ["status"], queryFn: api.status });
  // The CLI's name, its maker and the terms' page. An admin's to read: without it the note still names the CLI.
  const accounts = useQuery({ queryKey: ["cli-accounts"], queryFn: () => api.cliAccounts(), staleTime: 60_000, retry: false });
  const plan = sharedPlanOf(status.data, accounts.data?.clis ?? []);
  if (!plan) return null;
  return (
    <p className="text-base-content/65 text-sm flex items-start gap-2" data-shared-plan>
      <Users size={14} className="text-warning mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="text-base-content font-semibold">One subscription answers everyone.</span> {plan.agent} answers through {plan.cli}, signed in with one person's account. Whoever
        you let reach it, a person you pair, a group or a room, is answered from that subscription and counts against its limits.
        {plan.terms ? (
          <>
            {" "}
            Check what a subscription may be used for in{" "}
            <a href={plan.terms} target="_blank" rel="noreferrer" className="link link-primary inline-flex items-center gap-1">
              {plan.maker ? `${plan.maker}'s terms` : "its maker's terms"} <ExternalLink size={11} aria-hidden="true" />
            </a>
            .
          </>
        ) : null}
      </span>
    </p>
  );
}

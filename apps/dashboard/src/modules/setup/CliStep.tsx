/**
 * The setup's third way to a first agent, under the API key and Nougate: a coding CLI, signed in with a subscription the
 * person already pays for. Some people have no API key, and the setup had no step they could finish.
 *
 * One card under the key form leads here. The step is the two things a CLI needs before an agent can answer through
 * it, in the order they happen: it is on this server (Install, run by the server, with how it goes), and an account of
 * it is signed in (the CLI's own sign-in, a link to open and a code to paste). Then Continue, to the agent.
 *
 * Only the CLIs that are tried and that the orchestrator may answer through are offered: the first agent is the
 * orchestrator, and one marked Experimental has not answered on an account yet. The rest are on the Models page.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2, LogIn, Terminal } from "lucide-react";
import type { CliAccountsView } from "@nouride/wire";
import { api } from "@/commons/lib/api";
import { AccountSignIn } from "@/commons/components/agents/AccountSignIn";
import { CliMemoryHint } from "@/commons/components/agents/CliMemoryHint";
import { CliJob, CliJobLog, jobHasLog, useCliJob } from "@/commons/components/agents/CliJob";
import { Details } from "@/commons/components/ui/Details";
import { ErrorNote } from "@/commons/components/ui/ui";

/** The CLI and the account of it a first agent answers with, handed to the agent step. */
export interface ChosenCli {
  cli: string;
  name: string;
  account: string;
}

/** The account a first agent is put on where the CLI has none yet: the one an agent's pack means when it names none. */
const FIRST_ACCOUNT = "default";

/** The CLIs the setup offers, of those the server knows. */
export const offeredClis = (clis: readonly CliAccountsView[]): CliAccountsView[] => clis.filter((cli) => !cli.experimental && cli.canLogin && (cli.installed || cli.installs === true));

/** The account of a CLI the setup signs in or goes on with: one signed in already, else its first, else a new one. */
export const accountOf = (cli: CliAccountsView): { name: string; signedIn: boolean; there: boolean } => {
  const account = cli.accounts.find((one) => one.signedIn) ?? cli.accounts[0];
  return account ? { name: account.name, signedIn: account.signedIn === true, there: true } : { name: FIRST_ACCOUNT, signedIn: false, there: false };
};

const named = (clis: readonly CliAccountsView[]): string => new Intl.ListFormat("en", { style: "long", type: "disjunction" }).format(clis.map((cli) => cli.name));

/** The card under the key form. Nothing where the server offers no CLI the setup can set up. */
export function CliOffer({ onUse }: { onUse: () => void }) {
  const accounts = useQuery({ queryKey: ["cli-accounts"], queryFn: () => api.cliAccounts(), retry: false });
  const offered = offeredClis(accounts.data?.clis ?? []);
  if (offered.length === 0) return null;
  return (
    <div className="space-y-4" data-cli-offer>
      <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-base-content/65 font-mono">
        <span className="h-px flex-1 bg-base-content/10" /> or <span className="h-px flex-1 bg-base-content/10" />
      </div>
      <button
        type="button"
        onClick={onUse}
        className="group w-full text-left rounded-2xl border border-primary/30 bg-primary/[0.06] hover:bg-primary/[0.1] px-4 py-3.5 flex items-center gap-3 transition-colors active:scale-[0.99]"
      >
        <span className="size-10 shrink-0 rounded-xl bg-base-100 grid place-items-center text-primary shadow-xs">
          <Terminal size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-base-content">Use a subscription you already have</span>
          <span className="block text-xs text-base-content/65">No API key: your agent answers through {named(offered)}, signed in with your own account.</span>
        </span>
        <ArrowRight size={16} className="text-primary shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function CliStep({ onBack, onReady }: { onBack: () => void; onReady: (chosen: ChosenCli) => void }) {
  const queryClient = useQueryClient();
  const accounts = useQuery({ queryKey: ["cli-accounts"], queryFn: () => api.cliAccounts(), retry: false });
  const offered = offeredClis(accounts.data?.clis ?? []);
  const [picked, setPicked] = useState<string | null>(null);
  // The one that is furthest along is picked for the person: signed in, else on the server, else the first.
  useEffect(() => {
    if (picked !== null || offered.length === 0) return;
    setPicked((offered.find((cli) => accountOf(cli).signedIn) ?? offered.find((cli) => cli.installed) ?? offered[0]!).id);
  }, [offered, picked]);
  const cli = offered.find((one) => one.id === picked) ?? null;
  const account = cli ? accountOf(cli) : null;
  const [signing, setSigning] = useState(false);
  const again = () => void queryClient.invalidateQueries({ queryKey: ["cli-accounts"] });
  // An account is added where the CLI has none, then its own sign-in is started on this server.
  const signIn = useMutation({
    mutationFn: async () => {
      if (!cli || !account) return;
      if (!account.there) await api.addCliAccount(cli.id, account.name);
      await api.startAccountLogin(cli.id, account.name);
    },
    onSuccess: () => setSigning(true),
  });

  return (
    <div className="rounded-[22px] border border-base-content/[0.08] bg-base-100 p-6 sm:p-8 shadow-soft space-y-5" data-cli-step>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-semibold text-base-content/65 hover:text-base-content">
        <ArrowLeft size={14} /> Use an API key instead
      </button>

      <div>
        <h2 className="text-lg font-bold tracking-tight text-base-content">Use a subscription you already have</h2>
        <p className="text-base-content/65 text-sm mt-0.5">
          Your agent answers through a coding app that runs on this server, signed in with your own account. Pick the one you have a subscription for.
        </p>
      </div>

      <CliMemoryHint />

      {accounts.isPending ? (
        <p className="flex items-center gap-2 text-sm text-base-content/65"><Loader2 size={15} className="animate-spin" aria-hidden="true" /> Looking at what is on this server…</p>
      ) : null}
      <ErrorNote error={accounts.error} />

      <div className="grid gap-2" role="radiogroup" aria-label="The coding app your agent answers through">
        {offered.map((one) => {
          const stands = accountOf(one);
          return (
            <label key={one.id} className={`rounded-xl border p-3 cursor-pointer transition-colors ${picked === one.id ? "border-primary bg-primary/5" : "border-base-content/10"}`} data-cli-choice={one.id}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <input type="radio" className="radio radio-sm radio-primary" name="setup-cli" checked={picked === one.id} onChange={() => { setPicked(one.id); setSigning(false); }} />
                <span className="text-sm font-semibold">{one.name}</span>
                {one.maker ? <span className="text-base-content/65 text-xs">by {one.maker}</span> : null}
                <span className="ml-auto text-xs">
                  {stands.signedIn ? <span className="text-success">Signed in</span> : one.installed ? <span className="text-base-content/65">On this server</span> : <span className="text-base-content/65">Not on this server yet</span>}
                </span>
              </span>
              {one.loginNote ? <span className="mt-1 block pl-7 text-xs text-base-content/65">{one.loginNote}</span> : null}
            </label>
          );
        })}
      </div>

      {cli && account ? (
        <ol className="space-y-4">
          <li className="space-y-2" data-cli-install>
            <p className="text-sm font-semibold">1. {cli.name} on this server</p>
            {cli.installed ? (
              <p className="text-success flex items-center gap-1.5 text-xs"><CheckCircle2 size={14} aria-hidden="true" /> {cli.name} is here.</p>
            ) : (
              <p className="text-base-content/65 text-xs">It is not here yet. The server downloads and installs it; this takes a minute or two.</p>
            )}
            {/* The button, the job's line while it runs and how it went: until it is here. Kept on after that, the job's
                last line ("Sign in to it to use it") stood beside "Signed in." */}
            {cli.installed ? null : (
              <>
                <CliJob cli={cli.id} name={cli.name} offer={{ kind: "install" }} />
                <InstallLog cli={cli.id} />
              </>
            )}
          </li>
          <li className="space-y-2" data-cli-sign-in>
            <p className="text-sm font-semibold">2. Sign in with your account</p>
            {account.signedIn ? (
              <p className="text-success flex items-center gap-1.5 text-xs"><CheckCircle2 size={14} aria-hidden="true" /> Signed in.</p>
            ) : signing ? (
              <AccountSignIn cli={cli} account={account.name} admin onEnded={() => { setSigning(false); again(); }} />
            ) : (
              <>
                <p className="text-base-content/65 text-xs">{cli.name} gives you a link to open, on any device. Sign in there, and paste back the code it shows where it asks for one.</p>
                <button type="button" className="btn btn-primary btn-sm gap-1.5 rounded-xl" disabled={!cli.installed || signIn.isPending} onClick={() => signIn.mutate()}>
                  {signIn.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <LogIn size={14} aria-hidden="true" />} Sign in
                </button>
                {!cli.installed ? <p className="text-base-content/65 text-xs">Once it is installed.</p> : null}
              </>
            )}
            <ErrorNote error={signIn.error} />
          </li>
        </ol>
      ) : null}

      <button
        type="button"
        className="btn btn-primary btn-sm w-full rounded-xl font-semibold shadow-md active:scale-95 transition-all"
        disabled={!cli || !account?.signedIn}
        onClick={() => cli && account && onReady({ cli: cli.id, name: cli.name, account: account.name })}
      >
        {cli && account?.signedIn ? "Continue" : cli?.installed ? "Sign in to continue" : "Install and sign in to continue"}
      </button>
    </div>
  );
}

/**
 * What the installer printed, under one Details: opened by itself where the install did not finish, as the line above
 * it then says only that. The wizard said "did not finish" and nothing of why, on a machine that had no Node.js.
 */
function InstallLog({ cli }: { cli: string }) {
  const job = useCliJob(cli);
  if (!jobHasLog(job)) return null;
  return (
    <Details open={job?.phase === "failed"}>
      <CliJobLog job={job} />
    </Details>
  );
}

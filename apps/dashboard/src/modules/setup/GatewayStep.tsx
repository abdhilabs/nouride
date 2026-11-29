/**
 * A subscription used through the LLM gateway this build carries, in the setup: one of the two ways the subscription
 * step offers (`SubscriptionStep.tsx`), beside a coding CLI.
 *
 * What it saves is everything a key is a stand-in for: the person signs in to an account they already pay for, and the
 * daemon wires itself to the gateway with a key it mints and never shows (`SetupService.useBundledGateway`). Off,
 * the gateway is turned on first, by a button of its own, a few seconds with no restart: picking this way to read
 * about it turns nothing on.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Power } from "lucide-react";
import { api } from "@/commons/lib/api";
import { ConnectAccounts } from "./ConnectAccounts";
import { gatewayApi } from "./gateway-api";
import { ErrorNote } from "@/commons/components/ui/ui";

/** `on`: the gateway runs and serves its sign-in under `mount`; off, it is turned on here first. */
export function GatewayWay({ mount, on, onConnected }: { mount: string; on: boolean; onConnected: () => void }) {
  return on ? <SignIn mount={mount} onConnected={onConnected} /> : <TurnOn />;
}

function TurnOn() {
  const queryClient = useQueryClient();
  // The setup state read again, so the step finds the gateway running and draws its sign-in.
  const turnOn = useMutation({ mutationFn: () => api.switchLlmGateway(true), onSuccess: () => queryClient.invalidateQueries({ queryKey: ["setup"] }) });
  return (
    <div className="space-y-3" data-gateway-off>
      <p className="text-base-content/65 text-sm">Nougate is part of this Nouride and is off. Turning it on takes a few seconds, with no restart.</p>
      <button type="button" className="btn btn-primary btn-sm gap-1.5 rounded-xl" disabled={turnOn.isPending} aria-busy={turnOn.isPending} onClick={() => turnOn.mutate()}>
        {turnOn.isPending ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Power size={14} aria-hidden="true" />}
        {turnOn.isPending ? "Turning on Nougate…" : "Turn on Nougate"}
      </button>
      <ErrorNote error={turnOn.error} />
    </div>
  );
}

function SignIn({ mount, onConnected }: { mount: string; onConnected: () => void }) {
  const queryClient = useQueryClient();
  // The same key `ConnectAccounts` reads, so a finished sign-in there enables Continue here.
  const providers = useQuery({ queryKey: ["llm-gateway", "providers"], queryFn: gatewayApi(mount).providers });
  // Any provider with an account counts — a custom one added on the LLM Gateway page included.
  const signedIn = (providers.data ?? []).some((provider) => provider.accountCount > 0);

  const connect = useMutation({
    mutationFn: api.connectBundledGateway,
    onSuccess: async (result) => {
      // The agent step's picker, filled with what the signed-in accounts can serve.
      queryClient.setQueryData(["models"], result.models);
      await queryClient.invalidateQueries({ queryKey: ["setup"] });
      // Only now does the wizard go on: turned on, the gateway's profiles read as a provider before any account was in.
      onConnected();
    },
  });

  return (
    <div className="space-y-5" data-gateway-sign-in>
      <p className="text-base-content/65 text-sm">
        Nougate runs on this server and talks to the AI for your agents. Sign in to one account to start; you can add more
        accounts and see what they use later, on Nougate's own page.
      </p>

      <ConnectAccounts mount={mount} />

      {connect.isError && (
        <div className="alert alert-error bg-error/10 border border-error/30 text-error text-xs rounded-xl p-3 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{(connect.error as Error).message}</span>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary btn-sm w-full rounded-xl font-semibold shadow-md active:scale-95 transition-all"
        disabled={!signedIn || connect.isPending}
        onClick={() => connect.mutate()}
      >
        {connect.isPending && <Loader2 size={15} className="animate-spin" />}
        {signedIn ? "Continue" : "Sign in to an account to continue"}
      </button>
    </div>
  );
}

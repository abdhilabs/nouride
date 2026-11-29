/**
 * Where Nougate stands, said wherever a provider is picked for an agent. Its two providers are on the Models page
 * from the first day, and they are left out of every picker until Nougate can answer: off, or on with no account
 * signed in to it, it would be picked and answer nothing. Left out with no word, a picker was empty beside a Models
 * page that listed two providers, and "no provider" read as wrong.
 */

import { Link } from "@tanstack/react-router";

export type NougateStanding = "off" | "no-account";

/** Off or with no account, where a provider of Nougate's says so; null where it can answer or is not there. */
export function nougateStanding(providers: readonly { bundled?: "off" | "no-account" | "ready" }[]): NougateStanding | null {
  return providers.find((one) => one.bundled === "off" || one.bundled === "no-account")?.bundled as NougateStanding | undefined ?? null;
}

const WAY = { off: "Turn on Nougate", "no-account": "Sign in to Nougate" } as const;

/** The ways on from a place with no provider to pick: to Nougate where it stands in the way, and to the providers. */
export function ProviderWays({ standing }: { standing: NougateStanding | null }) {
  return (
    <div className="flex flex-wrap gap-2" data-provider-ways>
      {standing ? <Link to="/llm-gateway" className="btn btn-primary btn-sm rounded-xl">{WAY[standing]}</Link> : null}
      <Link to="/models" className={`btn btn-sm rounded-xl ${standing ? "" : "btn-primary"}`}>{standing ? "Add another provider" : "Add a model provider"}</Link>
    </div>
  );
}

/** Under a provider picker: why Nougate is not in it, with the way to put it there. Nothing where it is, or is not carried. */
export function NougateHidden({ providers }: { providers: readonly { bundled?: "off" | "no-account" | "ready" }[] }) {
  const standing = nougateStanding(providers);
  if (!standing) return null;
  return (
    <p className="text-base-content/65 text-xs" data-nougate-hidden={standing}>
      {standing === "off" ? "Nougate is not in this list: it is turned off." : "Nougate is not in this list: it is on, with no account signed in to it yet."}{" "}
      <Link to="/llm-gateway" className="link link-primary">{WAY[standing]}</Link>
    </p>
  );
}

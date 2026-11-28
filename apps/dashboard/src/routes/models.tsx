import { createFileRoute } from "@tanstack/react-router";
import ModelsPage from "@/modules/models/index.page";

/** A coding CLI's id, as a link names it: never anything else read from the address. */
const CLI_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface ModelsWhere {
  tab?: "clis";
  /** The coding CLI whose row is open. */
  cli?: string;
}

export const Route = createFileRoute("/models")({
  // `?tab=clis` opens on the coding CLIs, where the New Agent form sends a person to add an account, and `&cli=<id>` on
  // one of them. Both are kept in the address as the person moves, so a reload comes back to where they were.
  validateSearch: (search: Record<string, unknown>): ModelsWhere => {
    const cli = typeof search.cli === "string" && CLI_ID.test(search.cli) ? search.cli : undefined;
    return { ...(search.tab === "clis" || cli ? { tab: "clis" as const } : {}), ...(cli ? { cli } : {}) };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { tab, cli } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <ModelsPage tab={tab} cli={cli} onWhere={(where) => void navigate({ search: where, replace: true })} />;
}

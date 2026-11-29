import { createFileRoute } from "@tanstack/react-router";
import AgentListPage from "@/modules/agents/index.page";

export const Route = createFileRoute("/agents/")({
  component: RouteComponent,
  // An agent to open on arrival, by its id: where a chat's head leads.
  validateSearch: (search: Record<string, unknown>): { agent?: string } => (typeof search.agent === "string" && search.agent ? { agent: search.agent } : {}),
});

function RouteComponent() {
  const { agent } = Route.useSearch();
  return <AgentListPage {...(agent ? { asked: agent } : {})} />;
}

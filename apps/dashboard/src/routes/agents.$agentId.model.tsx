import { createFileRoute } from "@tanstack/react-router";
import AgentModelTab from "@/modules/agents/model-tab.page";

export const Route = createFileRoute("/agents/$agentId/model")({ component: RouteComponent });

function RouteComponent() {
  const { agentId } = Route.useParams();
  return <AgentModelTab agentId={agentId} />;
}

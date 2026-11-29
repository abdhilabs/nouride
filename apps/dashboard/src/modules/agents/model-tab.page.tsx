/**
 * An agent's Model tab: what answers it, with the way to change that, then its model's settings (`model.page.tsx`).
 * An agent a coding app answers has those settings under its Brain tab, which says what answers it itself.
 */

import { useQuery } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";
import { isAdmin, useMe } from "@/commons/lib/session";
import { AnsweredByCard } from "./components/AnsweredByCard";
import AgentModelPage from "./model.page";

export default function AgentModelTab({ agentId }: { agentId: string }) {
  const status = useQuery({ queryKey: ["status"], queryFn: api.status });
  const me = useMe();
  const agent = status.data?.agents.find((one) => one.id === agentId);
  return (
    <div className="space-y-6">
      {agent && !agent.external ? <AnsweredByCard agent={agent} admin={isAdmin(me.data ?? null)} /> : null}
      <AgentModelPage agentId={agentId} />
    </div>
  );
}

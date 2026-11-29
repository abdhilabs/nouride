/**
 * What an agent is called, changed on its Settings tab: one line, saved on a button, in force from the next message.
 * Its id is said under the field and is not a field: it is the agent's tag and its address, and it does not change.
 */

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";
import type { AgentSummary } from "@nouride/wire";
import { Card, ErrorNote } from "@/commons/components/ui/ui";
import { useSaved } from "@/commons/hooks/use-saved";

/** As the daemon holds it (`setup/identity-name.ts`). */
const NAME_MAX = 60;

export function AgentName({ agent, editable }: { agent: AgentSummary; editable: boolean }) {
  const queryClient = useQueryClient();
  const saved = useSaved();
  const current = agent.displayName ?? "";
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [current]);
  const value = draft ?? current;

  const save = useMutation({
    mutationFn: (name: string) => api.setAgentName(agent.id, name),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["status"] });
      saved(result, `Now called ${result.name}`, "In chats and here, from its next message.");
    },
  });

  return (
    <Card title="Name" description="What this agent is called, in chats and in the dashboard.">
      <ErrorNote error={save.error} />
      {editable ? (
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(value.trim());
          }}
        >
          <input
            id={`name-${agent.id}`}
            aria-label="Name"
            className="input w-full rounded-xl text-sm sm:w-80"
            value={value}
            maxLength={NAME_MAX}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={save.isPending || !value.trim() || value.trim() === current}>
            {save.isPending ? "Saving…" : "Save name"}
          </button>
        </form>
      ) : (
        <p className="text-sm">{current || agent.id}</p>
      )}
      <p className="text-base-content/65 mt-3 text-xs" data-agent-id-stays>
        Its tag stays <span className="font-mono">@{agent.id}</span>. That is its ID and it does not change.
      </p>
    </Card>
  );
}

/**
 * Why a server that is on is not connected, where a login would not fix it (issue #43): what the server answered, its
 * own code with it, or the secret or key it lacks. A login is said by `McpServerLogin`, never here.
 */
export function McpServerFailure({ agent, error }: { agent?: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p className="text-xs text-error [overflow-wrap:anywhere]">
      <span className="font-medium">{agent ? `Not connected for ${agent}: ` : "Not connected: "}</span>
      <span className="font-mono">{error}</span>
    </p>
  );
}

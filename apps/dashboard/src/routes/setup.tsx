import { createFileRoute } from "@tanstack/react-router";
import SetupPage, { type SetupPlace } from "@/modules/setup/index.page";

export const Route = createFileRoute("/setup")({
  component: RouteComponent,
  // Where the person is in the setup beyond what the server knows, so a reload comes back to it (`SetupPlace`).
  validateSearch: (search: Record<string, unknown>): SetupPlace => ({
    ...(search.via === "subscription" ? { via: "subscription" as const } : {}),
    ...(search.way === "cli" || search.way === "gateway" ? { way: search.way } : {}),
    ...(typeof search.app === "string" && search.app ? { app: search.app } : {}),
    ...(typeof search.account === "string" && search.account ? { account: search.account } : {}),
  }),
});

function RouteComponent() {
  return <SetupPage place={Route.useSearch()} />;
}

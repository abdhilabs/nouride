/**
 * A coding CLI account's sign-in while it runs: polled, shown as the CLI's own steps (`CliSignIn`), and said to its
 * caller when it ends, so the accounts are asked again. Shared by the Models page, where accounts are kept, and the
 * first-run setup, where a person with no API key signs in the one their first agent answers with.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api } from "@/commons/lib/api";
import { CliSignIn } from "@/commons/components/agents/CliSignIn";

export function AccountSignIn({ cli, account, admin, onEnded }: { cli: { id: string; name: string }; account: string; admin: boolean; onEnded: () => void }) {
  const queryClient = useQueryClient();
  const key = ["cli-account-login", cli.id, account];
  const login = useQuery({ queryKey: key, queryFn: () => api.accountLogin(cli.id, account), refetchInterval: (query) => (query.state.data?.login?.running === false ? false : 1_500) });
  const running = login.data?.login?.running ?? true;
  const was = useRef(running);
  useEffect(() => {
    if (was.current && !running) onEnded();
    was.current = running;
  }, [running, onEnded]);
  if (!login.data?.login) return null;
  return (
    <CliSignIn
      what={`account ${account}`}
      cliName={cli.name}
      admin={admin}
      login={login.data.login}
      answer={(text) => api.answerAccountLogin(cli.id, account, text)}
      stop={() => api.stopAccountLogin(cli.id, account)}
      onChanged={() => void queryClient.invalidateQueries({ queryKey: key })}
    />
  );
}

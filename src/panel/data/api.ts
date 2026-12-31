import { useCallback, useEffect, useState } from "react";
import { guildHeaders } from "./modules";

/** Calls the bot's panel API for the selected server; throws the bot's Lithuanian error text. */
export async function panelFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { ...init, headers: guildHeaders(), credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Botas nepasiekiamas.");
  return data as T;
}

export type GuildInfo = {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
  createdAt: number;
  channels: { id: string; name: string; type: "text" | "announcement" | "category" }[];
  roles: { id: string; name: string }[];
  stats: { openTickets: number; totalTickets: number; rankedMembers: number };
};

/** Live server data (channels, roles, counts); null while loading or when the bot is down. */
export function useGuildInfo() {
  const [info, setInfo] = useState<GuildInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(
    () => panelFetch<GuildInfo>("/api/guild").then(setInfo, (e: Error) => setError(e.message)),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { info, error, reload };
}

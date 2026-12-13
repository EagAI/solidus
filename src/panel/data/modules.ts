export type PanelModules = {
  entrance: { enabled: boolean; style: "banner" | "card"; channelId: string };
  goodbye: { enabled: boolean; channelId: string; message: string };
  autorole: { enabled: boolean; roleId: string };
  levels: { enabled: boolean; backgroundUrl: string; channelId: string };
  leaderboard: { enabled: boolean; accent: string };
  parukom: { enabled: boolean; xp: number; roleId: string };
  slap: { enabled: boolean; gifUrl: string; timeoutMin: number; xpPenalty: number };
  tickets: {
    enabled: boolean;
    categoryId: string;
    panelChannelId: string;
    staffRoleIds: string;
    title: string;
    description: string;
    subcategories: { id: string; name: string }[];
  };
  verify: { enabled: boolean; channelId: string; roleId: string };
  roleMemory: { enabled: boolean };
  messageLogs: { enabled: boolean; channelId: string };
  moderation: {
    modRoleIds: string;
    adminChannelId: string;
    antiInvite: boolean;
    antiScam: boolean;
    scamChannelIds: string;
    mediaChannelIds: string;
  };
  voice: { enabled: boolean; categoryId: string };
  youtube: { enabled: boolean; channel: string; announceChannelId: string };
  giveaway: { channelId: string };
  catalog: { enabled: boolean; description: string; category: string; inviteUrl: string };
  extras: { hitcar: boolean; jail: boolean; economy: boolean };
};

export const DEFAULT_MODULES: PanelModules = {
  entrance: { enabled: true, style: "banner", channelId: "" },
  goodbye: { enabled: false, channelId: "", message: "Viso gero, {user}." },
  autorole: { enabled: true, roleId: "" },
  levels: { enabled: true, backgroundUrl: "", channelId: "" },
  leaderboard: { enabled: true, accent: "#f26522" },
  parukom: { enabled: true, xp: 35, roleId: "" },
  slap: {
    enabled: false,
    gifUrl: "https://klipy.com/gifs/slap-13622",
    timeoutMin: 5,
    xpPenalty: 1000,
  },
  tickets: {
    enabled: true,
    categoryId: "",
    panelChannelId: "",
    staffRoleIds: "",
    title: "Pagalba",
    description:
      'Jeigu turite klausimų ar norite kažką pranešti, paspauskite „Atidaryti ticket".',
    subcategories: [
      { id: "help", name: "Pagalba" },
      { id: "report", name: "Pranešimas" },
      { id: "question", name: "Klausimas" },
    ],
  },
  verify: { enabled: false, channelId: "", roleId: "" },
  roleMemory: { enabled: false },
  messageLogs: { enabled: false, channelId: "" },
  moderation: {
    modRoleIds: "",
    adminChannelId: "",
    antiInvite: false,
    antiScam: false,
    scamChannelIds: "",
    mediaChannelIds: "",
  },
  voice: { enabled: false, categoryId: "" },
  youtube: { enabled: false, channel: "", announceChannelId: "" },
  giveaway: { channelId: "" },
  catalog: { enabled: false, description: "", category: "", inviteUrl: "" },
  extras: { hitcar: false, jail: false, economy: false },
};

const KEY = "solidus-panel-modules";
export const GUILD_KEY = "solidus-guild-id";

export function selectedGuildId() {
  return localStorage.getItem(GUILD_KEY) || "";
}

export function guildHeaders(): HeadersInit {
  const guildId = selectedGuildId();
  return guildId
    ? { "Content-Type": "application/json", "X-Guild-Id": guildId }
    : { "Content-Type": "application/json" };
}

function merge(raw: Partial<PanelModules> | null): PanelModules {
  const base = structuredClone(DEFAULT_MODULES);
  if (!raw) return base;
  (Object.keys(base) as (keyof PanelModules)[]).forEach((key) => {
    const value = raw[key];
    if (value && typeof value === "object") Object.assign(base[key], value);
  });
  return base;
}

export async function loadPanelModules(): Promise<PanelModules> {
  try {
    const res = await fetch("/api/modules", { headers: guildHeaders(), credentials: "include" });
    if (res.ok) return merge(await res.json());
  } catch {
    /* bot API offline */
  }
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return merge(JSON.parse(stored));
  } catch {
    /* ignore */
  }
  return structuredClone(DEFAULT_MODULES);
}

export async function savePanelModules(next: PanelModules): Promise<void> {
  localStorage.setItem(KEY, JSON.stringify(next));
  await fetch("/api/modules", {
    method: "PUT",
    headers: guildHeaders(),
    credentials: "include",
    body: JSON.stringify(next),
  }).catch(() => undefined);
}

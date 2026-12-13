export type PanelNavItem = {
  label: string;
  to: string;
  end?: boolean;
  children?: PanelNavItem[];
};

export type PanelNavGroup = {
  id: string;
  label?: string;
  /** Features the bot doesn't have yet: listed as plain text, not links. */
  soon?: boolean;
  items: PanelNavItem[];
};

export const PANEL_NAV: PanelNavGroup[] = [
  {
    id: "home",
    items: [{ label: "Apžvalga", to: "/panel/valdymas" }],
  },
  {
    id: "nariai",
    label: "Nariai",
    items: [
      { label: "Pasisveikinimas", to: "/panel/nariai/entrance" },
      { label: "Atsisveikinimas", to: "/panel/nariai/goodbye" },
      { label: "Auto-rolė", to: "/panel/nariai/autorole" },
      { label: "Lygiai ir XP", to: "/panel/lygiai" },
    ],
  },
  {
    id: "bendruomene",
    label: "Bendruomenė",
    items: [
      {
        label: "Tiketai",
        to: "/panel/tiketai",
        children: [
          { label: "Tiketų sąrašas", to: "/panel/tiketai/istorija" },
          { label: "Nustatymai", to: "/panel/tiketai/nustatymai" },
        ],
      },
      { label: "Giveaway", to: "/panel/giveaway" },
      { label: "Rolės", to: "/panel/roles" },
    ],
  },
  {
    id: "moderavimas",
    label: "Moderavimas",
    items: [{ label: "Bylos ir įspėjimai", to: "/panel/ispejimai" }],
  },
  {
    id: "nustatymai",
    label: "Serveris",
    items: [{ label: "Moduliai ir kanalai", to: "/panel/nustatymai" }],
  },
  {
    id: "netrukus",
    label: "Netrukus",
    soon: true,
    items: [
      { label: "Filtrai", to: "/panel/filtrai" },
      { label: "Juodasis sąrašas", to: "/panel/blacklist" },
      { label: "Anti-raid", to: "/panel/anti-raid" },
      { label: "Logai", to: "/panel/logai" },
      { label: "Valiuta", to: "/panel/valiuta" },
      { label: "Parduotuvė", to: "/panel/parduotuve" },
      { label: "Apklausos", to: "/panel/apklausos" },
      { label: "Balso kanalai", to: "/panel/voice" },
      { label: "Komandos", to: "/panel/komandos" },
      { label: "Embed", to: "/panel/embed" },
      { label: "Extras", to: "/panel/extras" },
    ],
  },
];

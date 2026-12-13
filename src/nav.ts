export type NavItem = {
  label: string;
  to: string;
  end?: boolean;
};

/** Primary site navigation */
export const SITE_NAV: NavItem[] = [
  { label: "Pagrindinis", to: "/", end: true },
  { label: "Atrask serverius", to: "/serveriai" },
  { label: "Atnaujinimai", to: "/atnaujinimai" },
  { label: "Dokumentacija", to: "/dokumentacija" },
  { label: "DUK", to: "/duk" },
  { label: "Statusas", to: "/uptime" },
];

export type FooterGroup = { title: string; links: NavItem[] };

/** Footer: everything reachable, grouped the way people look for it. */
export const FOOTER_GROUPS: FooterGroup[] = [
  {
    title: "Solidus",
    links: [
      { label: "Funkcijos", to: "/#funkcijos" },
      { label: "Valdymo panelė", to: "/panel" },
      { label: "Atrask serverius", to: "/serveriai" },
      { label: "Atnaujinimai", to: "/atnaujinimai" },
    ],
  },
  {
    title: "Pagalba",
    links: [
      { label: "Dokumentacija", to: "/dokumentacija" },
      { label: "DUK", to: "/duk" },
      { label: "Sistemos statusas", to: "/uptime" },
      { label: "Kontaktai", to: "/kontaktai" },
      { label: "Pranešti apie klaidą", to: "/kontaktai#pranesimas" },
    ],
  },
  {
    title: "Teisinė info",
    links: [
      { label: "Naudojimo sąlygos", to: "/salygos" },
      { label: "Privatumo politika", to: "/salygos#privatumas" },
      { label: "Slapukų politika", to: "/salygos#slapukai" },
    ],
  },
];

/**
 * Contact channels. Leave a URL empty and that channel is hidden everywhere
 * (footer + Pagalba page) instead of showing a dead link.
 */
export const CONTACTS = {
  discord: "https://discord.gg/4KmNS2vCAB",
  whatsapp: "",
  email: "support@solidus.bot",
} as const;

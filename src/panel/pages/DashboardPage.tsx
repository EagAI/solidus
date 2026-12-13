import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PanelCard, PanelPageHeader } from "../components/ui";
import { useGuildInfo } from "../data/api";
import { loadPanelModules, type PanelModules } from "../data/modules";
import "./DashboardPage.css";

/** Module switches the bot really reads, with the page where each one is set up. */
const MODULES: { label: string; to: string; on: (m: PanelModules) => boolean }[] = [
  { label: "Pasisveikinimas", to: "/panel/nariai/entrance", on: (m) => m.entrance.enabled },
  { label: "Atsisveikinimas", to: "/panel/nariai/goodbye", on: (m) => m.goodbye.enabled },
  { label: "Auto-rolė", to: "/panel/nariai/autorole", on: (m) => m.autorole.enabled },
  { label: "Lygiai ir XP", to: "/panel/lygiai", on: (m) => m.levels.enabled },
  { label: "Tiketai", to: "/panel/tiketai/nustatymai", on: (m) => m.tickets.enabled },
  { label: "Patvirtinimas", to: "/panel/nustatymai", on: (m) => m.verify.enabled },
  { label: "Rolių atmintis", to: "/panel/nustatymai", on: (m) => m.roleMemory.enabled },
  { label: "Žinučių logai", to: "/panel/nustatymai", on: (m) => m.messageLogs.enabled },
  { label: "Anti-invite", to: "/panel/nustatymai", on: (m) => m.moderation.antiInvite },
  { label: "Anti-scam", to: "/panel/nustatymai", on: (m) => m.moderation.antiScam },
  { label: "Balso kanalai", to: "/panel/nustatymai", on: (m) => m.voice.enabled },
  { label: "YouTube pranešimai", to: "/panel/nustatymai", on: (m) => m.youtube.enabled },
];

const nf = new Intl.NumberFormat("lt-LT");

export default function DashboardPage() {
  const { info, error } = useGuildInfo();
  const [modules, setModules] = useState<PanelModules | null>(null);
  const [bot, setBot] = useState<{ online: boolean; tag: string | null } | null>(null);

  useEffect(() => {
    loadPanelModules().then(setModules);
    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then(setBot, () => setBot(null));
  }, []);

  const stats = info
    ? [
        ["Nariai", info.memberCount],
        ["Atviri tiketai", info.stats.openTickets],
        ["Tiketų iš viso", info.stats.totalTickets],
        ["Nariai su XP", info.stats.rankedMembers],
      ]
    : [];

  return (
    <div className="panel-page dash">
      <PanelPageHeader
        title="Apžvalga"
        lead={info ? info.name : error ?? "Kraunama…"}
      />

      {stats.length ? (
        <div className="dash__stats">
          {stats.map(([label, value]) => (
            <article key={label} className="dash__stat">
              <p className="dash__stat-label">{label}</p>
              <p className="dash__stat-value">{nf.format(Number(value))}</p>
            </article>
          ))}
        </div>
      ) : null}

      <div className="dash__mid">
        <PanelCard title="Moduliai">
          {modules ? (
            <ul className="dash__modules">
              {MODULES.map((mod) => {
                const on = mod.on(modules);
                return (
                  <li key={mod.label}>
                    <Link to={mod.to}>{mod.label}</Link>
                    <span className={`panel-badge${on ? " is-on" : ""}`}>
                      {on ? "Įjungta" : "Išjungta"}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </PanelCard>

        <PanelCard title="Serveris">
          <dl className="dash__server">
            <div>
              <dt>Botas</dt>
              <dd>{bot?.online ? `Prisijungęs (${bot.tag})` : "Nepasiekiamas"}</dd>
            </div>
            {info ? (
              <div>
                <dt>Sukurtas</dt>
                <dd>{new Date(info.createdAt).toLocaleDateString("lt-LT")}</dd>
              </div>
            ) : null}
            {info ? (
              <div>
                <dt>Kanalai / rolės</dt>
                <dd>
                  {info.channels.filter((c) => c.type === "text").length} / {info.roles.length}
                </dd>
              </div>
            ) : null}
          </dl>
        </PanelCard>
      </div>
    </div>
  );
}

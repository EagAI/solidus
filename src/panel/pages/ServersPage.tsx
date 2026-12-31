import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { discordIcon, robot } from "../../assets";
import { GUILD_KEY } from "../data/modules";
import { initials, usePanelSession, type PanelGuild } from "../session";
import "./ServersPage.css";

function GuildIcon({ guild }: { guild: PanelGuild }) {
  return guild.icon ? (
    <img className="servers__icon" src={guild.icon} alt="" />
  ) : (
    <span className="servers__icon servers__icon--text">{initials(guild.name)}</span>
  );
}

function GuildCard({
  guild,
  onManage,
  onInvite,
}: {
  guild: PanelGuild;
  onManage: (g: PanelGuild) => void;
  onInvite: (g: PanelGuild) => void;
}) {
  const kind = guild.canManage ? (guild.botIn ? "manage" : "invite") : "member";

  return (
    <article className={`servers__card servers__card--${kind}`}>
      <div className="servers__banner" aria-hidden="true">
        {guild.icon ? <img src={guild.icon} alt="" /> : null}
      </div>
      <GuildIcon guild={guild} />
      <div className="servers__meta">
        <strong title={guild.name}>{guild.name}</strong>
        <span>
          {guild.owner ? "Savininkas" : guild.canManage ? "Administratorius" : "Narys"}
          {guild.botIn ? <em className="servers__badge">Solidus</em> : null}
        </span>
      </div>

      {kind === "manage" ? (
        <button
          type="button"
          className="panel-btn panel-btn--primary servers__action"
          onClick={() => onManage(guild)}
        >
          Valdyti
        </button>
      ) : kind === "invite" ? (
        <button
          type="button"
          className="panel-btn panel-btn--ghost servers__action"
          onClick={() => onInvite(guild)}
        >
          Pakviesti
        </button>
      ) : (
        <span className="servers__note">
          {guild.botIn ? "Solidus veikia" : "Reikia admin teisių"}
        </span>
      )}
    </article>
  );
}

export default function ServersPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { session, refresh } = usePanelSession();
  const [query, setQuery] = useState("");
  const loginFailed = params.get("login") === "failed";
  const [inviting, setInviting] = useState<{ popup: Window; guildId: string } | null>(null);
  const invited =
    session.status === "ready" &&
    session.guilds.some((g) => g.id === inviting?.guildId && g.botIn);

  // Discord does not report back, so ask the bot while the invite window is open.
  useEffect(() => {
    if (!inviting) return;
    if (invited) {
      inviting.popup.close();
      manage(inviting.guildId);
      return;
    }
    const timer = window.setInterval(() => {
      if (inviting.popup.closed) setInviting(null);
      else void refresh();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [inviting, invited, refresh]);

  // After the invite window is closed by hand, pick up the newly joined server.
  useEffect(() => {
    let last = 0;
    const onFocus = () => {
      if (Date.now() - last < 10_000) return;
      last = Date.now();
      void refresh(true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  function manage(guildId: string) {
    localStorage.setItem(GUILD_KEY, guildId);
    navigate("/panel/valdymas");
  }

  function invite(guild: PanelGuild) {
    const popup = window.open(
      `/api/invite?guildId=${encodeURIComponent(guild.id)}`,
      "solidus-invite",
      "width=520,height=780",
    );
    if (popup) setInviting({ popup, guildId: guild.id });
  }

  if (session.status === "loading") {
    return (
      <div className="servers">
        <div className="servers__grid">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="servers__card servers__card--skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (session.status === "offline" || session.status === "guest") {
    const offline = session.status === "offline";
    return (
      <div className="servers servers--center">
        <div className="servers__login">
          <img className="servers__login-robot" src={robot} alt="" />
          <h1>{offline ? "Botas šiuo metu neveikia" : "Prisijunk prie Solidus panelės"}</h1>
          <p>
            {offline
              ? "Panelė negauna atsakymo iš Solidus boto. Pabandyk po minutės."
              : "Prisijunk su Discord – parodysim visus tavo serverius ir tuos, kuriuose gali valdyti Solidus."}
          </p>
          {loginFailed && !offline ? (
            <p className="servers__error" role="alert">
              Prisijungti nepavyko. Bandyk dar kartą.
            </p>
          ) : null}
          {offline ? (
            <button type="button" className="panel-btn panel-btn--ghost" onClick={() => void refresh()}>
              Bandyti dar kartą
            </button>
          ) : (
            <a className="panel-btn panel-btn--primary servers__discord" href="/api/auth/login">
              <img src={discordIcon} alt="" width={20} height={15} />
              Prisijungti su Discord
            </a>
          )}
          {offline ? null : <p>Prisijungus tavo paskyra bus pridėta ir į Solidus Discord serverį.</p>}
        </div>
      </div>
    );
  }

  const { user, guilds } = session;
  const q = query.trim().toLowerCase();
  // Manageable first (bot already in before bot missing), then everyone else; names A–Z inside.
  const rank = (g: PanelGuild) => (g.canManage ? (g.botIn ? 0 : 1) : 2);
  const list = guilds
    .filter((g) => !q || g.name.toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "lt"));
  const manageable = guilds.some((g) => g.canManage);

  return (
    <div className="servers">
      <header className="servers__head">
        <div>
          <h1>Sveikas, {user.globalName}</h1>
          <p>Pasirink serverį, kurį nori valdyti, arba pakviesk Solidus į naują.</p>
        </div>
        <button
          type="button"
          className="panel-btn panel-btn--ghost"
          onClick={() => {
            if (loginFailed) setParams({});
            void refresh(true);
          }}
        >
          Atnaujinti sąrašą
        </button>
      </header>

      {!manageable ? (
        <p className="servers__empty">
          Neturi serverio, kuriame turėtum „Administrator“ ar „Manage Server“ teisę.
          Susikurk serverį Discord'e ir paspausk „Atnaujinti sąrašą“.
        </p>
      ) : null}

      <input
        type="search"
        className="panel-input servers__search"
        placeholder={`Ieškoti tarp ${guilds.length} serverių`}
        aria-label="Ieškoti serverio"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {list.length ? (
        <div className="servers__grid">
          {list.map((g) => (
            <GuildCard key={g.id} guild={g} onManage={(g) => manage(g.id)} onInvite={invite} />
          ))}
        </div>
      ) : (
        <p className="servers__empty">Serverių pagal „{query.trim()}“ nerasta.</p>
      )}
    </div>
  );
}

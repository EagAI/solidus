import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./DiscoverPage.css";

/** Shape of GET /api/catalog (Bot/solidus/src/modules/api.js → catalogServers). */
type CatalogServer = {
  id: string;
  name: string;
  icon: string | null;
  members: number;
  description: string;
  category: string;
  inviteUrl: string;
};

/** 1 narys, 2 nariai, 10 narių, 21 narys. */
function membersLabel(n: number) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return `${n} narys`;
  const teen = lastTwo >= 11 && lastTwo <= 19;
  if (last >= 2 && !teen) return `${n} nariai`;
  return `${n} narių`;
}

export default function DiscoverPage() {
  const [servers, setServers] = useState<CatalogServer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/catalog")
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data: { servers: CatalogServer[] }) => setServers(data.servers ?? []))
      .catch(() => setFailed(true));
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!servers || !q) return servers ?? [];
    return servers.filter((s) =>
      [s.name, s.description, s.category].some((text) => text.toLowerCase().includes(q)),
    );
  }, [servers, query]);

  return (
    <div className="discover">
      <SiteHeader />

      <main className="discover__shell">
        <header className="discover__hero">
          <p className="discover__kicker">Katalogas</p>
          <h1>Atrask serverius</h1>
          <p className="discover__lead">
            Lietuviški Discord serveriai, kuriuose veikia Solidus. Serveris čia rodomas tik tada,
            kai jo administratorius tai įjungia valdymo panelėje.
          </p>
        </header>

        {servers && servers.length > 0 ? (
          <input
            className="discover__search"
            type="search"
            placeholder="Ieškoti pagal pavadinimą, kategoriją ar aprašymą"
            aria-label="Ieškoti serverių"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : null}

        {failed ? (
          <p className="discover__note">
            Nepavyko įkelti katalogo: botas šiuo metu nepasiekiamas. Pabandyk po minutės.
          </p>
        ) : servers === null ? (
          <p className="discover__note">Kraunama…</p>
        ) : servers.length === 0 ? (
          <div className="discover__empty">
            <h2>Kataloge dar nėra serverių</h2>
            <p>
              Būk pirmas: valdymo panelėje atidaryk <strong>Nustatymai → Serveris</strong> ir įjunk
              „Serverių katalogas“.
            </p>
            <Link to="/panel/nustatymai" className="btn btn--primary">
              Pridėti savo serverį
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <p className="discover__note">Nieko nerasta pagal „{query}“.</p>
        ) : (
          <ul className="discover__grid">
            {shown.map((server) => (
              <li key={server.id} className="discover__card">
                <div className="discover__top">
                  {server.icon ? (
                    <img className="discover__icon" src={server.icon} alt="" loading="lazy" />
                  ) : (
                    <span className="discover__icon discover__icon--letter" aria-hidden="true">
                      {server.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="discover__meta">
                    <h2>{server.name}</h2>
                    <span>
                      {membersLabel(server.members)}
                      {server.category ? ` · ${server.category}` : ""}
                    </span>
                  </div>
                </div>
                {server.description ? <p className="discover__desc">{server.description}</p> : null}
                <a
                  className="btn btn--line discover__join"
                  href={server.inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Prisijungti
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

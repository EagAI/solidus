import { useEffect, useState } from "react";
import { PanelCard, PanelPageHeader } from "../components/ui";
import { panelFetch } from "../data/api";

type ModCase = {
  id: number;
  userId: string;
  userName: string;
  modName: string;
  action: "warn" | "timeout" | "kick" | "ban";
  reason: string;
  durationMs: number | null;
  createdAt: number;
};

const FILTERS = [
  ["", "Visi"],
  ["warn", "Įspėjimai"],
  ["timeout", "Laiko limitai"],
  ["kick", "Išmetimai"],
  ["ban", "Banai"],
] as const;

const LABEL: Record<ModCase["action"], string> = {
  warn: "Įspėjimas",
  timeout: "Laiko limitas",
  kick: "Išmetimas",
  ban: "Banas",
};

function duration(ms: number) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min.`;
  if (min < 1440) return `${Math.round(min / 60)} val.`;
  return `${Math.round(min / 1440)} d.`;
}

export default function ModerationPage() {
  const [action, setAction] = useState<string>("");
  const [query, setQuery] = useState("");
  const [cases, setCases] = useState<ModCase[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    panelFetch<{ cases: ModCase[] }>(`/api/cases${action ? `?action=${action}` : ""}`).then(
      (data) => {
        setError(null);
        setCases(data.cases);
      },
      (e: Error) => setError(e.message),
    );
  }, [action, reload]);

  async function removeWarn(c: ModCase) {
    if (!window.confirm(`Pašalinti įspėjimą #${c.id} (${c.userName})?`)) return;
    try {
      await panelFetch(`/api/cases/${c.id}`, { method: "DELETE" });
    } catch (e) {
      setError((e as Error).message);
    }
    setReload((n) => n + 1);
  }

  const q = query.trim().toLowerCase();
  const shown = (cases ?? []).filter(
    (c) => !q || c.userName.toLowerCase().includes(q) || c.userId.includes(q),
  );

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Moderavimas"
        lead="Visi įspėjimai, laiko limitai, išmetimai ir banai, padaryti su /admin komandomis. Įspėti narį: /admin warn, nario istorija: /admin bylos."
      />

      <PanelCard>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
          {FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`panel-btn ${action === id ? "panel-btn--primary" : "panel-btn--ghost"}`}
              aria-pressed={action === id}
              onClick={() => setAction(id)}
            >
              {label}
            </button>
          ))}
          <input
            className="panel-input"
            style={{ marginLeft: "auto", maxWidth: 260 }}
            type="search"
            placeholder="Ieškoti nario…"
            aria-label="Ieškoti nario"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {error ? <p className="panel-empty">{error}</p> : null}
        {cases && !shown.length ? (
          <p className="panel-empty">{q ? "Nieko nerasta." : "Įrašų dar nėra."}</p>
        ) : null}
        {shown.length ? (
          <div className="panel-table-wrap">
            <table className="panel-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Narys</th>
                  <th>Veiksmas</th>
                  <th>Priežastis</th>
                  <th>Moderatorius</th>
                  <th>Data</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    <td>{c.id}</td>
                    <td title={c.userId}>{c.userName}</td>
                    <td>
                      <span className={`panel-badge${c.action === "warn" ? " is-on" : ""}`}>
                        {LABEL[c.action] ?? c.action}
                      </span>
                      {c.durationMs ? ` ${duration(c.durationMs)}` : ""}
                    </td>
                    <td>{c.reason || "—"}</td>
                    <td>{c.modName}</td>
                    <td>{new Date(c.createdAt).toLocaleString("lt-LT", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>
                      {c.action === "warn" ? (
                        <button type="button" className="panel-btn panel-btn--ghost" onClick={() => removeWarn(c)}>
                          Pašalinti
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </PanelCard>
    </div>
  );
}

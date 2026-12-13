import { useEffect, useState } from "react";
import { PanelCard, PanelPageHeader } from "../components/ui";
import { panelFetch } from "../data/api";
import "./LevelsPage.css";
import LevelsLook from "./LevelsLook";

type Ranked = { userId: string; name: string; xp: number; level: number; totalMessages: number };

export default function LevelsPage() {
  const [users, setUsers] = useState<Ranked[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    panelFetch<{ users: Ranked[] }>("/api/leaderboard").then(
      (data) => setUsers(data.users),
      (e: Error) => setError(e.message),
    );
  }, []);

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Lygiai ir XP"
        lead="Lygio kortelės išvaizda, pranešimai apie naują lygį ir serverio lyderių lenta."
      />

      <LevelsLook />

      <PanelCard title="Lyderių lenta">
        {error ? <p className="levels__lead">{error}</p> : null}
        {users && !users.length ? (
          <p className="levels__lead">Dar niekas neuždirbo XP šiame serveryje.</p>
        ) : null}
        {users?.length ? (
          <div className="panel-table-wrap">
            <table className="panel-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Narys</th>
                  <th>Lygis</th>
                  <th>XP</th>
                  <th>Žinutės</th>
                </tr>
              </thead>
              <tbody>
                {users.map((row, i) => (
                  <tr key={row.userId}>
                    <td>{i + 1}</td>
                    <td>{row.name}</td>
                    <td>
                      <span className="levels__lvl">L{row.level}</span>
                    </td>
                    <td>{row.xp.toLocaleString("lt-LT")}</td>
                    <td>{row.totalMessages.toLocaleString("lt-LT")}</td>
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

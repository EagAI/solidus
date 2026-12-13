import { useEffect, useState } from "react";
import { PanelCard, PanelPageHeader } from "../components/ui";
import { panelFetch } from "../data/api";

type Giveaway = {
  id: string;
  title: string;
  channelName: string;
  winnerCount: number;
  endsAt: number;
  ended: boolean;
  entries: number;
};

export default function GiveawayPage() {
  const [items, setItems] = useState<Giveaway[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    panelFetch<{ giveaways: Giveaway[] }>("/api/giveaways").then(
      (data) => setItems(data.giveaways),
      (e: Error) => setError(e.message),
    );
  }, []);

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Giveaway"
        lead="Naują giveaway sukurk Discord'e komanda /giveaway. Čia matosi visi šio serverio giveaway."
      />

      <PanelCard>
        {error ? <p className="panel-empty">{error}</p> : null}
        {items && !items.length ? <p className="panel-empty">Giveaway dar nebuvo.</p> : null}
        {items?.length ? (
          <div className="panel-table-wrap">
            <table className="panel-table">
              <thead>
                <tr>
                  <th>Prizas</th>
                  <th>Kanalas</th>
                  <th>Dalyviai</th>
                  <th>Laimėtojai</th>
                  <th>Pabaiga</th>
                  <th>Būsena</th>
                </tr>
              </thead>
              <tbody>
                {items.map((g) => (
                  <tr key={g.id}>
                    <td>{g.title}</td>
                    <td>#{g.channelName}</td>
                    <td>{g.entries}</td>
                    <td>{g.winnerCount}</td>
                    <td>{new Date(g.endsAt).toLocaleString("lt-LT", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>
                      <span className={`panel-badge${g.ended ? "" : " is-on"}`}>
                        {g.ended ? "Baigtas" : "Vyksta"}
                      </span>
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

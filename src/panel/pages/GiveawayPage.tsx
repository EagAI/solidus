import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GuildPicker } from "../components/GuildPicker";
import { PanelCard, PanelPageHeader, PanelSelect, PanelToast } from "../components/ui";
import { panelFetch, useGuildInfo } from "../data/api";
import { loadPanelModules, savePanelModules, type PanelModules } from "../data/modules";
import "./GiveawayPage.css";

type Giveaway = {
  id: string;
  title: string;
  reward: string;
  channelName: string;
  winnerCount: number;
  endsAt: number;
  ended: boolean;
  entries: number;
  requiredRole: string | null;
  requiredLevel: number | null;
  /** In draw order; a replacement follows the winner it replaced. */
  winners: { userId: string; name: string; rerolled: boolean }[];
  messageUrl: string;
};

/** Value for a datetime-local input, in the browser's time zone. */
function localInput(ms: number) {
  return new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function emptyForm(channelId = "") {
  return {
    title: "",
    reward: "",
    description: "",
    imageUrl: "",
    winnerCount: "1",
    endsAt: localInput(Date.now() + 24 * 3_600_000),
    channelId,
    requiredRoleId: "",
    requiredLevel: "",
    ping: "everyone",
  };
}

export default function GiveawayPage() {
  const guild = useGuildInfo();
  const [items, setItems] = useState<Giveaway[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modules, setModules] = useState<PanelModules | null>(null);

  const load = useCallback(
    () =>
      panelFetch<{ giveaways: Giveaway[] }>("/api/giveaways").then(
        (data) => {
          setItems(data.giveaways);
          setError(null);
        },
        (e: Error) => setError(e.message),
      ),
    [],
  );

  useEffect(() => {
    void load();
    void loadPanelModules().then((m) => {
      setModules(m);
      setForm((prev) => ({ ...prev, channelId: prev.channelId || m.giveaway.channelId }));
    });
  }, [load]);

  function patch(partial: Partial<typeof form>) {
    setForm((prev) => ({ ...prev, ...partial }));
  }

  /** Runs a request, shows how it went and tells whether it worked. */
  async function run(request: Promise<unknown>, done: string) {
    setBusy(true);
    let ok = true;
    try {
      await request;
      setToast(done);
    } catch (e) {
      ok = false;
      setToast((e as Error).message);
    }
    await load();
    setBusy(false);
    window.setTimeout(() => setToast(null), 2600);
    return ok;
  }

  function post(path: string, body: object, done: string) {
    return run(panelFetch(path, { method: "POST", body: JSON.stringify(body) }), done);
  }

  async function savePrizeCategory(prizeCategoryId: string) {
    if (!modules) return;
    const next = { ...modules, giveaway: { ...modules.giveaway, prizeCategoryId } };
    if (await run(savePanelModules(next), "Išsaugota")) setModules(next);
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const body = {
      ...form,
      winnerCount: Number(form.winnerCount),
      endsAt: new Date(form.endsAt).getTime(),
    };
    if (await post("/api/giveaways", body, "Giveaway paskelbtas")) {
      setForm(emptyForm(form.channelId));
      setFormOpen(false);
    }
  }

  function end(g: Giveaway) {
    if (!window.confirm(`Baigti „${g.title}“ dabar? Botas iškart išrinks ir paskelbs laimėtojus.`)) return;
    void post(`/api/giveaways/${g.id}/end`, {}, "Giveaway baigtas");
  }

  function reroll(g: Giveaway, winner: Giveaway["winners"][number]) {
    if (!window.confirm(`Pakeisti laimėtoją ${winner.name}? Botas išrinks ir paskelbs naują, kiti laimėtojai lieka.`)) return;
    void post(`/api/giveaways/${g.id}/reroll`, { userId: winner.userId }, "Laimėtojas pakeistas");
  }

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Giveaway"
        lead="Sukurk giveaway čia arba Discord'e komanda /giveaway create. Pasibaigus botas pats paskelbia laimėtojus."
      />

      {formOpen ? (
        <PanelCard title="Naujas giveaway">
          <form className="panel-form" onSubmit={(e) => void create(e)}>
            <div className="panel-grid-2">
              <div className="panel-field">
                <label htmlFor="gw-title">Pavadinimas</label>
                <input
                  id="gw-title"
                  className="panel-input"
                  required
                  maxLength={240}
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-reward">Dovana</label>
                <input
                  id="gw-reward"
                  className="panel-input"
                  required
                  maxLength={1000}
                  value={form.reward}
                  onChange={(e) => patch({ reward: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-ends">Pabaiga</label>
                <input
                  id="gw-ends"
                  className="panel-input"
                  type="datetime-local"
                  required
                  min={localInput(Date.now())}
                  value={form.endsAt}
                  onChange={(e) => patch({ endsAt: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-winners">Laimėtojų skaičius (1–20)</label>
                <input
                  id="gw-winners"
                  className="panel-input"
                  type="number"
                  required
                  min={1}
                  max={20}
                  value={form.winnerCount}
                  onChange={(e) => patch({ winnerCount: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-channel">Kanalas</label>
                <GuildPicker
                  id="gw-channel"
                  guild={guild}
                  kind="channel"
                  label="Kanalas"
                  value={form.channelId}
                  onChange={(channelId) => patch({ channelId })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-ping">Ką paminėti</label>
                <PanelSelect
                  id="gw-ping"
                  options={[
                    { value: "everyone", label: "@everyone" },
                    { value: "", label: "Nieko" },
                    ...(guild.info?.roles ?? []).map((r) => ({ value: r.id, label: `@${r.name}` })),
                  ]}
                  value={form.ping}
                  onChange={(ping) => patch({ ping })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-role">Rolė, kurią turi turėti dalyviai</label>
                <GuildPicker
                  id="gw-role"
                  guild={guild}
                  kind="role"
                  label="Rolė, kurią turi turėti dalyviai"
                  none="Gali dalyvauti visi"
                  value={form.requiredRoleId}
                  onChange={(requiredRoleId) => patch({ requiredRoleId })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-level">Mažiausias dalyvio lygis</label>
                <input
                  id="gw-level"
                  className="panel-input"
                  type="number"
                  min={1}
                  max={9999}
                  placeholder="Tuščia – lygis nesvarbus"
                  value={form.requiredLevel}
                  onChange={(e) => patch({ requiredLevel: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="gw-image">Nuotraukos nuoroda</label>
                <input
                  id="gw-image"
                  className="panel-input"
                  type="url"
                  placeholder="Tuščia – kortelė be nuotraukos"
                  value={form.imageUrl}
                  onChange={(e) => patch({ imageUrl: e.target.value })}
                />
              </div>
            </div>
            <div className="panel-field">
              <label htmlFor="gw-desc">Aprašymas (nebūtinas)</label>
              <textarea
                id="gw-desc"
                className="panel-textarea"
                maxLength={2000}
                value={form.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </div>
            <div className="giveaway-card__actions">
              <button type="submit" className="panel-btn panel-btn--primary" disabled={busy}>
                {busy ? "Skelbiama…" : "Paskelbti"}
              </button>
              <button type="button" className="panel-btn panel-btn--ghost" onClick={() => setFormOpen(false)}>
                Atšaukti
              </button>
            </div>
          </form>
        </PanelCard>
      ) : (
        <div>
          <button type="button" className="panel-btn panel-btn--primary" onClick={() => setFormOpen(true)}>
            Naujas giveaway
          </button>
        </div>
      )}

      <PanelCard title="Prizų atsiėmimas">
        <div className="panel-field">
          <label htmlFor="gw-prize">Kategorija prizų kanalams</label>
          <GuildPicker
            id="gw-prize"
            guild={guild}
            kind="category"
            label="Kategorija prizų kanalams"
            none="Kanalų nekurti"
            value={modules?.giveaway.prizeCategoryId ?? ""}
            onChange={(id) => void savePrizeCategory(id)}
          />
          <p className="giveaway-hint">
            Pasirinkus, kiekvienas laimėtojas gauna privatų kanalą prizui atsiimti. Jį mato tik laimėtojas ir administratoriai.
          </p>
        </div>
      </PanelCard>

      {error || (items && !items.length) ? (
        <PanelCard>
          <p className="panel-empty">{error ?? "Giveaway dar nebuvo."}</p>
        </PanelCard>
      ) : null}

      {items?.length ? (
        <div className="giveaway-grid">
          {items.map((g) => (
            <article key={g.id} className="panel-card giveaway-card">
              <div className="giveaway-card__head">
                <span>#{g.channelName}</span>
                <span className={`panel-badge${g.ended ? "" : " is-on"}`}>{g.ended ? "Baigtas" : "Vyksta"}</span>
              </div>
              <div>
                <h2>{g.reward || g.title}</h2>
                {g.reward ? <p className="giveaway-card__title">{g.title}</p> : null}
              </div>
              <dl>
                <dt>{g.ended ? "Baigėsi" : "Baigiasi"}</dt>
                <dd>{new Date(g.endsAt).toLocaleString("lt-LT", { dateStyle: "short", timeStyle: "short" })}</dd>
                <dt>Dalyviai</dt>
                <dd>{g.entries}</dd>
                {g.requiredRole ? (
                  <>
                    <dt>Reikalinga rolė</dt>
                    <dd>{g.requiredRole}</dd>
                  </>
                ) : null}
                {g.requiredLevel ? (
                  <>
                    <dt>Mažiausias lygis</dt>
                    <dd>{g.requiredLevel}</dd>
                  </>
                ) : null}
                {g.ended && g.winners.length ? null : (
                  <>
                    <dt>{g.ended ? "Laimėjo" : "Laimėtojų bus"}</dt>
                    <dd>{g.ended ? "Dalyvių nebuvo" : g.winnerCount}</dd>
                  </>
                )}
              </dl>
              {g.winners.length ? (
                <ul className="giveaway-card__winners" aria-label="Laimėtojai">
                  {g.winners.map((w) => (
                    <li key={w.userId}>
                      {w.rerolled ? <s>{w.name}</s> : <span>{w.name}</span>}
                      {w.rerolled ? (
                        <small>pakeistas</small>
                      ) : (
                        <button
                          type="button"
                          className="panel-btn panel-btn--ghost"
                          disabled={busy}
                          aria-label={`Reroll: pakeisti laimėtoją ${w.name}`}
                          onClick={() => reroll(g, w)}
                        >
                          Reroll
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="giveaway-card__actions">
                {g.ended ? null : (
                  <button type="button" className="panel-btn panel-btn--danger" disabled={busy} onClick={() => end(g)}>
                    Baigti dabar
                  </button>
                )}
                <a className="panel-btn panel-btn--ghost" href={g.messageUrl} target="_blank" rel="noreferrer">
                  Atidaryti Discord'e
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <PanelToast message={toast} />
    </div>
  );
}

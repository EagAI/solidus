import { useEffect, useState } from "react";
import { PanelCard, PanelPageHeader, PanelSelect, PanelToast } from "../components/ui";
import { panelFetch, useGuildInfo } from "../data/api";
import "./TicketsHistory.css";

type PanelRole = { roleId: string; label: string; emoji: string };
type RolePanel = {
  id: number;
  title: string;
  description: string;
  channelId: string;
  messageId: string;
  roles: PanelRole[];
};
type Draft = Omit<RolePanel, "id" | "messageId"> & { id: number | null };

const MAX_ROLES = 25;
const EMPTY: Draft = { id: null, title: "", description: "", channelId: "", roles: [] };

export default function RolesPage() {
  const { info, error: guildError } = useGuildInfo();
  const [panels, setPanels] = useState<RolePanel[] | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    panelFetch<{ panels: RolePanel[] }>("/api/role-panels").then(
      (data) => setPanels(data.panels),
      (e: Error) => setError(e.message),
    );
  }
  useEffect(load, []);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }

  const roleName = (id: string) => info?.roles.find((r) => r.id === id)?.name ?? id;
  const channelName = (id: string) => info?.channels.find((c) => c.id === id)?.name;

  function toggleRole(roleId: string) {
    setDraft((d) =>
      d.roles.some((r) => r.roleId === roleId)
        ? { ...d, roles: d.roles.filter((r) => r.roleId !== roleId) }
        : d.roles.length >= MAX_ROLES
          ? d
          : { ...d, roles: [...d.roles, { roleId, label: "", emoji: "" }] },
    );
  }

  function patchRole(roleId: string, partial: Partial<PanelRole>) {
    setDraft((d) => ({ ...d, roles: d.roles.map((r) => (r.roleId === roleId ? { ...r, ...partial } : r)) }));
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { id, ...body } = draft;
      await panelFetch(id ? `/api/role-panels/${id}` : "/api/role-panels", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(body),
      });
      setDraft(EMPTY);
      showToast("Rolių panelė išsaugota");
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function post(panel: RolePanel) {
    setBusy(true);
    try {
      await panelFetch(`/api/role-panels/${panel.id}/post`, { method: "POST" });
      showToast(panel.messageId ? "Žinutė atnaujinta" : "Panelė išsiųsta į kanalą");
      load();
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(panel: RolePanel) {
    if (!window.confirm(`Ištrinti panelę „${panel.title}“? Discord žinutė liks, bet mygtukai nebeveiks.`)) return;
    try {
      await panelFetch(`/api/role-panels/${panel.id}`, { method: "DELETE" });
      if (draft.id === panel.id) setDraft(EMPTY);
      load();
    } catch (e) {
      showToast((e as Error).message);
    }
  }

  const channelOptions = [
    { value: "", label: "— nepasirinkta —" },
    ...(info?.channels ?? []).filter((c) => c.type === "text").map((c) => ({ value: c.id, label: `#${c.name}` })),
  ];

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Rolės"
        lead="Žinutė su mygtukais: nariai patys pasiima arba nusiima roles vienu paspaudimu."
      />

      <PanelCard title="Panelės">
        {guildError ? <p className="ticket-settings__hint">{guildError}</p> : null}
        {panels && !panels.length ? <p className="panel-empty">Panelių dar nėra. Sukurk pirmą žemiau.</p> : null}
        <div className="panel-list">
          {(panels ?? []).map((panel) => (
            <div key={panel.id} className="panel-list-item">
              <div>
                <strong>{panel.title}</strong>
                <span>
                  {panel.channelId ? `#${channelName(panel.channelId) ?? "ištrintas kanalas"}` : "Kanalas nepasirinktas"}
                  {" · "}
                  {panel.roles.length} rol.{panel.messageId ? " · išsiųsta" : ""}
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button
                  type="button"
                  className="panel-btn panel-btn--ghost"
                  onClick={() => setDraft({ ...panel, roles: panel.roles.map((r) => ({ ...r })) })}
                >
                  Redaguoti
                </button>
                <button
                  type="button"
                  className="panel-btn panel-btn--primary"
                  disabled={busy || !panel.channelId}
                  onClick={() => post(panel)}
                >
                  Siųsti į kanalą
                </button>
                <button type="button" className="panel-btn panel-btn--danger" onClick={() => remove(panel)}>
                  Šalinti
                </button>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard title={draft.id ? "Redaguoti panelę" : "Nauja panelė"}>
        <div className="panel-form">
          <div className="panel-field">
            <label htmlFor="roles-title">Antraštė</label>
            <input
              id="roles-title"
              className="panel-input"
              maxLength={256}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </div>
          <div className="panel-field">
            <label htmlFor="roles-desc">Aprašymas</label>
            <textarea
              id="roles-desc"
              className="panel-textarea"
              maxLength={2000}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </div>
          <div className="panel-field">
            <label>Kanalas</label>
            <PanelSelect
              aria-label="Kanalas"
              options={channelOptions}
              value={draft.channelId}
              onChange={(channelId) => setDraft({ ...draft, channelId })}
            />
          </div>
          <div className="panel-field">
            <label>
              Rolės ({draft.roles.length}/{MAX_ROLES})
            </label>
            <div className="ticket-settings__roles">
              {(info?.roles ?? []).map((role) => {
                const on = draft.roles.some((r) => r.roleId === role.id);
                return (
                  <button
                    key={role.id}
                    type="button"
                    className={on ? "is-on" : ""}
                    aria-pressed={on}
                    disabled={!on && draft.roles.length >= MAX_ROLES}
                    onClick={() => toggleRole(role.id)}
                  >
                    {role.name}
                  </button>
                );
              })}
            </div>
            <p className="ticket-settings__hint" style={{ marginTop: 8 }}>
              Boto rolė serveryje turi būti aukščiau už čia pasirinktas roles.
            </p>
          </div>
          {draft.roles.map((r) => (
            <div key={r.roleId} className="panel-toolbar">
              <strong style={{ minWidth: 120 }}>{roleName(r.roleId)}</strong>
              <input
                className="panel-input"
                style={{ maxWidth: 90 }}
                placeholder="Emoji"
                aria-label={`${roleName(r.roleId)} emoji`}
                maxLength={64}
                value={r.emoji}
                onChange={(e) => patchRole(r.roleId, { emoji: e.target.value })}
              />
              <input
                className="panel-input"
                placeholder={`Mygtuko tekstas (${roleName(r.roleId)})`}
                aria-label={`${roleName(r.roleId)} mygtuko tekstas`}
                maxLength={80}
                value={r.label}
                onChange={(e) => patchRole(r.roleId, { label: e.target.value })}
              />
            </div>
          ))}
          {error ? <p className="ticket-settings__hint">{error}</p> : null}
          <div className="panel-toolbar">
            <button
              type="button"
              className="panel-btn panel-btn--primary"
              disabled={busy || !draft.title.trim() || !draft.roles.length}
              onClick={save}
            >
              Išsaugoti
            </button>
            {draft.id ? (
              <button type="button" className="panel-btn panel-btn--ghost" onClick={() => setDraft(EMPTY)}>
                Atšaukti
              </button>
            ) : null}
          </div>
        </div>
      </PanelCard>

      <PanelToast message={toast} />
    </div>
  );
}

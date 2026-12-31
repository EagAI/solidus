import { useEffect, useState } from "react";
import { loadPanelModules, savePanelModules, type PanelModules } from "../data/modules";
import { PanelCard, PanelPageHeader, PanelSelect, PanelToast, PanelToggle } from "../components/ui";
import { GuildPicker } from "../components/GuildPicker";
import { panelFetch, useGuildInfo } from "../data/api";
import TicketsHistory from "./TicketsHistory";
import "./TicketsHistory.css";

type TicketSection = "nustatymai" | "istorija";

const COPY: Record<TicketSection, { title: string; lead: string }> = {
  nustatymai: {
    title: "Tiketų nustatymai",
    lead: "Kategorijos, pagalbos rolės, kanalas ir tiketų panelės tekstas.",
  },
  istorija: {
    title: "Tiketai",
    lead: "Atviri ir uždaryti tiketai su visu pokalbiu. Atvirus gali perimti arba uždaryti iš čia.",
  },
};

export default function TicketsPage({ section }: { section: TicketSection }) {
  const [modules, setModules] = useState<PanelModules | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [subName, setSubName] = useState("");
  const [sending, setSending] = useState(false);
  const guild = useGuildInfo();
  const { info, error: guildError, reload } = guild;
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupParent, setSetupParent] = useState("");
  const [settingUp, setSettingUp] = useState(false);

  useEffect(() => {
    loadPanelModules().then(setModules);
  }, []);

  if (!modules) return null;
  const tickets = modules.tickets;

  function patch(partial: Partial<PanelModules["tickets"]>) {
    setModules((prev) =>
      prev ? { ...prev, tickets: { ...prev.tickets, ...partial } } : prev,
    );
  }

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }

  async function save(next = modules) {
    if (!next) return;
    setModules(next);
    await savePanelModules(next);
    showToast("Tiketų nustatymai išsaugoti");
  }

  const exists = (id: string) => Boolean(info?.channels.some((c) => c.id === id));
  // Someone who set only a category may post the message with /ticket, so don't nag them once it is on.
  const needsSetup =
    tickets.enabled && info !== null && !exists(tickets.categoryId) && !exists(tickets.panelChannelId);

  function toggleTickets() {
    if (!modules) return;
    if (!tickets.enabled && !exists(tickets.panelChannelId)) {
      setSetupOpen((open) => !open);
      return;
    }
    setSetupOpen(false);
    void save({ ...modules, tickets: { ...tickets, enabled: !tickets.enabled } });
  }

  /** The bot creates the channel and category, posts the message and turns tickets on. */
  async function runSetup() {
    if (!modules) return;
    setSettingUp(true);
    try {
      await savePanelModules(modules);
      const data = await panelFetch<{ tickets: PanelModules["tickets"] }>("/api/tickets/setup", {
        method: "POST",
        body: JSON.stringify({ categoryId: setupParent }),
      });
      await reload();
      patch(data.tickets);
      setSetupOpen(false);
      showToast("Tiketai paruošti ir įjungti");
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setSettingUp(false);
    }
  }

  /** Save first so the posted message uses the text and categories shown here. */
  async function sendPanel() {
    if (!modules || !tickets.panelChannelId) return;
    setSending(true);
    try {
      await savePanelModules(modules);
      await panelFetch("/api/tickets/panel", {
        method: "POST",
        body: JSON.stringify({ channelId: tickets.panelChannelId }),
      });
      showToast("Tiketų panelė išsiųsta");
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const none = { value: "", label: "— nepasirinkta —" };
  const categoryOptions = [
    none,
    ...(info?.channels ?? [])
      .filter((c) => c.type === "category")
      .map((c) => ({ value: c.id, label: c.name })),
  ];
  const channelOptions = [
    none,
    ...(info?.channels ?? [])
      .filter((c) => c.type === "text")
      .map((c) => ({ value: c.id, label: `#${c.name}` })),
  ];
  const staffIds = tickets.staffRoleIds.split(",").map((id) => id.trim()).filter(Boolean);
  function toggleStaff(id: string) {
    const next = staffIds.includes(id) ? staffIds.filter((r) => r !== id) : [...staffIds, id];
    patch({ staffRoleIds: next.join(",") });
  }

  function addSubcategory() {
    const name = subName.trim();
    if (!name || !modules) return;
    const next: PanelModules = {
      ...modules,
      tickets: {
        ...modules.tickets,
        subcategories: [
          ...modules.tickets.subcategories,
          { id: `sub-${Date.now()}`, name },
        ],
      },
    };
    setSubName("");
    void save(next);
  }

  function removeSubcategory(id: string) {
    if (!modules) return;
    const next: PanelModules = {
      ...modules,
      tickets: {
        ...modules.tickets,
        subcategories: modules.tickets.subcategories.filter((item) => item.id !== id),
      },
    };
    void save(next);
  }

  return (
    <div className="panel-page">
      <PanelPageHeader title={COPY[section].title} lead={COPY[section].lead} />

      {/* The menu opens the ticket list first, so tickets can be turned on and set up from there too. */}
      {section === "nustatymai" || !tickets.enabled || needsSetup ? (
        <>
          <PanelCard>
            <div className="panel-list-item">
              <div>
                <strong>Tiketai</strong>
                <span>{tickets.enabled ? "Įjungti" : "Išjungti"}</span>
              </div>
              <PanelToggle
                on={tickets.enabled}
                onToggle={toggleTickets}
                label="Tiketai"
              />
            </div>
          </PanelCard>

          {setupOpen || needsSetup ? (
            <PanelCard title="Tiketų paruošimas">
              <div className="panel-form">
                <p className="ticket-settings__hint">
                  Pasirink, kurioje kategorijoje sukurti kanalą „tiketai“. Botas į jį įdės žinutę su
                  mygtukais, sukurs atskirą kategoriją „Tickets“ naujiems tiketams ir ją iškart parinks.
                </p>
                <div className="panel-field">
                  <label htmlFor="ticket-setup">Kategorija tiketų kanalui</label>
                  <GuildPicker
                    id="ticket-setup"
                    guild={guild}
                    kind="category"
                    label="Kategorija tiketų kanalui"
                    value={setupParent}
                    disabled={settingUp}
                    onChange={setSetupParent}
                  />
                </div>
                <button
                  type="button"
                  className="panel-btn panel-btn--primary"
                  disabled={!info || settingUp}
                  onClick={() => void runSetup()}
                >
                  {settingUp ? "Kuriama…" : "Sukurti ir įjungti"}
                </button>
              </div>
            </PanelCard>
          ) : null}
        </>
      ) : null}

      {section === "nustatymai" ? (
        <>
          <PanelCard title="Skydelio tekstas">
            <div className="panel-form">
              <div className="panel-field">
                <label htmlFor="ticket-title">Antraštė</label>
                <input
                  id="ticket-title"
                  className="panel-input"
                  value={tickets.title}
                  disabled={!tickets.enabled}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>
              <div className="panel-field">
                <label htmlFor="ticket-desc">Aprašymas</label>
                <textarea
                  id="ticket-desc"
                  className="panel-textarea"
                  value={tickets.description}
                  disabled={!tickets.enabled}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </div>
            </div>
          </PanelCard>

          <PanelCard title="Kanalai ir rolės">
            {guildError ? <p className="ticket-settings__hint">{guildError}</p> : null}
            <div className="panel-form">
              <div className="panel-field">
                <label>Discord kategorija naujiems tiketams</label>
                <PanelSelect
                  options={categoryOptions}
                  value={tickets.categoryId}
                  disabled={!tickets.enabled}
                  onChange={(categoryId) => patch({ categoryId })}
                />
              </div>
              <div className="panel-field">
                <label>Pagalbos rolės (mato ir atsako į tiketus)</label>
                <div className="ticket-settings__roles">
                  {(info?.roles ?? []).map((role) => (
                    <button
                      key={role.id}
                      type="button"
                      className={staffIds.includes(role.id) ? "is-on" : ""}
                      aria-pressed={staffIds.includes(role.id)}
                      disabled={!tickets.enabled}
                      onClick={() => toggleStaff(role.id)}
                    >
                      {role.name}
                    </button>
                  ))}
                </div>
                {!staffIds.length ? (
                  <p className="ticket-settings__hint">
                    Nepasirinkus, tiketus mato moderatorių rolės iš serverio nustatymų.
                  </p>
                ) : null}
              </div>
              <button type="button" className="panel-btn panel-btn--primary" onClick={() => save()}>
                Išsaugoti
              </button>
            </div>
          </PanelCard>

          <PanelCard title="Tiketų panelė Discord'e">
            <p className="ticket-settings__hint">
              Botas išsiųs žinutę su antrašte, aprašymu ir mygtuku kiekvienai kategorijai.
            </p>
            <div className="panel-toolbar">
              <PanelSelect
                options={channelOptions}
                value={tickets.panelChannelId}
                disabled={!tickets.enabled}
                onChange={(panelChannelId) => patch({ panelChannelId })}
              />
              <button
                type="button"
                className="panel-btn panel-btn--primary"
                disabled={!tickets.enabled || !tickets.panelChannelId || sending}
                onClick={sendPanel}
              >
                {sending ? "Siunčiama…" : "Siųsti tiketų panelę"}
              </button>
            </div>
          </PanelCard>

          <PanelCard title="Kategorijos">
            <div className="panel-list">
              {tickets.subcategories.map((item) => (
                <div key={item.id} className="panel-list-item">
                  <strong>{item.name}</strong>
                  <button
                    type="button"
                    className="panel-btn panel-btn--danger"
                    onClick={() => removeSubcategory(item.id)}
                    disabled={!tickets.enabled}
                  >
                    Šalinti
                  </button>
                </div>
              ))}
            </div>
            <div className="panel-toolbar" style={{ marginTop: 12 }}>
              <input
                className="panel-input"
                value={subName}
                placeholder="Nauja kategorija"
                disabled={!tickets.enabled}
                onChange={(e) => setSubName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addSubcategory();
                }}
              />
              <button
                type="button"
                className="panel-btn panel-btn--ghost"
                onClick={addSubcategory}
                disabled={!tickets.enabled}
              >
                Pridėti
              </button>
            </div>
          </PanelCard>
        </>
      ) : null}

      {section === "istorija" ? <TicketsHistory /> : null}

      <PanelToast message={toast} />
    </div>
  );
}

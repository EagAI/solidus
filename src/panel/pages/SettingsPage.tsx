import { useEffect, useState } from "react";
import { loadPanelModules, savePanelModules, type PanelModules } from "../data/modules";
import { PanelCard, PanelPageHeader, PanelToast, PanelToggle } from "../components/ui";

type SectionKey =
  | "verify"
  | "roleMemory"
  | "messageLogs"
  | "moderation"
  | "voice"
  | "youtube"
  | "levels"
  | "giveaway"
  | "catalog";

type Section = {
  key: SectionKey;
  title: string;
  lead: string;
  toggles: { field: string; label: string }[];
  fields: { field: string; label: string; placeholder?: string; multiline?: boolean; text?: boolean }[];
};

const SECTIONS: Section[] = [
  {
    key: "catalog",
    title: "Serverių katalogas",
    lead: "Rodyti šį serverį svetainės puslapyje „Atrask serverius“. Reikia nuolatinės pakvietimo nuorodos.",
    toggles: [{ field: "enabled", label: "Rodyti kataloge" }],
    fields: [
      { field: "inviteUrl", label: "Pakvietimo nuoroda", placeholder: "https://discord.gg/..." },
      { field: "category", label: "Kategorija", placeholder: "pvz. Žaidimai", text: true },
      { field: "description", label: "Aprašymas", placeholder: "Iki 300 simbolių", multiline: true },
    ],
  },
  {
    key: "verify",
    title: "Taisyklių patvirtinimas",
    lead: "Botas įdeda taisyklių žinutę su mygtuku. Paspaudus narys gauna rolę.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [
      { field: "channelId", label: "Kanalo ID" },
      { field: "roleId", label: "Suteikiamos rolės ID" },
    ],
  },
  {
    key: "roleMemory",
    title: "Rolių atminimas",
    lead: "Išeinant išsaugo nario roles, grįžus jas grąžina.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [],
  },
  {
    key: "messageLogs",
    title: "Žinučių logai",
    lead: "Redaguotos ir ištrintos žinutės siunčiamos į šį kanalą.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [{ field: "channelId", label: "Log kanalo ID" }],
  },
  {
    key: "moderation",
    title: "Moderavimas",
    lead: "Be moderatorių rolių moderuoja serverio administratoriai.",
    toggles: [
      { field: "antiInvite", label: "Blokuoti Discord pakvietimų nuorodas" },
      { field: "antiScam", label: "Skenuoti nuotraukas dėl sukčiavimo" },
    ],
    fields: [
      { field: "modRoleIds", label: "Moderatorių rolių ID", placeholder: "Keli ID per kablelį" },
      { field: "adminChannelId", label: "Admin pranešimų kanalo ID" },
      { field: "scamChannelIds", label: "Skenuojami kanalai", placeholder: "Tuščia = visi kanalai" },
      { field: "mediaChannelIds", label: "Tik nuotraukų kanalai", placeholder: "Keli ID per kablelį" },
    ],
  },
  {
    key: "voice",
    title: "Balso kanalų centras",
    lead: "Prisijungus prie centro botas sukuria asmeninį balso kanalą.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [{ field: "categoryId", label: "Kategorijos ID", placeholder: "Tuščia = be kategorijos" }],
  },
  {
    key: "youtube",
    title: "YouTube pranešimai",
    lead: "Naujas vaizdo įrašas paskelbiamas kanale.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [
      { field: "channel", label: "YouTube kanalas", placeholder: "UC… ID arba @vardas" },
      { field: "announceChannelId", label: "Skelbimų kanalo ID" },
    ],
  },
  {
    key: "levels",
    title: "Lygio pranešimai",
    lead: "Kur skelbiamas naujas nario lygis. Tuščia = neskelbiama.",
    toggles: [],
    fields: [{ field: "channelId", label: "Kanalo ID" }],
  },
  {
    key: "giveaway",
    title: "Giveaway",
    lead: "Kanalas, į kurį /giveaway kelia naujus giveaway.",
    toggles: [],
    fields: [{ field: "channelId", label: "Kanalo ID" }],
  },
];

export default function SettingsPage() {
  const [modules, setModules] = useState<PanelModules | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    loadPanelModules().then(setModules);
  }, []);

  if (!modules) return null;

  function patch(key: SectionKey, field: string, value: string | boolean) {
    setModules((prev) => (prev ? { ...prev, [key]: { ...prev[key], [field]: value } } : prev));
  }

  async function save() {
    if (!modules) return;
    await savePanelModules(modules);
    setToast("Nustatymai išsaugoti");
    window.setTimeout(() => setToast(null), 2000);
  }

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Serverio nustatymai"
        lead="Kanalai ir rolės šiam serveriui. ID nukopijuosi Discord'e: dešinys pelės mygtukas → Kopijuoti ID."
      />

      {SECTIONS.map((section) => {
        const values = modules[section.key] as unknown as Record<string, string | boolean>;
        const off = values.enabled === false;
        return (
          <PanelCard key={section.key} title={section.title}>
            <div className="panel-form">
              <p>{section.lead}</p>
              {section.toggles.map((toggle) => (
                <div className="panel-list-item" key={toggle.field}>
                  <div>
                    <strong>{toggle.label}</strong>
                    <span>{values[toggle.field] ? "Įjungta" : "Išjungta"}</span>
                  </div>
                  <PanelToggle
                    on={values[toggle.field] === true}
                    label={toggle.label}
                    onToggle={() => patch(section.key, toggle.field, !values[toggle.field])}
                  />
                </div>
              ))}
              {section.fields.map((field) => {
                const id = `${section.key}-${field.field}`;
                return (
                  <div className="panel-field" key={field.field}>
                    <label htmlFor={id}>{field.label}</label>
                    {field.multiline ? (
                      <textarea
                        id={id}
                        className="panel-textarea"
                        value={String(values[field.field] ?? "")}
                        disabled={off}
                        maxLength={300}
                        placeholder={field.placeholder}
                        onChange={(e) => patch(section.key, field.field, e.target.value)}
                      />
                    ) : (
                      <input
                        id={id}
                        className="panel-input"
                        value={String(values[field.field] ?? "")}
                        disabled={off}
                        placeholder={field.placeholder}
                        onChange={(e) =>
                          patch(section.key, field.field, field.text ? e.target.value : e.target.value.trim())
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </PanelCard>
        );
      })}

      <button type="button" className="panel-btn panel-btn--primary" onClick={save}>
        Išsaugoti
      </button>
      <PanelToast message={toast} />
    </div>
  );
}

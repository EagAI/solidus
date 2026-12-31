import { useEffect, useState } from "react";
import { GuildPicker, type PickerKind } from "../components/GuildPicker";
import { useGuildInfo } from "../data/api";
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
  fields: {
    field: string;
    label: string;
    placeholder?: string;
    multiline?: boolean;
    text?: boolean;
    /** Chosen from the server's own channels/roles instead of typed. */
    pick?: PickerKind;
    multiple?: boolean;
    /** Text shown when nothing is picked. */
    none?: string;
  }[];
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
      { field: "channelId", label: "Kanalas", pick: "channel" },
      { field: "roleId", label: "Suteikiama rolė", pick: "role" },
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
    fields: [{ field: "channelId", label: "Logų kanalas", pick: "channel" }],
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
      {
        field: "modRoleIds",
        label: "Moderatorių rolės",
        pick: "role",
        multiple: true,
        none: "Nepasirinkus, moderuoja tik administratoriai.",
      },
      { field: "adminChannelId", label: "Admin pranešimų kanalas", pick: "channel" },
      {
        field: "scamChannelIds",
        label: "Skenuojami kanalai",
        pick: "channel",
        multiple: true,
        none: "Nepasirinkus, skenuojami visi kanalai.",
      },
      {
        field: "mediaChannelIds",
        label: "Tik nuotraukų kanalai",
        pick: "channel",
        multiple: true,
        none: "Nepasirinkta.",
      },
    ],
  },
  {
    key: "voice",
    title: "Balso kanalų centras",
    lead: "Prisijungus prie centro botas sukuria asmeninį balso kanalą.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [{ field: "categoryId", label: "Kategorija", pick: "category" }],
  },
  {
    key: "youtube",
    title: "YouTube pranešimai",
    lead: "Naujas vaizdo įrašas paskelbiamas kanale.",
    toggles: [{ field: "enabled", label: "Įjungta" }],
    fields: [
      { field: "channel", label: "YouTube kanalas", placeholder: "UC… ID arba @vardas" },
      { field: "announceChannelId", label: "Skelbimų kanalas", pick: "channel" },
    ],
  },
  {
    key: "levels",
    title: "Lygio pranešimai",
    lead: "Kur skelbiamas naujas nario lygis.",
    toggles: [],
    fields: [{ field: "channelId", label: "Kanalas", pick: "channel", none: "Neskelbiama" }],
  },
  {
    key: "giveaway",
    title: "Giveaway",
    lead: "Kanalas, į kurį /giveaway kelia naujus giveaway.",
    toggles: [],
    fields: [{ field: "channelId", label: "Kanalas", pick: "channel" }],
  },
];

export default function SettingsPage() {
  const [modules, setModules] = useState<PanelModules | null>(null);
  const guild = useGuildInfo();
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
        lead="Kanalai ir rolės šiam serveriui."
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
                    {field.pick ? (
                      <GuildPicker
                        id={id}
                        guild={guild}
                        kind={field.pick}
                        multiple={field.multiple}
                        none={field.none}
                        label={field.label}
                        value={String(values[field.field] ?? "")}
                        disabled={off}
                        onChange={(value) => patch(section.key, field.field, value)}
                      />
                    ) : field.multiline ? (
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

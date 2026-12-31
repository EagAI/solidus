import { useEffect, useState } from "react";
import { loadPanelModules, savePanelModules, type PanelModules } from "../data/modules";
import { PanelCard, PanelToast } from "../components/ui";
import { StyleChoices } from "../components/StyleChoices";
import orange from "../../assets/levels/orange.webp";
import poster from "../../assets/levels/poster.webp";
import solidus from "../../assets/levels/solidus.webp";
import ticket from "../../assets/levels/ticket.webp";

/**
 * Same ids as LEVEL_STYLES in Bot/solidus/src/modules/settings.js. Images are real bot output:
 * Bot/solidus/scripts/level-previews.mjs. `photo`: an own background can be used.
 */
const STYLES: { id: PanelModules["levels"]["style"]; label: string; image: string; photo?: boolean }[] = [
  { id: "solidus", label: "Solidus", image: solidus, photo: true },
  { id: "orange", label: "Oranžinė", image: orange, photo: true },
  { id: "ticket", label: "Bilietas", image: ticket },
  { id: "poster", label: "Plakatas", image: poster },
];

export default function LevelsLook() {
  const [modules, setModules] = useState<PanelModules | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    loadPanelModules().then(setModules);
  }, []);

  if (!modules) return null;

  const hasPhoto = STYLES.find((s) => s.id === modules.levels.style)?.photo;
  const accent = /^#[0-9a-fA-F]{6}$/.test(modules.leaderboard.accent)
    ? modules.leaderboard.accent
    : "#f26522";

  async function save(next: PanelModules) {
    setModules(next);
    await savePanelModules(next);
    setToast("Išsaugota");
    window.setTimeout(() => setToast(null), 1800);
  }

  return (
    <>
      <StyleChoices
        label="Lygio kortelės stilius"
        value={modules.levels.style}
        onChange={(style) => setModules({ ...modules, levels: { ...modules.levels, style } })}
        options={STYLES.map((style) => ({ ...style, preview: <img src={style.image} alt="" /> }))}
      />

      <PanelCard title="Lygio kortelė">
        <p className="levels__lead">
          Šis stilius naudojamas komandai /lygis ir pranešimui apie naują lygį.
        </p>
        {hasPhoto ? (
          <>
            <div className="panel-field">
              <label htmlFor="lvl-bg">Fono nuotraukos URL (nebūtina)</label>
              <input
                id="lvl-bg"
                className="panel-input"
                value={modules.levels.backgroundUrl}
                placeholder="https://..."
                onChange={(e) =>
                  setModules({
                    ...modules,
                    levels: { ...modules.levels, backgroundUrl: e.target.value },
                  })
                }
              />
            </div>
            {modules.levels.backgroundUrl ? (
              <img
                src={modules.levels.backgroundUrl}
                alt="Lygio fono peržiūra"
                style={{
                  marginTop: 12,
                  width: "100%",
                  maxHeight: 160,
                  objectFit: "cover",
                  borderRadius: 12,
                  border: "1px solid var(--panel-line)",
                }}
              />
            ) : null}
          </>
        ) : null}
        <button
          type="button"
          className="panel-btn panel-btn--primary"
          style={{ marginTop: 12 }}
          onClick={() => save(modules)}
        >
          Išsaugoti
        </button>
      </PanelCard>

      <PanelCard title="Lyderių lentelės spalva">
        <div className="panel-field">
          <label htmlFor="lb-hex">Hex</label>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input
              id="lb-color"
              type="color"
              value={accent}
              onChange={(e) =>
                setModules({
                  ...modules,
                  leaderboard: { ...modules.leaderboard, accent: e.target.value },
                })
              }
              style={{ width: 48, height: 40, padding: 4, borderRadius: 8 }}
            />
            <input
              id="lb-hex"
              className="panel-input"
              value={modules.leaderboard.accent}
              onChange={(e) =>
                setModules({
                  ...modules,
                  leaderboard: { ...modules.leaderboard, accent: e.target.value },
                })
              }
            />
          </div>
        </div>
        <div
          style={{
            marginTop: 14,
            borderRadius: 12,
            overflow: "hidden",
            borderLeft: `6px solid ${accent}`,
            background: "#1a1614",
            color: "#fff",
            padding: "12px 14px",
          }}
        >
          {["Vardas 1", "Vardas 2", "Vardas 3"].map((name, i) => (
            <div
              key={name}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "8px 0",
                borderTop: i ? "1px solid rgba(255,255,255,0.08)" : undefined,
              }}
            >
              <span>
                <b style={{ color: accent, marginRight: 8 }}>{i + 1}</b>
                {name}
              </span>
              <span style={{ color: accent }}>L{42 - i * 4}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="panel-btn panel-btn--primary"
          style={{ marginTop: 12 }}
          onClick={() => save(modules)}
        >
          Išsaugoti spalvą
        </button>
      </PanelCard>
      <PanelToast message={toast} />
    </>
  );
}

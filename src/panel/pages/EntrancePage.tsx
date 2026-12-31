import { useEffect, useRef, useState, type CSSProperties } from "react";
import { panelFetch, useGuildInfo } from "../data/api";
import { GuildPicker } from "../components/GuildPicker";
import { StyleChoices } from "../components/StyleChoices";
import {
  loadPanelModules,
  savePanelModules,
  type PanelModules,
} from "../data/modules";
import { PanelCard, PanelPageHeader, PanelToast, PanelToggle } from "../components/ui";
import card from "../../assets/entrance/card.webp";
import poster from "../../assets/entrance/poster.webp";
import solidus from "../../assets/entrance/solidus.webp";
import ticket from "../../assets/entrance/ticket.webp";
import "./EntrancePage.css";

/**
 * Same ids as ENTRANCE_STYLES in Bot/solidus/src/modules/settings.js. Images are real bot output:
 * Bot/solidus/scripts/entrance-previews.mjs. No image = previewed live from the settings.
 */
const STYLES: { id: PanelModules["entrance"]["style"]; label: string; image?: string }[] = [
  { id: "solidus", label: "Solidus", image: solidus },
  { id: "banner", label: "Banneris" },
  { id: "card", label: "Kortelė", image: card },
  { id: "ticket", label: "Bilietas", image: ticket },
  { id: "poster", label: "Plakatas", image: poster },
  { id: "text", label: "Tekstas" },
  { id: "embed", label: "Tekstas su rėmeliu" },
];

const SAMPLE: Record<string, string> = { "{server}": "Tavo serveris", "{count}": "128" };

const CARD_IMAGE_URL = "/api/entrance-image";

/** Crops a photo to the bot's card size (CARD_W x CARD_H in cardImage.js) before uploading. */
async function toCardImage(file: File): Promise<string> {
  const photo = await createImageBitmap(file).catch(() => {
    throw new Error("Šio failo nepavyko atidaryti. Rinkis JPG, PNG arba WebP.");
  });
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 420;
  const ctx = canvas.getContext("2d")!;
  const scale = Math.max(canvas.width / photo.width, canvas.height / photo.height);
  const w = photo.width * scale;
  const h = photo.height * scale;
  ctx.drawImage(photo, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return canvas.toDataURL("image/jpeg", 0.85);
}

function CardPreview({ image }: { image: string }) {
  return (
    <span className="entrance__card" style={{ backgroundImage: `url(${image})` }}>
      <img src="/favicon.png" alt="" />
      <strong>Vardas</strong>
      <span>Sveiki atvykę!</span>
    </span>
  );
}

/** CSS twin of Bot/solidus/src/utils/welcomeBanner.js, so the colour can be tried before saving. */
function BannerPreview({ color }: { color: string }) {
  return (
    <span className="entrance__banner" style={{ "--banner": color } as CSSProperties}>
      <img src="/favicon.png" alt="" />
      <strong>Vardas</strong>
      <span>
        Sveiki atvykę į
        <strong>Tavo serveris</strong>
      </span>
    </span>
  );
}

function MessagePreview({ message, embed }: { message: string; embed: boolean }) {
  const text = message.split(/(\{user\}|\{server\}|\{count\})/).map((part, i) =>
    part === "{user}" ? (
      <span key={i} className="entrance__mention">
        @Vardas
      </span>
    ) : (
      (SAMPLE[part] ?? part)
    ),
  );
  if (!embed) return <span className="entrance__text">{text}</span>;
  return (
    <span className="entrance__text entrance__embed">
      <span className="entrance__avatar" />
      <strong>Tavo serveris</strong>
      <span>{text}</span>
      <small>Narys Nr. 128</small>
    </span>
  );
}

export default function EntrancePage() {
  const [modules, setModules] = useState<PanelModules | null>(null);
  const guild = useGuildInfo();
  const [toast, setToast] = useState<string | null>(null);

  const [cardImage, setCardImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadPanelModules().then(setModules);
    panelFetch<{ image: string | null }>(CARD_IMAGE_URL).then(
      (data) => setCardImage(data.image),
      () => undefined,
    );
  }, []);

  if (!modules) return null;
  const entrance = modules.entrance;
  const isText = entrance.style === "text" || entrance.style === "embed";

  function patch(partial: Partial<PanelModules["entrance"]>) {
    setModules((prev) =>
      prev ? { ...prev, entrance: { ...prev.entrance, ...partial } } : prev,
    );
  }

  function showToast(text: string) {
    setToast(text);
    window.setTimeout(() => setToast(null), 2200);
  }

  async function save() {
    if (!modules) return;
    await savePanelModules(modules);
    showToast("Entrance išsaugotas");
  }

  /** null removes the background. */
  async function changeCardImage(file: File | null) {
    setUploading(true);
    try {
      const data = await panelFetch<{ image: string | null }>(
        CARD_IMAGE_URL,
        file
          ? { method: "PUT", body: JSON.stringify({ image: await toCardImage(file) }) }
          : { method: "DELETE" },
      );
      setCardImage(data.image);
      showToast(file ? "Fonas įkeltas" : "Fonas pašalintas");
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="panel-page">
      <PanelPageHeader
        title="Entrance"
        lead="Tai ir yra welcome. Stilius, kanalas ir ar sveikinimas siunčiamas. Goodbye ir auto-rolė yra šalia, po Prisijungimas."
      />

      <PanelCard>
        <div className="panel-list-item">
          <div>
            <strong>Entrance</strong>
            <span>{entrance.enabled ? "Įjungtas" : "Išjungtas — botas nesiunčia sveikinimo"}</span>
          </div>
          <PanelToggle
            on={entrance.enabled}
            onToggle={() => patch({ enabled: !entrance.enabled })}
            label="Entrance"
          />
        </div>
      </PanelCard>

      <StyleChoices
        label="Sveikinimo stilius"
        value={entrance.style}
        onChange={(style) => patch({ style })}
        options={STYLES.map((style) => ({
          ...style,
          preview:
            style.id === "card" && cardImage ? (
              <CardPreview image={cardImage} />
            ) : style.image ? (
              <img src={style.image} alt="" />
            ) : style.id === "banner" ? (
              <BannerPreview color={entrance.bannerColor} />
            ) : (
              <MessagePreview message={entrance.message} embed={style.id === "embed"} />
            ),
        }))}
      />

      <PanelCard title={isText ? "Žinutė ir kanalas" : entrance.style === "banner" ? "Spalva ir kanalas" : entrance.style === "card" ? "Fonas ir kanalas" : "Kanalas"}>
        <div className="panel-form">
          {isText ? (
            <div className="panel-field">
              <label htmlFor="welcome-msg">Žinutė</label>
              <textarea
                id="welcome-msg"
                className="panel-textarea"
                value={entrance.message}
                maxLength={1500}
                aria-describedby="welcome-msg-help"
                onChange={(e) => patch({ message: e.target.value })}
              />
              <small id="welcome-msg-help">
                {"{user}"} – naujo nario paminėjimas, {"{server}"} – serverio pavadinimas,{" "}
                {"{count}"} – narių skaičius.
              </small>
            </div>
          ) : null}
          {entrance.style === "card" ? (
            <div className="panel-field">
              <label htmlFor="card-image">Kortelės fonas</label>
              <input
                ref={fileRef}
                id="card-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void changeCardImage(file);
                }}
              />
              <div className="entrance__upload">
                <button
                  type="button"
                  className="panel-btn panel-btn--ghost"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? "Palauk…" : cardImage ? "Keisti paveikslą" : "Įkelti paveikslą"}
                </button>
                {cardImage ? (
                  <button
                    type="button"
                    className="panel-btn panel-btn--ghost"
                    disabled={uploading}
                    onClick={() => void changeCardImage(null)}
                  >
                    Pašalinti
                  </button>
                ) : null}
              </div>
              <small>Apkerpamas iki 800 × 420 ir įsigalioja iškart.</small>
            </div>
          ) : null}
          {entrance.style === "banner" ? (
            <div className="panel-field">
              <label htmlFor="banner-color">Bannerio spalva</label>
              <input
                id="banner-color"
                className="entrance__color"
                type="color"
                value={entrance.bannerColor}
                onChange={(e) => patch({ bannerColor: e.target.value })}
              />
            </div>
          ) : null}
          <div className="panel-field">
            <label htmlFor="welcome-ch">Kanalas</label>
            <GuildPicker
              id="welcome-ch"
              guild={guild}
              kind="channel"
              label="Kanalas"
              none="Nepasirinkta – sveikinimas nesiunčiamas"
              value={entrance.channelId}
              onChange={(channelId) => patch({ channelId })}
            />
          </div>
          <button type="button" className="panel-btn panel-btn--primary" onClick={save}>
            Išsaugoti
          </button>
        </div>
      </PanelCard>
      <PanelToast message={toast} />
    </div>
  );
}

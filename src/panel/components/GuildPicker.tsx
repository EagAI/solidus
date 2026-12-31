import type { useGuildInfo } from "../data/api";
import { PanelSelect } from "./ui";
import "../pages/TicketsHistory.css";

const KINDS = {
  channel: { none: "Nepasirinkta", missing: "Ištrintas kanalas" },
  category: { none: "Be kategorijos", missing: "Ištrinta kategorija" },
  role: { none: "Nepasirinkta", missing: "Ištrinta rolė" },
};

export type PickerKind = keyof typeof KINDS;

/**
 * Picks a channel, category or role of the selected server by name; the value stays a Discord ID
 * (comma-separated IDs when `multiple`).
 */
export function GuildPicker({
  id,
  guild,
  kind,
  value,
  onChange,
  multiple,
  disabled,
  none = KINDS[kind].none,
  label,
}: {
  id?: string;
  /** Result of useGuildInfo(), called once per page. */
  guild: ReturnType<typeof useGuildInfo>;
  kind: PickerKind;
  value: string;
  onChange: (value: string) => void;
  multiple?: boolean;
  disabled?: boolean;
  /** Text for an empty value. */
  none?: string;
  label: string;
}) {
  const { info, error } = guild;
  if (!info) return <p className="ticket-settings__hint">{error ?? "Kraunama…"}</p>;

  const items =
    kind === "role"
      ? info.roles.map((r) => ({ value: r.id, label: r.name }))
      : info.channels
          .filter((c) => (c.type === "category") === (kind === "category"))
          .map((c) => ({ value: c.id, label: kind === "category" ? c.name : `#${c.name}` }));
  const chosen = value.split(",").map((v) => v.trim()).filter(Boolean);
  // A saved item that no longer exists stays visible, so it can be replaced or removed.
  const options = [
    ...items,
    ...chosen
      .filter((v) => !items.some((item) => item.value === v))
      .map((v) => ({ value: v, label: KINDS[kind].missing })),
  ];

  if (!multiple) {
    return (
      <PanelSelect
        id={id}
        options={[{ value: "", label: none }, ...options]}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    );
  }
  return (
    <>
      <div className="ticket-settings__roles" role="group" aria-label={label}>
        {options.map((option) => {
          const on = chosen.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={on ? "is-on" : ""}
              aria-pressed={on}
              disabled={disabled}
              onClick={() =>
                onChange((on ? chosen.filter((v) => v !== option.value) : [...chosen, option.value]).join(","))
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {chosen.length ? null : <p className="ticket-settings__hint">{none}</p>}
    </>
  );
}

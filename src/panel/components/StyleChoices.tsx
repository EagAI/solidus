import type { ReactNode } from "react";
import "../pages/EntrancePage.css";

/** Grid of image styles to pick from, each with its preview. */
export function StyleChoices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string; preview: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="entrance__choices" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={"entrance__choice" + (value === option.id ? " is-active" : "")}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          <span className="entrance__preview" aria-hidden="true">
            {option.preview}
          </span>
          <span className="entrance__label">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

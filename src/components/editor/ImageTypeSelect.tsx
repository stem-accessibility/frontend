import { useId } from "react";
import { DIAGRAM_TYPES, SWITCHABLE_TYPES } from "../../imageTypes/diagramTypes";
import type { DiagramType } from "../../imageTypes/diagramTypes";

type Props = {
  value: DiagramType;
  onChange: (next: DiagramType) => void;
};

/**
 * The image type decides which representations and descriptions are produced. A circuit's type is
 * fixed (its saved data has a different shape), so it is shown as text, not a menu.
 */
export default function ImageTypeSelect({ value, onChange }: Props) {
  const id = useId();
  const hint = DIAGRAM_TYPES.find((t) => t.value === value)?.hint;
  if (value === "circuit") {
    return (
      <div className="image-type">
        <span className="image-type__label">Figure type</span>
        <span className="image-type__select">Logic circuit</span>
        <span className="image-type__hint">A circuit stays a circuit. To make another kind of figure, create a new one.</span>
      </div>
    );
  }
  return (
    <div className="image-type">
      <label className="image-type__label" htmlFor={`${id}-select`}>
        Figure type
      </label>
      <select
        id={`${id}-select`}
        className="image-type__select"
        value={value}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(e.target.value as DiagramType)}
      >
        {SWITCHABLE_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <span id={`${id}-hint`} className="image-type__hint">
        {hint}
      </span>
    </div>
  );
}

// "Kind of figure" on a review card. Changing it starts the box over (what was read and the words are cleared), so
// choosing a kind only picks it; a button makes the change. Arrowing through the menu changes nothing.
import { useId, useState } from "react";
import { FIGURE_KINDS, kindLabel } from "../services/figureKinds";

type Props = {
  kind: string;
  /** True when the box has been read, has words, or is already an image: changing it throws that away. */
  hasWork: boolean;
  onChange: (kind: string) => void;
};

export default function KindControl({ kind, hasWork, onChange }: Props) {
  const id = useId();
  const [picked, setPicked] = useState(kind);
  const different = picked !== kind;
  return (
    <div className="deck-field deck-field--inline">
      <label htmlFor={`${id}-kind`}>Kind of figure</label>
      <select id={`${id}-kind`} value={picked} onChange={(e) => setPicked(e.target.value)} aria-describedby={different ? `${id}-warn` : undefined}>
        {FIGURE_KINDS.map((k) => (
          <option key={k.value} value={k.value}>
            {k.label}
          </option>
        ))}
      </select>
      {different && (
        <>
          <button type="button" className="btn btn--outline" onClick={() => onChange(picked)}>
            Change to {kindLabel(picked)}
          </button>
          {hasWork && (
            <span id={`${id}-warn`} className="deck-hint">
              This starts the box over: what was read and the words are cleared.
            </span>
          )}
        </>
      )}
    </div>
  );
}

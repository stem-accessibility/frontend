import React, { useId, useMemo, useRef, useState } from "react";
import type { CircuitIR } from "../circuit";
import { buildCircuitGraph, describePart } from "./circuitGraph";
import "./circuit.css";

type Props = { ir: CircuitIR };

/**
 * Move through a circuit one part at a time: a listbox of parts (one option in the tab order),
 * where Up and Down move between parts and Left and Right follow the wires. Each option's name says
 * what the part is and what it connects to, so a screen reader reads it on arrival. When Left or
 * Right has nowhere to go, a status line says why instead of staying silent. The chosen part's
 * connections are links after the list, then a bar of buttons to jump to any part (after the list,
 * so the list is the first stop when tabbing in). Ported from the capstone's Explore view.
 */
const CircuitExplore: React.FC<Props> = ({ ir }) => {
  const graph = useMemo(() => buildCircuitGraph(ir), [ir]);
  const id = useId();
  const [current, setCurrent] = useState(0);
  // Why Left or Right went nowhere. `n` changes on every press so a repeated press is announced again.
  const [deadEnd, setDeadEnd] = useState<{ text: string; n: number } | null>(null);
  const options = useRef<(HTMLLIElement | null)[]>([]);

  const count = graph.parts.length;
  if (!count) return <p>There are no parts in this circuit to explore.</p>;
  const at = Math.min(current, count - 1);
  const part = graph.parts[at];

  const label = (p: typeof part) => (p.node.role === "output" ? `Output ${p.node.label}` : p.node.label);

  const goTo = (i: number) => {
    if (i < 0 || i >= count) return;
    setDeadEnd(null);
    setCurrent(i);
    options.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const indexOf = (target: string | undefined) => (target ? graph.byId.get(target)?.index : undefined);
    const stuck = (text: string) => {
      e.preventDefault();
      setDeadEnd((d) => ({ text, n: (d?.n ?? 0) + 1 }));
    };
    let next: number | undefined;
    switch (e.key) {
      case "ArrowDown":
        next = Math.min(at + 1, count - 1);
        break;
      case "ArrowUp":
        next = Math.max(at - 1, 0);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      case "ArrowLeft":
        next = indexOf(part.from[0]?.id);
        if (next === undefined)
          return stuck(
            part.node.role === "input"
              ? `${label(part)} is a circuit input, so nothing comes before it.`
              : `Nothing comes into ${label(part)}.`
          );
        break;
      case "ArrowRight":
        next = indexOf(part.to[0]?.id);
        if (next === undefined)
          return stuck(
            part.node.role === "output"
              ? `${label(part)} is a circuit output, so nothing comes after it.`
              : `${label(part)} does not lead anywhere.`
          );
        break;
      default:
        return;
    }
    e.preventDefault();
    goTo(next);
  };

  const links = (heading: string, list: typeof part.from, empty: string) => (
    <p className="circuit-explore__links">
      <span>{heading} </span>
      {list.length === 0 && <span>{empty}</span>}
      {list.map((l, k) => {
        const target = graph.byId.get(l.id);
        if (!target) return null;
        return (
          <button
            key={`${l.id}-${k}`}
            type="button"
            className="circuit-explore__link"
            aria-label={`Go to ${target.name}`}
            onClick={() => goTo(target.index)}
          >
            {target.node.label}
          </button>
        );
      })}
    </p>
  );

  return (
    <section className="circuit-view" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Explore the circuit</h2>
      <p className="circuit-hint" id={`${id}-hint`}>
        Use the arrow keys in the list of parts to follow the wires; Left goes back, Right goes forward.
      </p>
      <details className="circuit-fold">
        <summary>Keyboard help</summary>
        <p className="circuit-hint">
          Tab to the list of parts. Up and Down move to the previous or next part, Left follows the first
          input back, Right follows the first output forward, and Home and End go to the first and last
          part. The chosen part&apos;s connections are links after the list.
        </p>
      </details>

      <ul
        className="circuit-explore"
        role="listbox"
        aria-label="Parts of the circuit"
        aria-describedby={`${id}-hint`}
        onKeyDown={onKeyDown}
      >
        {graph.parts.map((p) => {
          const chosen = p.index === at;
          return (
            <li
              key={p.node.id}
              ref={(li) => {
                options.current[p.index] = li;
              }}
              role="option"
              aria-selected={chosen}
              // The whole sentence, so arriving on a part says what it connects to. Screen readers
              // add the position ("3 of 6") themselves.
              aria-label={describePart(graph, p).replace(/, \d+ of \d+\./, ".")}
              tabIndex={chosen ? 0 : -1}
              onFocus={() => {
                if (p.index !== at) setCurrent(p.index);
              }}
              onClick={() => goTo(p.index)}
            >
              <strong>{label(p)}</strong>
              <span> – {p.type}</span>
            </li>
          );
        })}
      </ul>

      <p className="circuit-explore__status" role="status">
        {deadEnd && <span key={deadEnd.n}>{deadEnd.text}</span>}
      </p>

      <section className="circuit-explore__current" aria-labelledby={`${id}-now`}>
        <h3 id={`${id}-now`}>
          {label(part)}, {part.type}
        </h3>
        {links("Inputs from:", part.from, part.node.role === "input" ? "none, this is a circuit input" : "nothing")}
        {links("Outputs to:", part.to, part.node.role === "output" ? "none, this is a circuit output" : "nothing")}
      </section>

      <nav className="circuit-jump" aria-label="Jump to a part of the circuit">
        <span>Jump to: </span>
        {graph.parts.map((p) => (
          <button
            key={p.node.id}
            type="button"
            className="btn btn--outline circuit-jump__button"
            aria-label={`Jump to ${p.name}`}
            onClick={() => goTo(p.index)}
          >
            {p.node.label}
          </button>
        ))}
      </nav>
    </section>
  );
};

export default CircuitExplore;

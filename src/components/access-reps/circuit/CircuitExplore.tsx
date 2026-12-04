import React, { useId, useMemo, useRef, useState } from "react";
import type { CircuitIR } from "../../../types/circuit";
import { buildCircuitGraph, describePart } from "./circuitGraph";
import "./circuit.css";

type Props = { ir: CircuitIR };

/**
 * Move through a circuit one part at a time: a listbox of parts (one option in the tab order),
 * where Up and Down move between parts and Left and Right follow the wires. Each option's name says
 * what the part is and what it connects to, so a screen reader reads it on arrival. The chosen
 * part's connections are also links after the list. Ported from the capstone's Explore view.
 */
const CircuitExplore: React.FC<Props> = ({ ir }) => {
  const graph = useMemo(() => buildCircuitGraph(ir), [ir]);
  const id = useId();
  const [current, setCurrent] = useState(0);
  const options = useRef<(HTMLLIElement | null)[]>([]);

  const count = graph.parts.length;
  if (!count) return <p>There are no parts in this circuit to explore.</p>;
  const at = Math.min(current, count - 1);
  const part = graph.parts[at];

  const goTo = (i: number) => {
    if (i < 0 || i >= count) return;
    setCurrent(i);
    options.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const indexOf = (target: string | undefined) => (target ? graph.byId.get(target)?.index ?? at : at);
    let next: number;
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
        break;
      case "ArrowRight":
        next = indexOf(part.to[0]?.id);
        break;
      default:
        return;
    }
    e.preventDefault();
    goTo(next);
  };

  const label = (p: typeof part) => (p.node.role === "output" ? `Output ${p.node.label}` : p.node.label);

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
        Move through the circuit one part at a time. Tab to the list of parts, then use Up and Down
        arrows for the previous or next part, Left arrow to follow the first input back, Right arrow to
        follow the first output forward, Home and End for the first and last part. The chosen
        part&apos;s connections are also links after the list.
      </p>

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

      <section className="circuit-explore__current" aria-labelledby={`${id}-now`}>
        <h3 id={`${id}-now`}>
          {label(part)}, {part.type}
        </h3>
        {links("Inputs from:", part.from, part.node.role === "input" ? "none, this is a circuit input" : "nothing")}
        {links("Outputs to:", part.to, part.node.role === "output" ? "none, this is a circuit output" : "nothing")}
      </section>
    </section>
  );
};

export default CircuitExplore;

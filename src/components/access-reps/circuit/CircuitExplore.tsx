import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CircuitIR } from "../../../types/circuit";
import { buildCircuitGraph, describePart } from "./circuitGraph";
import "./circuit.css";

type Props = { ir: CircuitIR };

/**
 * Move through a circuit one part at a time. One list item is in the tab order (a roving
 * tabindex); arrow keys move between parts, Left and Right follow the wires, and each move is
 * read out in a polite live region. Ported from the capstone's Explore view.
 */
const CircuitExplore: React.FC<Props> = ({ ir }) => {
  const graph = useMemo(() => buildCircuitGraph(ir), [ir]);
  const hintId = useId();
  const [current, setCurrent] = useState(0);
  const [spoken, setSpoken] = useState("");
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const count = graph.parts.length;
  if (!count) return <p>There are no parts in this circuit to explore.</p>;
  const at = Math.min(current, count - 1);

  const goTo = (i: number) => {
    if (i < 0 || i >= count) return;
    setCurrent(i);
    items.current[i]?.focus();
    // Clear first so the same sentence is read again when a person returns to a part.
    setSpoken("");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSpoken(describePart(graph, graph.parts[i])), 30);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const part = graph.parts[at];
    const indexOf = (id: string | undefined) => (id ? graph.byId.get(id)?.index ?? at : at);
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

  return (
    <section className="circuit-view" aria-labelledby={`${hintId}-h`}>
      <h2 id={`${hintId}-h`}>Explore the circuit</h2>
      <p className="circuit-hint" id={hintId}>
        Move through the circuit one part at a time. Tab to the list, then use Up and Down arrows for
        the previous or next part, Left arrow to follow the first input back, Right arrow to follow
        the first output forward, Home and End for the first and last part. You can also press any
        link in a part to go to that part.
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

      <ul className="circuit-explore" aria-describedby={hintId} onKeyDown={onKeyDown}>
        {graph.parts.map((p) => {
          const active = p.index === at;
          const links = (heading: string, list: typeof p.from, empty: string) => (
            <div className="circuit-explore__links">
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
                    tabIndex={active ? 0 : -1}
                    aria-label={`Go to ${target.name}`}
                    onClick={() => goTo(target.index)}
                  >
                    {target.node.label}
                  </button>
                );
              })}
            </div>
          );
          return (
            <li
              key={p.node.id}
              ref={(li) => {
                items.current[p.index] = li;
              }}
              tabIndex={active ? 0 : -1}
              onFocus={() => {
                if (p.index !== at) setCurrent(p.index);
              }}
            >
              <strong>{p.node.role === "output" ? `Output ${p.node.label}` : p.node.label}</strong>
              <span> – {p.type}</span>
              {links(
                "Inputs from:",
                p.from,
                p.node.role === "input" ? "none, this is a circuit input" : "nothing"
              )}
              {links(
                "Outputs to:",
                p.to,
                p.node.role === "output" ? "none, this is a circuit output" : "nothing"
              )}
            </li>
          );
        })}
      </ul>
      <p className="circuit-live" role="status" aria-live="polite" aria-atomic="true">
        {spoken}
      </p>
    </section>
  );
};

export default CircuitExplore;

import React, { useId, useMemo } from "react";
import type { CircuitIR } from "../../../types/circuit";
import { buildCircuitGraph, drivenBy, drives } from "./circuitGraph";
import "../styles/AccessibleTable.css";
import "./circuit.css";

type Props = { ir: CircuitIR };

/** Every part of the circuit in one table: what drives it and what it drives. */
const CircuitConnections: React.FC<Props> = ({ ir }) => {
  const graph = useMemo(() => buildCircuitGraph(ir), [ir]);
  const id = useId();

  return (
    <section className="circuit-view" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Connections</h2>
      <p className="circuit-hint">
        Every part of the circuit and what it connects to. Gate pins are numbered from 1, top to
        bottom; block pins (multiplexers, flip-flops, registers and so on) use their names, such as D
        or CLK. Fed back means the wire loops back from later in the circuit.
      </p>
      {graph.parts.length === 0 ? (
        <p>No connection data.</p>
      ) : (
        <div className="circuit-scroll" role="region" aria-labelledby={`${id}-cap`} tabIndex={0}>
          <table className="styled-table">
            <caption id={`${id}-cap`}>
              Connections: {graph.parts.length} parts, one row each.
            </caption>
            <thead>
              <tr>
                <th scope="col">Part</th>
                <th scope="col">Type</th>
                <th scope="col">Driven by</th>
                <th scope="col">Drives</th>
              </tr>
            </thead>
            <tbody>
              {graph.parts.map((p) => (
                <tr key={p.node.id}>
                  <th scope="row">{p.node.label}</th>
                  <td>{p.type}</td>
                  <td>{drivenBy(graph, p)}</td>
                  <td>{drives(graph, p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default CircuitConnections;

import React, { useId } from "react";
import type { LogicAnalysis, TimingDiagram } from "../../../types/circuit";
import { signalSequences, whenIsEachOutputOne } from "./circuitGraph";
import "../styles/AccessibleTable.css";
import "./circuit.css";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The circuit's logic: each output as a Boolean expression, the next state of each flip-flop,
 * and the truth table (or, for a circuit with state, the state table) with real row and column
 * groups, followed by the same table read as "when is each output 1?".
 */
export const CircuitTruthTable: React.FC<{ logic: LogicAnalysis }> = ({ logic }) => {
  const id = useId();
  const seq = logic.sequential;
  const t = logic.truth_table;
  const label = seq ? "State table" : "Truth table";
  const outCount = t ? t.columns.length - t.input_count : 0;

  return (
    <section className="circuit-view" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{label}</h2>

      {logic.expressions.length > 0 && (
        <>
          <h3>Boolean expressions</h3>
          <ul>
            {logic.expressions.map((e) => (
              <li key={e.name}>
                {e.name} = {e.text}
              </li>
            ))}
          </ul>
        </>
      )}

      {logic.next_state.length > 0 && (
        <>
          <h3>Next state after each clock edge</h3>
          <p className="circuit-hint">
            Each flip-flop, latch, register or counter takes this value when the clock ticks. A name
            on the right means its value before the tick.
          </p>
          <ul>
            {logic.next_state.map((e) => (
              <li key={e.name}>
                {e.name.replace(/\+$/, "")} becomes {e.text}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>{seq ? "Every combination of inputs and state" : "Every combination of inputs"}</h3>
      {!t ? (
        <p>{logic.truth_table_omitted_reason || "No truth table."}</p>
      ) : (
        <>
          {seq && (
            <p className="circuit-hint">
              Each row is one combination of inputs and present state (the value each state element
              holds now). Columns ending in + are the next state, after the clock ticks.
            </p>
          )}
          <div className="circuit-scroll" role="region" aria-labelledby={`${id}-cap`} tabIndex={0}>
            <table className="styled-table circuit-table">
              <caption id={`${id}-cap`}>
                {seq
                  ? `State table: ${plural(t.input_count, "input and present-state column", "input and present-state columns")}, ${plural(outCount, "next-state and output column", "next-state and output columns")}, ${t.rows.length} rows.`
                  : `Truth table: ${plural(t.input_count, "input", "inputs")}, ${plural(outCount, "output", "outputs")}, ${t.rows.length} rows.`}
              </caption>
              {/* A group with no columns gets no colgroup and no header: span 0 is not valid. */}
              {t.input_count > 0 && <colgroup span={t.input_count} />}
              {outCount > 0 && <colgroup span={outCount} className="circuit-first-output" />}
              <thead>
                <tr>
                  {t.input_count > 0 && (
                    <th scope="colgroup" colSpan={t.input_count}>
                      {seq ? "Inputs and present state" : "Inputs"}
                    </th>
                  )}
                  {outCount > 0 && (
                    <th scope="colgroup" colSpan={outCount} className="circuit-first-output">
                      {seq ? "Next state and outputs" : "Outputs"}
                    </th>
                  )}
                </tr>
                <tr>
                  {t.columns.map((c, i) => (
                    <th
                      key={`${c}-${i}`}
                      scope="col"
                      className={i === t.input_count ? "circuit-first-output" : undefined}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((v, i) => (
                      <td
                        key={i}
                        className={
                          [
                            i === t.input_count ? "circuit-first-output" : "",
                            i >= t.input_count ? "circuit-out" : "",
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>When is each output 1?</h3>
          <ul>
            {whenIsEachOutputOne(t).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

const GROUP_LABEL: Record<TimingDiagram["groups"][number], string> = {
  cycle: "Cycle",
  input: "Inputs",
  state: "State before the tick",
  output: "Outputs",
};

/** Column groups as runs: [{group, start, span}], so the header row can span them. */
function groupRuns(groups: TimingDiagram["groups"]) {
  const runs: { group: TimingDiagram["groups"][number]; start: number; span: number }[] = [];
  groups.forEach((g, i) => {
    const last = runs[runs.length - 1];
    if (last && last.group === g) last.span += 1;
    else runs.push({ group: g, start: i, span: 1 });
  });
  return runs;
}

/** A cycle-by-cycle run of a circuit with state, from reset, as a table and as sequences. */
export const CircuitTiming: React.FC<{ logic: LogicAnalysis }> = ({ logic }) => {
  const id = useId();
  const tm = logic.timing;
  if (!tm) {
    return (
      <section className="circuit-view" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`}>Timing diagram</h2>
        <p>
          {logic.sequential
            ? "No timing run could be made for this circuit."
            : "This circuit has no clock or stored state, so its outputs depend only on its inputs. The truth table shows every case."}
        </p>
      </section>
    );
  }
  const firstOut = tm.groups.indexOf("output");
  return (
    <section className="circuit-view" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Timing diagram</h2>
      {tm.note && <p className="circuit-hint">{tm.note}</p>}
      <div className="circuit-scroll" role="region" aria-labelledby={`${id}-cap`} tabIndex={0}>
        <table className="styled-table circuit-table">
          <caption id={`${id}-cap`}>
            Timing diagram: {plural(tm.rows.length, "clock cycle", "clock cycles")}, one row each.
          </caption>
          {/* One colgroup per run of columns, so each scope="colgroup" header has a group to name. */}
          {groupRuns(tm.groups).map((run) => (
            <colgroup key={run.start} span={run.span} />
          ))}
          <thead>
            <tr>
              {groupRuns(tm.groups).map((run) =>
                run.group === "cycle" ? (
                  <td key={run.start} colSpan={run.span} />
                ) : (
                  <th
                    key={run.start}
                    scope="colgroup"
                    colSpan={run.span}
                    className={run.group === "output" ? "circuit-first-output" : undefined}
                  >
                    {GROUP_LABEL[run.group] ?? run.group}
                  </th>
                )
              )}
            </tr>
            <tr>
              {tm.columns.map((c, k) => (
                <th
                  key={`${c}-${k}`}
                  scope="col"
                  className={k === firstOut ? "circuit-first-output" : undefined}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tm.rows.map((row, r) => (
              <tr key={r}>
                {row.map((v, k) =>
                  tm.groups[k] === "cycle" ? (
                    <th key={k} scope="row">
                      {v}
                    </th>
                  ) : (
                    <td
                      key={k}
                      className={
                        [
                          k === firstOut ? "circuit-first-output" : "",
                          tm.groups[k] === "output" ? "circuit-out" : "",
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined
                      }
                    >
                      {v}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Each signal over time</h3>
      <ul>
        {signalSequences(tm).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </section>
  );
};

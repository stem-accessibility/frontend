// Reading the circuit out of a STEM image's json_data. Kept apart from the circuit API calls so
// the views on public pages can use it without loading the signed-in API client.

import type { CircuitData } from "../types/circuit";
import type { FlowchartData } from "../types/types";

/** The circuit inside a STEM image's json_data, if it is one. */
export function circuitOf(data: FlowchartData | null | undefined): CircuitData | null {
  const c = data?.circuit;
  return c && typeof c === "object" && c.netlist && c.ir && c.logic ? c : null;
}

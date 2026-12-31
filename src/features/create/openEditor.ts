// Starting the editor with nothing read: the name, type and visibility the person chose are handed
// over, and the editor opens on an empty STEM image of that type. Used by Create, and by Upload when
// only local models may be used and the type has no local reader.
import type { DiagramType } from "../../imageTypes/diagramTypes";
import type { Sharing } from "../../lib/sharing";
import { clearLatestDiagramCache } from "../../lib/editorCache";
import { logResearchEvent } from "../../lib/logResearchEvent";
import { MARKDOWN_EXAMPLES } from "../diagrams/mermaidText";

type Start = { name: string; type: DiagramType; sharing: Sharing; source: string };

function remember(s: Start, mode: "mermaid" | "create") {
  clearLatestDiagramCache();
  try {
    localStorage.setItem("latestTitle", s.name.trim());
    localStorage.setItem("latestShortAlt", "");
    localStorage.setItem("latestSummary", "");
    localStorage.setItem("editorMode", mode);
    localStorage.setItem("pendingType", s.type);
    localStorage.setItem("pendingSharing", s.sharing);
    if (mode === "mermaid") {
      localStorage.setItem("pendingMarkdown", MARKDOWN_EXAMPLES[s.type] ?? MARKDOWN_EXAMPLES.flowchart);
    }
  } catch {
    /* the editor still opens; it then starts from its defaults */
  }
}

/** The editor in text mode, starting from an example of the chosen type. Returns the path to open. */
export function startMarkdown(s: Start): string {
  remember(s, "mermaid");
  logResearchEvent({
    event_type: "Create_Mermaid",
    editor_mode: "mermaid",
    success: true,
    event_data: { source_page: s.source, diagram_type: s.type, sharing: s.sharing },
  });
  return "/editor";
}

/** The visual editor, empty. Returns the path to open. */
export function startVisual(s: Start): string {
  remember(s, "create");
  logResearchEvent({
    event_type: "Create_Scratch",
    editor_mode: "scratch",
    success: true,
    event_data: { source_page: s.source },
  });
  return "/editor";
}

import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../lib/api";
import FlowchartCard, { type FlowchartRow } from "../components/dashboard/FlowchartCard";
import DeckCard from "../components/dashboard/DeckCard";
import { listDecks, type LectureDeck } from "../features/decks/services/lectureDecks";
import DashboardToolbar from "../components/dashboard/DashboardToolbar";
import "../pages/styles/Dashboard.css";

import { logResearchEvent } from "../lib/logResearchEvent";
import type { Sharing } from "../lib/sharing";
type StatusKind = "info" | "error";

function getErrorMessage(err: unknown) {
  if (typeof err === "object" && err && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return "Something went wrong.";
}



export default function Dashboard() {
  //const navigate = useNavigate();

  const [rows, setRows] = useState<FlowchartRow[]>([]);
  const [decks, setDecks] = useState<LectureDeck[]>([]);
  const [status, setStatus] = useState("Loading…");
  const [statusKind, setStatusKind] = useState<StatusKind>("info");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  const [claimedNotice, setClaimedNotice] = useState(false);
  // Tell people their try-it image came with them.
  useEffect(() => {
    try {
      if (sessionStorage.getItem("guestClaimed")) {
        sessionStorage.removeItem("guestClaimed");
        setClaimedNotice(true);
      }
    } catch {
      /* optional */
    }
  }, []);

  const [loaded, setLoaded] = useState(false);

  // Fetch data
  useEffect(() => {
    (async () => {
      try {
        setStatusKind("info");
        setStatus("Loading…");
        const data = await apiFetch<FlowchartRow[]>("/flowcharts");
        // A deck is one item here; its images are on its page. If the decks cannot be loaded, show the images.
        const deckList = await listDecks().catch(() => [] as LectureDeck[]);
        setDecks(deckList);
        setRows(data);
        setLoaded(true);
        const shownImages = data.filter((r) => !r.deck_id || !deckList.some((d) => d.deck_id === r.deck_id)).length;
        setStatus(`Loaded ${shownImages + deckList.length}`);
      } catch (e: unknown) {
        setStatusKind("error");
        setStatus(getErrorMessage(e));
      }
    })();
  }, []);

  // Images that came from a deck are shown as part of the deck.
  const deckIds = useMemo(() => new Set(decks.map((d) => d.deck_id)), [decks]);
  const standalone = useMemo(() => rows.filter((r) => !r.deck_id || !deckIds.has(r.deck_id)), [rows, deckIds]);

  const matchesQuery = (r: FlowchartRow, q: string) =>
    `${r.flowchart_id} ${r.title ?? ""} ${r.short_alt ?? ""} ${r.public_slug ?? ""}`.toLowerCase().includes(q);

  // One list of items: the images that are not part of a deck, then the decks.
  type Item = { kind: "image"; row: FlowchartRow } | { kind: "deck"; deck: LectureDeck; matches: number; first?: FlowchartRow };
  const filtered = useMemo<Item[]>(() => {
    const q = search.trim().toLowerCase();
    const images: Item[] = standalone
      .filter((r) => {
        if (statusFilter === "published" && !r.is_published) return false;
        if (statusFilter === "draft" && r.is_published) return false;
        return !q || matchesQuery(r, q);
      })
      .map((row) => ({ kind: "image" as const, row }));
    const deckItems: Item[] = [];
    for (const d of decks) {
      const shared = d.sharing !== "private";
      if (statusFilter === "published" && !shared) continue;
      if (statusFilter === "draft" && shared) continue;
      const inside = rows.filter((r) => r.deck_id === d.deck_id);
      const matches = q ? inside.filter((r) => matchesQuery(r, q)).length : 0;
      const titleHit = (d.title ?? "").toLowerCase().includes(q);
      if (q && !titleHit && matches === 0) continue;
      // The list comes newest first, so the oldest image is the last one. (When the server says which slide each
      // came from, the earliest slide wins.)
      const first = [...inside].reverse().sort((a, b) => (a.deck_page ?? 0) - (b.deck_page ?? 0))[0];
      deckItems.push({ kind: "deck", deck: d, matches, first });
    }
    return [...images, ...deckItems];
  }, [standalone, decks, rows, search, statusFilter]);
  const totalItems = standalone.length + decks.length;

  // Pagination math
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  // If filters change and current page is out of range, snap back
  useEffect(() => {
    if (page !== safePage) setPage(safePage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safePage]);

 

  async function onSharingChange(
    flowchartId: string,
    next: { sharing: Sharing; imagePublic: boolean }
  ) {
    const updated = await apiFetch<{
      sharing: Sharing;
      image_public: boolean;
      visibility: "public" | "private";
      is_published: boolean;
      public_slug: string | null;
      published_at: string | null;
    }>(`/flowcharts/${encodeURIComponent(flowchartId)}/sharing`, {
      method: "PUT",
      json: { sharing: next.sharing, image_public: next.imagePublic },
    });
    setRows((prev) =>
      prev.map((r) => (r.flowchart_id === flowchartId ? { ...r, ...updated } : r))
    );
    logResearchEvent({
      event_type: updated.sharing === "private" ? "Unpublish_Succeeded" : "Publish_Succeeded",
      flowchart_id: flowchartId,
      success: true,
      event_data: {
        source_page: "Dashboard",
        sharing: updated.sharing,
        image_public: updated.image_public,
      },
    });
  }



 const handleDelete = async (flowchartId: string) => {
  logResearchEvent({
    event_type: "Delete_Clicked",
    editor_mode: "dashboard",
    flowchart_id: flowchartId,
    success: true,
    event_data: {
      source_page: "Dashboard",
      target_type: "flowchart",
    },
  });

  const confirmed = window.confirm(
    "Delete this STEM image? This cannot be undone."
  );

  if (!confirmed) {
    logResearchEvent({
      event_type: "Delete_Cancelled",
      editor_mode: "dashboard",
      flowchart_id: flowchartId,
      success: true,
      event_data: {
        source_page: "Dashboard",
        target_type: "flowchart",
      },
    });
    return;
  }

  logResearchEvent({
    event_type: "Delete_Confirmed",
    editor_mode: "dashboard",
    flowchart_id: flowchartId,
    success: true,
    event_data: {
      source_page: "Dashboard",
      target_type: "flowchart",
    },
  });

  try {
    await apiFetch(`/flowcharts/${encodeURIComponent(flowchartId)}`, {
      method: "DELETE",
    });

    setRows((prev) => prev.filter((r) => r.flowchart_id !== flowchartId));

    logResearchEvent({
      event_type: "Delete_Succeeded",
      editor_mode: "dashboard",
      flowchart_id: flowchartId,
      success: true,
      event_data: {
        source_page: "Dashboard",
        target_type: "flowchart",
      },
    });

    logResearchEvent({
      event_type: "Flowchart_Deleted",
      editor_mode: "dashboard",
      flowchart_id: flowchartId,
      success: true,
      event_data: {
        source_page: "Dashboard",
      },
    });
  } catch (e) {
    logResearchEvent({
      event_type: "Validation_Error",
      editor_mode: "dashboard",
      flowchart_id: flowchartId,
      success: false,
      event_data: {
        source_page: "Dashboard",
        action: "delete",
        reason: getErrorMessage(e),
      },
    });

    throw e;
  }
};
  

  return (
    <div className="dashboard-container">
      <div className="dashboard-top">
        <div className="dashboard-header">
          <div className="dashboard-heading">
            <h1 className="dashboard-title">My STEM images</h1>

            <div
              className={`dashboard-status ${statusKind === "error" ? "dashboard-status--error" : ""}`}
              role={statusKind === "error" ? "alert" : "status"}
              aria-live={statusKind === "error" ? "assertive" : "polite"}
            >
              {status}
              {filtered.length !== totalItems ? ` • Showing ${filtered.length}` : ""}
            </div>
      {claimedNotice && (
        <p className="dashboard-notice" role="status">
          Your STEM image is now in your account.
        </p>
      )}
          </div>

          <div className="dashboard-controls">
            <label className="dashboard-pagesize" htmlFor="dashboard-page-size">
              Page size
            </label>
            <select
              id="dashboard-page-size"
              className="dashboard-select"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={12}>12</option>
              <option value={24}>24</option>
              <option value={48}>48</option>
            </select>
          </div>
        </div>

        <DashboardToolbar
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
            logResearchEvent({
        event_type: "Dashboard_Search_Used",
        editor_mode: "dashboard",
        success: true,
        event_data: {
          source_page: "Dashboard",
          interaction: "search_used",
          query_length: v.length,
        },
      });
          }}
          statusFilter={statusFilter}
          onStatusFilterChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
         
        />
      </div>

      {loaded && totalItems === 0 && (
        <div className="dashboard-empty">
          <Link className="btn" to="/upload">
            Upload a STEM image
          </Link>
        </div>
      )}

      <div className="dashboard-grid" aria-label="STEM image list">
        {pageRows.map((it) =>
          it.kind === "deck" ? (
            <DeckCard key={`deck-${it.deck.deck_id}`} deck={it.deck} matches={it.matches} first={it.first} />
          ) : (
            <FlowchartCard
              key={it.row.flowchart_id}
              row={it.row}
              onDelete={handleDelete}
              onSharingChange={onSharingChange}
            />
          )
        )}
      </div>
    </div>
  );
}

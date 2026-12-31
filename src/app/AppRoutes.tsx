import React from "react";
import { Routes, Route, Navigate, Link } from "react-router-dom";

import ProtectedRoute from "../components/ProtectedRoute";
import RouteTitle from "./RouteTitle";

// Public pages
import Home from "../pages/Home";
import About from "../pages/About";
import Charts from "../features/charts/pages/Charts";
import ChartPermalinkPage from "../features/charts/pages/ChartPermalinkPage";
import AltTextGuidancePage from "../pages/Guidance";
import Resources from "../pages/Resources";
import AuthPage from "../pages/AuthPage";
import { PrivacyPage, TermsPage } from "../pages/LegalPages";
import AuthCallback from "../pages/AuthCallback";
import LD from "../features/described/LD";
import PublicFlowchart from "../pages/PublicFlowchart";
import PublicFlowchartJsonPage from "../pages/PublicFlowchartJsonPage";
import PublicRepoPage from "../pages/PublicRepoPage";
import PublicDeckPage from "../features/decks/pages/PublicDeckPage";

// Private pages
import Dashboard from "../pages/Dashboard";
import AccountPage from "../pages/AccountPage";
import CreatePage from "../pages/CreatePage";
import UploadPage from "../pages/UploadPage";
import SlideDeckUploadPage from "../features/decks/slide-decks-demo/SlideDeckUploadPage";
import SlideDeckResultsPage from "../features/decks/slide-decks-demo/SlideDeckResultsPage";
import LectureDecksPage from "../features/decks/pages/LectureDecksPage";
import LectureDeckPage from "../features/decks/pages/LectureDeckPage";
import DiagramEditorPage from "../pages/DiagramEditorPage";
import TryPage from "../pages/NewEditorPage";
import PermalinkContent from "../components/access-reps/PermalinkContent";
import PermalinkJsonPage from "../components/access-reps/PermalinkJsonPage";

// Grafari
import GrafariPlaygroundPage from "../grafari/pages/GrafariPlaygroundPage";
import VizResultsPage from "../grafari/pages/VizResultsPage";

// Longdesc viewer
import LongDescViewer from "../features/described/LongDescViewer";


const RequireAuth = ({ children }: { children: React.ReactNode }) => (
  <ProtectedRoute>{children}</ProtectedRoute>
);

export default function AppRoutes() {
  return (
    <>
      <RouteTitle />
      <Routes>
        {/* Public */}
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/charts" element={<Charts />} />
        <Route path="/charts/:slug" element={<ChartPermalinkPage />} />
        <Route path="/guidance" element={<AltTextGuidancePage />} />
        <Route path="/resources" element={<Resources />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/browse" element={<PublicRepoPage />} />
        <Route path="/try" element={<Navigate to="/create" replace />} />
        <Route path="/editor" element={<TryPage />} />
        <Route path="/examples" element={<Navigate to="/browse" replace />} />

        {/* Grafari (public for now) */}
        <Route path="/grafari" element={<GrafariPlaygroundPage />} />
        <Route path="/viz/:id" element={<VizResultsPage />} />

        {/* Long description permalinks (public) */}
        <Route path="/ld" element={<LD />} />
        <Route path="/ld/:slug" element={<LongDescViewer />} />

        {/* Public published flowchart permalink */}
        <Route path="/p/:public_slug" element={<PublicFlowchart />} />
        <Route path="/p/:public_slug/json" element={<PublicFlowchartJsonPage />} />

        {/* A lecture deck's student page (public) */}
        <Route path="/d/:slug" element={<PublicDeckPage />} />

        {/* Private (auth required) */}
        <Route
          path="/decks/new"
          element={<RequireAuth><SlideDeckUploadPage /></RequireAuth>}
        />
        <Route
          path="/decks/:deckId"
          element={<RequireAuth><SlideDeckResultsPage /></RequireAuth>}
        />
        <Route
          path="/lecture-decks"
          element={<RequireAuth><LectureDecksPage /></RequireAuth>}
        />
        <Route path="/lecture-decks/new" element={<Navigate to="/lecture-decks" replace />} />
        <Route
          path="/lecture-decks/:deckId"
          element={<RequireAuth><LectureDeckPage /></RequireAuth>}
        />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/account"
          element={
            <RequireAuth>
              <AccountPage />
            </RequireAuth>
          }
        />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/create/markdown" element={<Navigate to="/create" replace />} />
        <Route path="/create" element={<CreatePage />} />
        <Route
          path="/editor/:id"
          element={
            <RequireAuth>
              <DiagramEditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/flowchart/:id"
          element={
            <RequireAuth>
              <PermalinkContent />
            </RequireAuth>
          }
        />
        <Route
          path="/flowchart/:id/json"
          element={
            <RequireAuth>
              <PermalinkJsonPage />
            </RequireAuth>
          }
        />

        {/* Catch-all */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

function NotFound() {
  return (
    <div style={{ padding: 24 }}>
      <h1>Page not found</h1>
      <p>The page you requested does not exist.</p>
      <p>
        {/* Underlined so the link is not told apart from the sentence by colour alone (WCAG 1.4.1). */}
        Go back to <Link to="/" style={{ textDecoration: "underline" }}>Home</Link>.
      </p>
    </div>
  );
}

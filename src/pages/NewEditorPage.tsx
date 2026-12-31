import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import DiagramEditorPage from "./DiagramEditorPage";

/**
 * The editor for a new STEM image. Signed in, it is the ordinary editor. Signed out, it is the same
 * editor with one image kept for this browser (shared by link, not listed in Browse, no picture kept).
 */
export default function NewEditorPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) return <p className="page-loading" role="status">Loading…</p>;
  if (user) return <DiagramEditorPage />;

  return (
    <>
      <aside className="try-banner" aria-label="About your STEM image">
        Your STEM image is kept in this browser and shared by link. <Link to="/login?mode=signup&next=%2Fupload">Create an account</Link>{" "}
        to keep it and choose who can see it.
      </aside>
      <DiagramEditorPage guest />
    </>
  );
}

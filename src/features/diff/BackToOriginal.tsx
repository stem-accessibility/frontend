import { Link } from "react-router-dom";

/** On a student's copy of a shared figure: a way back to the figure it was copied from. */
export default function BackToOriginal({ slug }: { slug: string | null | undefined }) {
  if (!slug) return null;
  return (
    <p className="back-to-original" style={{ margin: "0 0 12px" }}>
      <Link className="btn btn--outline" to={`/p/${encodeURIComponent(slug)}`}>
        Back to the original figure
      </Link>
    </p>
  );
}

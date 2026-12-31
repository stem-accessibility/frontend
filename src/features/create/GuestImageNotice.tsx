import { Link } from "react-router-dom";

/** Shown to a person without an account who already has their one STEM image in this browser. */
export default function GuestImageNotice({ next }: { next: string }) {
  return (
    <p className="create-hint" role="status">
      You already have a STEM image in this browser. Create an account to keep it and make more.{" "}
      <Link to={`/login?mode=signup&next=${encodeURIComponent(next)}`}>Log in or sign up</Link>
      {" · "}
      <Link to="/editor">Open it</Link>
    </p>
  );
}

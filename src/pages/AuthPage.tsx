import { safeNext } from "../lib/safeNext";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import "./styles/AuthPage.css";

type Mode = "login" | "signup" | "reset";
type StatusType = "info" | "success" | "error";

function getTitle(mode: Mode) {
  switch (mode) {
    case "login":
      return "Log in";
    case "signup":
      return "Create account";
    case "reset":
      return "Reset password";
  }
}

/** What each `reason` says. These are things the site does only with an account. */
const NEEDS_ACCOUNT: Record<string, string> = {
  decks: "Slide decks need an account.",
  visibility: "Choosing who can see your figure needs an account.",
  original: "Keeping your original image needs an account.",
  ai: "Using an AI model needs an account.",
  type: "Finding the type uses an AI model, which needs an account.",
  circuit: "Circuits need an account.",
  more: "A second figure needs an account.",
  described: "Saving an image with its description needs an account.",
  describe: "Describing figures uses an AI model, which needs an account.",
};

const GOOGLE_NEXT_KEY = "stem-access:google-next";

function rememberGoogleNext(path: string) {
  try {
    sessionStorage.setItem(GOOGLE_NEXT_KEY, path);
  } catch {
    /* without it, they land on the dashboard */
  }
}

/** The page wanted before Google, once; re-checked as a path on this site. */
function takeGoogleNext(): string | null {
  try {
    const v = sessionStorage.getItem(GOOGLE_NEXT_KEY);
    sessionStorage.removeItem(GOOGLE_NEXT_KEY);
    return v ? safeNext(v) : null;
  } catch {
    return null;
  }
}

export default function AuthPage() {
  const nav = useNavigate();
  const location = useLocation();

  const nextUrl = useMemo(() => {
    const params = new URLSearchParams(location.search);
    // Only a path on this site (see safeNext): `//evil.example` and the like are not.
    return safeNext(params.get("next"));
  }, [location.search]);

  // Pages that need an account send people here with `mode=signup` and a `reason` (what needs one).
  const reason = useMemo(() => {
    const code = new URLSearchParams(location.search).get("reason");
    return code ? NEEDS_ACCOUNT[code] ?? null : null;
  }, [location.search]);
  const [mode, setMode] = useState<Mode>(
    new URLSearchParams(location.search).get("mode") === "signup" ? "signup" : "login"
  );
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [fullName, setFullName] = useState("");
  const [role, _setRole] = useState("");
  const [useCase, _setUseCase] = useState("");

  const [status, setStatus] = useState<string>("");
  const [statusType, setStatusType] = useState<StatusType>("info");

  // A message to show on the next mode (the mode-change effect otherwise clears status).
  const carryStatus = useRef<{ message: string; type: StatusType } | null>(null);

  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const title = useMemo(() => getTitle(mode), [mode]);

  // If already authed, bounce to intended destination
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        // Back from Google: the page the person wanted was kept in this tab, as the return address has no query.
        nav(takeGoogleNext() ?? nextUrl, { replace: true });
      }
    })();
  }, [nav, nextUrl]);

  // When mode changes, clear status and move focus predictably
  useEffect(() => {
    const carried = carryStatus.current;
    carryStatus.current = null;
    setStatus(carried?.message ?? "");
    setStatusType(carried?.type ?? "info");

    // Avoid confusing stale values across modes
    if (mode === "reset") {
      setPassword("");
    }

    // Focus first relevant field
    requestAnimationFrame(() => {
      emailRef.current?.focus();
    });
  }, [mode]);

  function setSuccess(message: string) {
    setStatusType("success");
    setStatus(message);
  }

  function setError(message: string) {
    setStatusType("error");
    setStatus(message);
  }

  /** Google handles both logging in and signing up; Supabase brings the person back to /login, which then moves on. */
  async function onGoogle() {
    if (busy) return;
    setStatus("");
    setStatusType("info");
    setBusy(true);
    try {
      // A plain address, so it matches the allowed list in Supabase; the wanted page waits in this tab.
      rememberGoogleNext(nextUrl);
      const back = `${window.location.origin}/login`;
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } });
      if (error) throw error;
      // The browser is on its way to Google; leave the button busy until it goes.
    } catch (err: unknown) {
      setError(
        typeof err === "object" && err && "message" in err
          ? String((err as { message: unknown }).message)
          : "Google sign-in could not start. Please try again."
      );
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    setStatus("");
    setStatusType("info");
    setBusy(true);

    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        setPassword("");
        nav(nextUrl, { replace: true });
        return;
      }

      if (mode === "signup") {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;

  const userId = data.user?.id;
  const session = data.session;

  // If email confirmation is enabled, there may be no active session yet.
  if (!userId || !session) {
    carryStatus.current = {
      message: `Check your email (${email}) to confirm your account, then log in here.`,
      type: "success",
    };
    setPassword("");
    setMode("login");
    return;
  }

  const { error: profileErr } = await supabase.from("profiles").insert({
    id: userId,
    full_name: fullName,
    role,
    use_case: useCase,
  });

  if (profileErr) {
    setError(`Account created, but onboarding save failed: ${profileErr.message}`);
    return;
  }

  carryStatus.current = { message: "Account created. You can log in now.", type: "success" };
  setPassword("");
  setMode("login");
  return;
}

      if (mode === "reset") {
        const redirectTo = `${window.location.origin}/auth/callback`;
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;

        setSuccess("Password reset email sent. Check your inbox.");
        return;
      }
    } catch (err: unknown) {
      const message =
        typeof err === "object" && err && "message" in err
          ? String((err as { message: unknown }).message)
          : "Authentication failed.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  const isSignup = mode === "signup";
  const isReset = mode === "reset";

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">{title}</h1>
        {reason && (
          <p role="status" className="auth-reason">
            {reason} Log in or sign up to continue.
          </p>
        )}
        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            aria-controls="auth-panel"
            className={mode === "login" ? "auth-tab auth-tab--active" : "auth-tab"}
            onClick={() => setMode("login")}
            disabled={busy}
          >
            Log in
          </button>
           
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            aria-controls="auth-panel"
            className={mode === "signup" ? "auth-tab auth-tab--active" : "auth-tab"}
            onClick={() => setMode("signup")}
            disabled={busy}
          >
            Sign up
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "reset"}
            aria-controls="auth-panel"
            className={mode === "reset" ? "auth-tab auth-tab--active" : "auth-tab"}
            onClick={() => setMode("reset")}
            disabled={busy}
          >
            Forgot
          </button>
        </div>

        <div id="auth-panel" role="tabpanel" aria-label={title}>
          {!isReset && (
            <>
              <button type="button" className="auth-btn auth-btn--google" onClick={() => void onGoogle()} disabled={busy}>
                <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
                  <path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.2z" />
                  <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.5 42.6 14.6 48 24 48z" />
                </svg>
                <span>Continue with Google</span>
              </button>
              <p className="auth-divider">
                <span>or use your email</span>
              </p>
            </>
          )}
          <form className="auth-form" onSubmit={onSubmit} aria-busy={busy}>
            <label className="auth-label" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              ref={emailRef}
              className="auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              autoComplete="email"
              required
            />

           {isSignup && (
              <>
                <label className="auth-label" htmlFor="auth-fullname">
                  Full name
                </label>
                <input
                  id="auth-fullname"
                  className="auth-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  type="text"
                  autoComplete="name"
                  required
                />

               
                
              </>
            )}

            {!isReset && (
              <>
                <label className="auth-label" htmlFor="auth-password">
                  Password
                </label>
                <input
                  id="auth-password"
                  ref={passwordRef}
                  className="auth-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                />
              </>
            )}

            <button className="auth-btn auth-btn--primary" type="submit" disabled={busy}>
              {busy ? "Working..." : title}
            </button>

           {/* {mode === "login" && (
              <button
                className="auth-btn auth-btn--ghost"
                type="button"
                onClick={() => setMode("reset")}
                disabled={busy}
              >
                I forgot my password
              </button>
            )} */}

            {status && (
              <div
                className={`auth-status auth-status--${statusType}`}
                role={statusType === "error" ? "alert" : "status"}
                aria-live={statusType === "error" ? "assertive" : "polite"}
              >
                {status}
              </div>
            )}
          </form>

         <div className="auth-footnote">
            By continuing you agree to the <Link to="/terms">terms of use</Link> and the{" "}
            <Link to="/privacy">privacy policy</Link>.<br />
            STEM-Accessibility is a research project. Questions or feedback? Email{" "}
            <a href="mailto:stem-accessibility@uw.edu">stem-accessibility@uw.edu</a>, browse the{" "}
            <a href="https://github.com/stem-accessibility/frontend" target="_blank" rel="noopener noreferrer">source code</a>,
            or{" "}
            <a href="https://github.com/stem-accessibility/frontend/issues/new" target="_blank" rel="noopener noreferrer">submit an issue</a>.
          </div> 
        </div>
      </div>
    </div>
  );
}

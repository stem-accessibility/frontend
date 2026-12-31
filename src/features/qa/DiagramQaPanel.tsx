import React, { useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useOptionalAuth } from "../../auth/AuthProvider";
import { apiFetch } from "../../lib/api";
import { normalizeDiagramType } from "../../imageTypes/diagramTypes";
import ReadAloudControls from "../../components/access-reps/ReadAloudControls";
import "./DiagramQaPanel.css";

type Props = {
  publicSlug: string;
  diagramType?: string | null;
};

type QaTurn = {
  id: string;
  question: string;
  answer: string;
  source: "local" | "ai";
};

function suggestedQuestionsFor(rawType?: string | null): string[] {
  const type = normalizeDiagramType(rawType);
  if (type === "chart") {
    return [
      "What are the maximum and minimum values?",
      "What is the average?",
      "How many rows and columns are in this chart?",
    ];
  }
  if (type === "circuit") {
    return [
      "What are the inputs, gates, and outputs?",
      "What are the Boolean expressions?",
      "Summarize what this circuit does.",
    ];
  }
  if (type === "described") {
    return [
      "Summarize the key takeaways from this figure.",
      "What details are most important to remember?",
    ];
  }
  return [
    "How many nodes and connections are there?",
    "Walk me through this figure step by step.",
  ];
}

const DiagramQaPanel: React.FC<Props> = ({ publicSlug, diagramType }) => {
  const id = useId();
  const location = useLocation();
  const { user, isLoading: authLoading } = useOptionalAuth();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const suggestions = suggestedQuestionsFor(diagramType);

  const submitQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q) {
      setStatus("");
      setError("Write a question before asking.");
      inputRef.current?.focus();
      return;
    }
    if (asking) return;
    setAsking(true);
    setError("");
    setStatus("Finding an answer…");
    try {
      const res = await apiFetch<{ answer: string; source: "local" | "ai" }>(
        `/p/${encodeURIComponent(publicSlug)}/ask`,
        {
          method: "POST",
          body: JSON.stringify({ question: q }),
        }
      );
      setTurns((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          question: q,
          answer: res.answer,
          source: res.source === "ai" ? "ai" : "local",
        },
        ...prev,
      ]);
      setQuestion("");
      setStatus("Answer ready.");
    } catch (err: any) {
      setStatus("");
      setError(err?.message || "Could not answer that question right now.");
    } finally {
      setAsking(false);
    }
  };

  const headingId = `${id}-heading`;
  const inputId = `${id}-question`;

  return (
    <section className="diagram-qa" aria-labelledby={headingId}>
      <h2 id={headingId}>Ask about this figure</h2>

      {!authLoading && !user ? (
        <p className="diagram-qa__hint">
          <Link
            to={`/login?next=${encodeURIComponent(location.pathname)}`}
            style={{ textDecoration: "underline" }}
          >
            Sign in
          </Link>{" "}
          to ask questions about this figure (including exact lookups and optional AI-assisted explanations).
        </p>
      ) : (
        <>
          <p className="diagram-qa__hint">
            Direct structural questions (counts, min/max/average, circuit inputs/outputs/truth tables) are answered
            directly from the figure data. Open-ended questions use an AI model with zero data retention and are
            labeled below.
          </p>

          <ul className="diagram-qa__suggestions" aria-label="Suggested questions">
            {suggestions.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={asking}
                  onClick={() => void submitQuestion(s)}
                >
                  {s}
                </button>
              </li>
            ))}
          </ul>

          <form
            className="diagram-qa__form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuestion(question);
            }}
          >
            <div className="diagram-qa__field">
              <label htmlFor={inputId}>Your question</label>
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                maxLength={500}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about values, connections, or what a part does…"
              />
            </div>
            <button type="submit" className="btn btn--outline" disabled={asking}>
              {asking ? "Asking…" : "Ask"}
            </button>
          </form>

          {error && (
            <p role="alert" className="diagram-qa__error">
              {error}
            </p>
          )}
          {status && (
            <p role="status" className="diagram-qa__status">
              {status}
            </p>
          )}

          {turns.length > 0 && (
            <ul className="diagram-qa__history" aria-label="Question and answer history">
              {turns.map((t, idx) => (
                <li key={t.id} className="diagram-qa__item">
                  <p className="diagram-qa__question">Question: {t.question}</p>
                  <p className="diagram-qa__answer">{t.answer}</p>
                  <p className="diagram-qa__source">
                    Source: {t.source === "ai" ? "AI-assisted (from figure data)" : "Figure data"}
                  </p>
                  <ReadAloudControls text={t.answer} label={`answer ${idx + 1}`} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
};

export default DiagramQaPanel;

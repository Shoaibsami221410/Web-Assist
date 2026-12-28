"use client";

import { useState } from "react";
import { CheckCircle, PaperPlaneRight } from "@phosphor-icons/react";

export function TeachMoment({
  unansweredIds,
  question,
  count,
  websiteId,
}: {
  unansweredIds: string[];
  question: string;
  count: number;
  websiteId: string;
}) {
  const [answer, setAnswer] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "learned">("idle");
  const [error, setError] = useState("");
  const inputId = `answer-${unansweredIds[0] ?? "question"}`;

  async function teach(event: React.FormEvent) {
    event.preventDefault();
    if (!answer.trim()) {
      setError("Write a clear, short answer before clicking Teach.");
      return;
    }
    setState("saving");
    setError("");
    try {
      const response = await fetch("/api/teach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ unansweredIds, websiteId, answer: answer.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save this answer. Try again.");
      setState("learned");
    } catch (caught) {
      setState("idle");
      setError(caught instanceof Error ? caught.message : "Could not save this answer. Try again.");
    }
  }

  return (
    <article
      className={`rounded-3xl border p-6 flex flex-col justify-between gap-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        state === "learned"
          ? "border-[#34D399]/50 bg-[#181818]"
          : "border-[#313131] bg-[#181818] hover:border-[#E8C547]/60"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-lg border px-2 py-1 caption-3 font-mono ${
              state === "learned"
                ? "border-[#34D399]/40 bg-[#1F1F1F] text-[#34D399]"
                : "border-[#313131] bg-[#1F1F1F] text-[#FBBF24]"
            }`}
          >
            {state === "learned" ? (
              <>
                <CheckCircle size={14} weight="fill" aria-hidden="true" />
                Learned
              </>
            ) : (
              <>Asked {count} {count === 1 ? "time" : "times"}</>
            )}
          </span>
        </div>

        <blockquote className="title-2 mt-4 mb-0 text-[#FFFFFF]">
          “{question}”
        </blockquote>

        {count > 1 && state !== "learned" ? (
          <p className="caption-5 mt-2 text-[#A1A1AA]">
            Similar visitor questions are grouped into one topic.
          </p>
        ) : null}
      </div>

      {state === "learned" ? (
        <p role="status" className="body-6 text-[#34D399]">
          Answer saved. Your assistant is indexing it now.
        </p>
      ) : (
        <form onSubmit={teach} noValidate className="grid gap-2">
          <label htmlFor={inputId} className="caption-4 text-[#A1A1AA]">
            Your answer
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              required
              minLength={1}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${inputId}-error` : undefined}
              value={answer}
              onChange={(event) => {
                setAnswer(event.target.value);
                if (error) setError("");
              }}
              placeholder="Write a clear, short answer"
              className="field-input body-6 min-w-0 flex-1"
            />
            <button
              type="submit"
              disabled={state === "saving"}
              className="btn-primary button-sm shrink-0"
            >
              <PaperPlaneRight size={14} weight="bold" aria-hidden="true" />
              {state === "saving" ? "Saving" : "Teach"}
            </button>
          </div>
          {error ? (
            <p id={`${inputId}-error`} className="caption-4 text-[#F87171]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </article>
  );
}

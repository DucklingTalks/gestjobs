"use client";

import { useState } from "react";

import { SubmitButton } from "@/components/form-buttons";
import { buttonStyles, fieldClass, labelClass } from "@/components/ui";

import { askApplicationQuestion, deleteAnswer, regenerateAnswer, saveAnswer } from "../actions";

export type SavedAnswer = {
  id: string;
  question: string;
  maxChars: number | null;
  answer: string;
  note: string;
};

/** Form to add a question the application asks. */
export function AskQuestionForm({ analysisId }: { analysisId: string }) {
  return (
    <form action={askApplicationQuestion} className="space-y-3">
      <input type="hidden" name="id" value={analysisId} />
      <label className={labelClass}>
        Question
        <textarea
          name="question"
          required
          maxLength={2000}
          rows={3}
          placeholder="Why do you want to work with us? / Describe a project you are proud of."
          className={fieldClass}
        />
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className={`${labelClass} sm:w-56`}>
          Character limit <span className="font-normal text-slate-500">(optional)</span>
          <input name="maxChars" inputMode="numeric" pattern="[0-9 .,]*" placeholder="e.g. 500" className={fieldClass} />
        </label>
        <SubmitButton pendingLabel="Writing… this can take a moment">Write the answer</SubmitButton>
      </div>
    </form>
  );
}

/** One question with its editable answer. */
export function AnswerItem({ item, aiEnabled }: { item: SavedAnswer; aiEnabled: boolean }) {
  const [value, setValue] = useState(item.answer);
  const [copied, setCopied] = useState(false);
  const dirty = value !== item.answer;
  const over = item.maxChars !== null && value.length > item.maxChars;

  return (
    <li id={`answer-${item.id}`} className="scroll-mt-20 rounded-lg border border-slate-200 p-4">
      <p className="whitespace-pre-wrap text-sm font-semibold text-slate-900">{item.question}</p>

      <form action={saveAnswer} className="mt-3 space-y-2">
        <input type="hidden" name="answerId" value={item.id} />
        <textarea
          name="answer"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={Math.min(14, Math.max(4, Math.ceil(value.length / 90)))}
          className={`${fieldClass} leading-relaxed`}
          aria-label={`Answer to: ${item.question}`}
        />
        {item.note ? (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-600/15">
            {item.note}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`text-xs ${over ? "font-medium text-red-700" : "text-slate-500"}`}>
            {value.length}
            {item.maxChars !== null ? ` / ${item.maxChars}` : ""} characters
            {over ? " — over the limit" : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonStyles.secondary}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(value);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? "Copied ✓" : "Copy"}
            </button>
            {dirty ? (
              <>
                <button type="button" className={buttonStyles.secondary} onClick={() => setValue(item.answer)}>
                  Discard changes
                </button>
                <SubmitButton pendingLabel="Saving…">Save answer</SubmitButton>
              </>
            ) : null}
          </div>
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        {aiEnabled ? (
          <form action={regenerateAnswer}>
            <input type="hidden" name="answerId" value={item.id} />
            <SubmitButton
              variant="secondary"
              pendingLabel="Rewriting…"
              confirmMessage={dirty ? "Rewrite this answer? Your unsaved edits will be lost." : undefined}
            >
              Rewrite with AI
            </SubmitButton>
          </form>
        ) : (
          <span />
        )}
        <form action={deleteAnswer}>
          <input type="hidden" name="answerId" value={item.id} />
          <SubmitButton variant="dangerLink" pendingLabel="Removing…" confirmMessage="Remove this question and its answer?">
            Remove
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}

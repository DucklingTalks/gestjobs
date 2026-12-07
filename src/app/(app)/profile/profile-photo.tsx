"use client";

import { useEffect, useState } from "react";

import { SubmitButton } from "@/components/form-buttons";
import { Card } from "@/components/ui";

import { removeProfilePhoto, uploadProfilePhoto } from "./actions";

const MAX_BYTES = 2 * 1024 * 1024;

/** Optional photo printed on the tailored CV. It is never sent to the AI. */
export function ProfilePhoto({ url }: { url: string | null }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // A saved or removed photo replaces the local preview.
  useEffect(() => setPreview(null), [url]);

  const shown = preview ?? url;

  return (
    <div id="photo" className="scroll-mt-20">
      <Card
        title="CV photo (optional)"
        description="Printed beside your name on tailored CVs. It is never sent to the AI. Many ATS ignore photos, and some countries expect CVs without one: you can download each CV with or without it."
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 ring-1 ring-inset ring-slate-200">
            {shown ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed or local object URL
              <img src={shown} alt="Your CV photo" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs text-slate-500">No photo</span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <form action={uploadProfilePhoto} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png"
                required
                aria-label="Choose a photo"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  setProblem(null);
                  setPreview(null);
                  if (!file) return;
                  if (file.size > MAX_BYTES) {
                    setProblem("The photo must be 2 MB or smaller.");
                    event.target.value = "";
                    return;
                  }
                  setPreview(URL.createObjectURL(file));
                }}
                className="block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
              />
              <SubmitButton pendingLabel="Uploading…" className="shrink-0">
                {url ? "Replace photo" : "Upload photo"}
              </SubmitButton>
            </form>
            {problem ? (
              <p role="alert" className="text-sm text-red-700">
                {problem}
              </p>
            ) : (
              <p className="text-xs text-slate-500">JPG or PNG, up to 2 MB. A square, head-and-shoulders photo works best.</p>
            )}
            {url ? (
              <form action={removeProfilePhoto}>
                <SubmitButton variant="dangerLink" pendingLabel="Removing…" confirmMessage="Remove your CV photo?">
                  Remove photo
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  );
}

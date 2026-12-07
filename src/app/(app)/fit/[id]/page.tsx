import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { SubmitButton } from "@/components/form-buttons";
import { fitLabel, FitScoreHero } from "@/components/fit-score";
import { buttonStyles, Card, formatDateTime, PageHeader, PageShell } from "@/components/ui";
import { resolveAi } from "@/lib/ai/access";
import { tailoredCvSchema } from "@/lib/ai/fit";
import { applyKeywords, parseStoredKeywords } from "@/lib/ats/cv";
import { profileEvidence } from "@/lib/ats/keywords";
import { loadPhotoPath, signedPhotoUrl } from "@/lib/cv/photo";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_COLUMNS, profileFromRow } from "@/lib/validation/profile";

import { deleteAnalysis, generateFitDocuments, reanalyzeFit } from "../actions";
import { CoverLetterEditor } from "./cover-letter";
import { CvPreview } from "./cv-preview";
import { KeywordsCard } from "./keywords";
import { AnswerItem, AskQuestionForm } from "./questions";

export const metadata: Metadata = { title: "Fit analysis" };

export default async function FitAnalysisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: analysis }, { data: profileRow }, { data: answers }] = await Promise.all([
    supabase
      .from("fit_analyses")
      .select(
        "id, application_id, job_title, company, job_source_url, job_text, language, score, summary, strengths, gaps, cover_letter, cv, keywords, model, created_at",
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("fit_answers")
      .select("id, question, max_chars, answer, note, updated_at")
      .eq("analysis_id", id)
      .eq("user_id", user.id)
      .order("created_at"),
  ]);
  if (!analysis) notFound();

  const profile = profileFromRow(profileRow);
  const aiEnabled = (await resolveAi(supabase, user)).ok;
  const photoUrl = await signedPhotoUrl(supabase, await loadPhotoPath(supabase, user.id));
  // Low fits skip the documents until the candidate asks for them.
  const hasDocuments = analysis.cover_letter.trim() !== "";
  const keywords = parseStoredKeywords(analysis.keywords);
  const parsedCv = tailoredCvSchema.safeParse(analysis.cv);
  const cv = parsedCv.success ? { success: true as const, data: applyKeywords(parsedCv.data, keywords) } : parsedCv;
  const contact = {
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    location: profile.location,
    links: profile.links,
  };

  return (
    <PageShell width="5xl">
      <PageHeader
        breadcrumb={{ href: "/fit", label: "Job fit" }}
        title={analysis.job_title || "Fit analysis"}
        description={[analysis.company, `Analysed ${formatDateTime(analysis.created_at)}`].filter(Boolean).join(" · ")}
        actions={
          <>
            <Link href="/fit" className={buttonStyles.secondary}>
              <span aria-hidden="true">+</span> New analysis
            </Link>
            {analysis.application_id ? (
              <Link href={`/applications/${analysis.application_id}`} className={buttonStyles.primary}>
                View application
              </Link>
            ) : (
              <Link href={`/applications/new?fromFit=${analysis.id}`} className={buttonStyles.primary}>
                Add as application
              </Link>
            )}
          </>
        }
      />

      <div className="space-y-6">
        <Card>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <FitScoreHero score={analysis.score} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{fitLabel(analysis.score)}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{analysis.summary}</p>
              {!analysis.application_id && analysis.score >= 5 ? (
                <p className="mt-3 text-sm">
                  <Link href={`/applications/new?fromFit=${analysis.id}`} className={buttonStyles.link}>
                    Worth applying? Add it to your applications →
                  </Link>
                </p>
              ) : null}
            </div>
          </div>

          {analysis.strengths.length || analysis.gaps.length ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <ReasonList tone="fit" title="Fit" subtitle="Why you match" items={analysis.strengths} />
              <ReasonList tone="gap" title="Gap" subtitle="What may hold you back" items={analysis.gaps} />
            </div>
          ) : null}

          {aiEnabled ? (
            <div
              id="rerun"
              className="mt-6 flex scroll-mt-20 flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-slate-600">
                {analysis.gaps.length ? (
                  <>
                    Have experience that covers these gaps but isn&apos;t in your profile?{" "}
                    <Link href={`/profile/interview?analysis=${analysis.id}`} className={buttonStyles.link}>
                      Tell the AI interviewer →
                    </Link>
                  </>
                ) : (
                  "Updated your profile since this analysis?"
                )}
              </p>
              <form action={reanalyzeFit} className="shrink-0">
                <input type="hidden" name="id" value={analysis.id} />
                <SubmitButton variant="secondary" pendingLabel="Analysing… this can take a minute">
                  Re-run with my current profile
                </SubmitButton>
              </form>
            </div>
          ) : null}
        </Card>

        {keywords.length ? (
          <KeywordsCard analysisId={analysis.id} keywords={keywords} profileTerms={[...new Set(profileEvidence(profile).terms)]} />
        ) : null}

        {hasDocuments ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card title="Cover letter" description="Edit it freely; your changes are saved here.">
              <CoverLetterEditor id={analysis.id} initial={analysis.cover_letter} />
            </Card>

            <Card
              title="Tailored CV"
              description="Built only from your profile, reordered and rephrased for this role."
              actions={
                cv.success ? (
                  <div className="flex flex-col items-end gap-1">
                    <a href={`/fit/${analysis.id}/cv`} className={buttonStyles.primary} download>
                      Download PDF
                    </a>
                    {photoUrl ? (
                      <a href={`/fit/${analysis.id}/cv?photo=0`} className={`text-xs ${buttonStyles.link}`} download>
                        Without photo
                      </a>
                    ) : null}
                  </div>
                ) : null
              }
            >
              {cv.success ? (
                <CvPreview cv={cv.data} contact={contact} language={analysis.language} photoUrl={photoUrl} />
              ) : (
                <p className="text-sm text-slate-500">This CV could not be displayed. Run the analysis again.</p>
              )}
            </Card>
          </div>
        ) : (
          <Card title="Cover letter and tailored CV">
            <p className="text-sm text-slate-700">
              With a fit of {analysis.score}/10, the cover letter and CV were not written automatically.
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              Do you want to generate the CV and cover letter anyway?
            </p>
            <form action={generateFitDocuments} className="mt-4">
              <input type="hidden" name="id" value={analysis.id} />
              <SubmitButton pendingLabel="Writing… this can take a minute">Generate CV and cover letter</SubmitButton>
            </form>
          </Card>
        )}

        <div id="questions" className="scroll-mt-20">
          <Card
            title="Application questions"
            description="Paste a question the application form asks. The AI answers it from your profile and this posting, without inventing anything."
          >
            {answers?.length ? (
              <ul className="mb-6 space-y-4">
                {answers.map((row) => (
                  <AnswerItem
                    // Remount after a save or rewrite so the editor shows the stored text.
                    key={`${row.id}-${row.updated_at}`}
                    aiEnabled={aiEnabled}
                    item={{
                      id: row.id,
                      question: row.question,
                      maxChars: row.max_chars,
                      answer: row.answer,
                      note: row.note,
                    }}
                  />
                ))}
              </ul>
            ) : null}
            {aiEnabled ? (
              <AskQuestionForm analysisId={analysis.id} />
            ) : (
              <p className="text-sm text-slate-600">
                <Link href="/settings" className={buttonStyles.link}>
                  Add your AI API key in Settings
                </Link>{" "}
                to answer application questions.
              </p>
            )}
          </Card>
        </div>

        <Card title="Job posting">
          <details>
            <summary className="cursor-pointer text-sm font-medium text-accent-700">Show the analysed text</summary>
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-slate-50 p-4 text-xs text-slate-700">
              {analysis.job_text}
            </pre>
          </details>
          {analysis.job_source_url ? (
            <p className="mt-3 text-sm">
              <a href={analysis.job_source_url} target="_blank" rel="noreferrer" className={buttonStyles.link}>
                Open original posting ↗
              </a>
            </p>
          ) : null}
        </Card>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Generated with {analysis.model || "AI"}. Review everything before sending it.</span>
          <form action={deleteAnalysis}>
            <input type="hidden" name="id" value={analysis.id} />
            <SubmitButton
              variant="dangerLink"
              pendingLabel="Deleting…"
              confirmMessage="Delete this analysis, its cover letter, tailored CV and answers?"
            >
              Delete analysis
            </SubmitButton>
          </form>
        </div>
      </div>
    </PageShell>
  );
}

const reasonTones = {
  fit: { box: "bg-emerald-50/60 ring-emerald-600/15", title: "text-emerald-800", icon: "text-emerald-600", mark: "✓" },
  gap: { box: "bg-amber-50/60 ring-amber-600/15", title: "text-amber-800", icon: "text-amber-600", mark: "!" },
} as const;

function ReasonList({
  tone,
  title,
  subtitle,
  items,
}: {
  tone: keyof typeof reasonTones;
  title: string;
  subtitle: string;
  items: string[];
}) {
  const t = reasonTones[tone];
  return (
    <section className={`rounded-xl p-4 ring-1 ring-inset ${t.box}`} aria-label={`${title}: ${subtitle}`}>
      <h2 className={`text-sm font-semibold ${t.title}`}>
        {title} <span className="font-normal text-slate-500">· {subtitle}</span>
      </h2>
      {items.length ? (
        <ul className="mt-2 space-y-2">
          {items.map((item, index) => (
            <li key={index} className="flex gap-2 text-sm leading-relaxed text-slate-700">
              <span aria-hidden="true" className={`mt-px w-3 shrink-0 text-center font-bold ${t.icon}`}>
                {t.mark}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Nothing significant.</p>
      )}
    </section>
  );
}

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/client", () => ({ generateJson: vi.fn() }));

import { answerApplicationQuestion, answerSchema, parseAnswerLimit } from "@/lib/ai/answers";
import { generateJson } from "@/lib/ai/client";
import { profileSchema } from "@/lib/validation/profile";

const mocked = vi.mocked(generateJson);
const ai = { provider: "anthropic" as const, apiKey: "test", baseURL: "https://api.anthropic.com", model: "claude-haiku-5-5" };
const profile = profileSchema.parse({ email: "ana@example.com", phone: "+598 99 123 456", skills: ["React"] });
const context = {
  jobText: "We need a React developer.",
  jobTitle: "Frontend Developer",
  company: "Acme",
  language: "es",
  summary: "Good fit.",
  strengths: ["React"],
  gaps: ["No Go experience"],
};

beforeEach(() => mocked.mockReset());

describe("answerSchema", () => {
  it("rejects answers over the character limit so the model gets a repair turn", () => {
    expect(answerSchema(10).safeParse({ answer: "a".repeat(11) }).success).toBe(false);
    expect(answerSchema(10).safeParse({ answer: "a".repeat(10) }).success).toBe(true);
    expect(answerSchema(null).safeParse({ answer: "a".repeat(5000) }).success).toBe(true);
  });

  it("defaults the note and requires an answer", () => {
    expect(answerSchema(null).parse({ answer: "Yes." }).note).toBe("");
    expect(answerSchema(null).safeParse({ answer: "  " }).success).toBe(false);
  });
});

describe("parseAnswerLimit", () => {
  it("treats a blank limit as none", () => {
    expect(parseAnswerLimit("")).toEqual({ ok: true, value: null });
    expect(parseAnswerLimit(null)).toEqual({ ok: true, value: null });
  });

  it("accepts whole numbers with separators", () => {
    expect(parseAnswerLimit("1.500")).toEqual({ ok: true, value: 1500 });
    expect(parseAnswerLimit(" 500 ")).toEqual({ ok: true, value: 500 });
  });

  it("rejects values out of range or not numbers", () => {
    expect(parseAnswerLimit("10").ok).toBe(false);
    expect(parseAnswerLimit("abc").ok).toBe(false);
    expect(parseAnswerLimit("99999").ok).toBe(false);
  });
});

describe("answerApplicationQuestion", () => {
  it("sends the profile without contact details, the posting, the gaps and the limit", async () => {
    mocked.mockResolvedValue({ ok: true, data: { answer: "Porque…", note: "" } });
    await answerApplicationQuestion(ai, profile, context, "¿Por qué quieres trabajar aquí?", 500);

    const { prompt } = mocked.mock.calls[0][0];
    expect(prompt).toContain("¿Por qué quieres trabajar aquí?");
    expect(prompt).toContain("We need a React developer.");
    expect(prompt).toContain("No Go experience");
    expect(prompt).toContain("<max_chars>500</max_chars>");
    expect(prompt).toContain("<posting_language>es</posting_language>");
    expect(prompt).not.toContain("ana@example.com");
    expect(prompt).not.toContain("+598");
  });

  it("omits the limit when there is none", async () => {
    mocked.mockResolvedValue({ ok: true, data: { answer: "Yes.", note: "" } });
    await answerApplicationQuestion(ai, profile, context, "Can you work remotely?", null);
    expect(mocked.mock.calls[0][0].prompt).not.toContain("max_chars");
  });
});

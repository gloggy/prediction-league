"use server";

import { getCurrentUser, isAdmin } from "@/lib/auth";
import { adminCreateQuestion, getCategories } from "@/lib/data";
import { revalidatePath } from "next/cache";
import { jlmWallClockToUtcIso } from "@/lib/time";
import { getDb } from "@/lib/db";
import type { ResolutionMeta } from "@/lib/types";

export type AIQuestion = {
  id: string; // generated client-side for keys
  text_he: string;
  options: string[];
  opens_at: string;
  closes_at: string;
  resolves_at: string;
  // Optional structured hint for a keyless deterministic resolver (weather/
  // crypto). Parsed from the model's JSON string; null for everything else.
  resolution_meta?: ResolutionMeta | null;
};

// The model emits resolution_meta as a JSON string (or ""). Parse + lightly
// validate it into a structured object the resolvers can read, else null.
function parseResolutionMeta(raw: unknown): ResolutionMeta | null {
  if (raw && typeof raw === "object") return (raw as ResolutionMeta).type ? (raw as ResolutionMeta) : null;
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const m = JSON.parse(raw);
    if (m && typeof m === "object" && typeof m.type === "string") return m as ResolutionMeta;
  } catch { /* not valid JSON → no meta */ }
  return null;
}

// Tokenizer and cleaning helper for Hebrew/English Jaccard Similarity
function cleanHebrewWord(word: string): string {
  let cleaned = word.toLowerCase().replace(/[^\u0590-\u05fe\w]/g, "");
  // Strip common Hebrew prefixes (ב, ה, ל, מ, ש, ו, כ) for words >= 4 chars
  if (cleaned.length >= 4) {
    if (/^[והבלמשכ]/.test(cleaned)) {
      cleaned = cleaned.substring(1);
    }
  }
  return cleaned;
}

function getTokens(text: string): Set<string> {
  const words = text.split(/\s+/);
  const tokens = new Set<string>();
  for (const w of words) {
    const cleaned = cleanHebrewWord(w);
    if (cleaned.length > 1) {
      tokens.add(cleaned);
    }
  }
  return tokens;
}

function calculateJaccardSimilarity(textA: string, textB: string): number {
  const tokensA = getTokens(textA);
  const tokensB = getTokens(textB);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      intersection++;
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  return intersection / union;
}

async function extractKeywords(topic: string, categoryName: string, apiKey: string): Promise<string[]> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "mistralai/mistral-nemo",
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "keywords_result",
            strict: true,
            schema: {
              type: "object",
              properties: {
                keywords: { type: "array", items: { type: "string" } }
              },
              required: ["keywords"],
              additionalProperties: false
            }
          }
        },
        messages: [
          {
            role: "system",
            content: "You are a translation and keyword extraction assistant. Given a topic and a category, generate a JSON list of 5-8 highly relevant search terms, key players, organizations, synonyms, or English/Hebrew translations of keywords related to this topic."
          },
          {
            role: "user",
            content: `Topic: "${topic}"\nCategory: "${categoryName}"`
          }
        ]
      })
    });
    if (!res.ok) return [topic];
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim() || "";
    const result = JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\\s*```$/i, ""));
    return Array.isArray(result.keywords) ? result.keywords : [topic];
  } catch (e) {
    console.error("Failed to extract keywords:", e);
    return [topic];
  }
}

export async function generateQuestionsAction(topic: string, categoryId: number, count: number = 5, existingTexts: string[] = []) {
  const u = await getCurrentUser();
  if (!isAdmin(u)) throw new Error("Unauthorized");

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("Missing OPENROUTER_API_KEY environment variable. Please add it to your .env.local file.");

  const cats = await getCategories();
  const cat = cats.find(c => c.id === categoryId);
  if (!cat) throw new Error("Invalid category");

  // Step 1: Extract keywords using Mistral-Nemo
  const keywords = await extractKeywords(topic, cat.name_he, apiKey);
  const searchTerms = Array.from(new Set([topic, ...keywords]));

  // Step 2: Fetch all database questions and rank them using Jaccard Similarity
  const db = await getDb();
  const dbQuestions = db.questions ?? [];

  const matchedQuestions = dbQuestions
    .map((q) => {
      // Find the maximum Jaccard similarity score against the topic or any extracted keyword
      const score = Math.max(
        calculateJaccardSimilarity(q.text_he, topic),
        ...keywords.map((kw) => calculateJaccardSimilarity(q.text_he, kw))
      );
      return { text: q.text_he, score };
    })
    .filter((q) => q.score > 0.05) // filter out completely unrelated questions
    .sort((a, b) => b.score - a.score)
    .slice(0, 20); // pass the top 20 most similar questions to keep prompt context scaleable

  const combinedAvoidance = Array.from(new Set([
    ...existingTexts,
    ...matchedQuestions.map(mq => mq.text)
  ]));

  const now = new Date().toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" });

  const existingAvoidance = combinedAvoidance.length > 0
    ? `\nCRITICAL: DO NOT generate any of the following questions (or highly similar ones):\n${combinedAvoidance.map(t => `- "${t}"`).join('\n')}
Note: While you must not repeat these questions, VARIATIONS are allowed and encouraged. For example, if an existing question asks who wins a match, you are allowed to ask about the score, top scorer, or yellow cards.\n`
    : "";

  const prompt = `You are an expert prediction market creator.
Generate exactly ${count} binary (Yes/No) or multi-choice prediction questions about: "${topic}".
They must be relevant, unambiguous, and resolve clearly based on public information.${existingAvoidance}
Category: ${cat.name_he}

Current Date and Time in Israel: ${now}

For each question, provide:
- text_he: The question text in engaging, native-sounding Hebrew. DO NOT use dry, direct translations like "Will A beat B". Use exciting, dramatic, or natural phrasing (e.g. "האם ריאל מדריד תצליח לשבור את הקללה ותנצח את ברצלונה?").
- options: An array of 2 to 4 possible answers in Hebrew (e.g., ["ריאל מדריד", "ברצלונה", "תיקו"]).
- opens_at: Date when voting starts.
- closes_at: Date when voting closes (must be strictly BEFORE the event starts).
- resolves_at: Date when the event is expected to happen and can be resolved.
  IMPORTANT TIME RULE: You must translate the event's actual time to local Israel Time (Jerusalem time). For sports matches, \`resolves_at\` MUST be set to approximately 90 to 120 minutes AFTER the match ends. DO NOT default to 05:00 or 10:00.
- resolution_meta: USUALLY an empty string "". ONLY for a binary Yes/No question that is purely about WEATHER or a CRYPTO price, and where options are יש/אין-style "כן"/"לא", set it to a compact JSON string describing the exact measurable condition the "כן" answer needs:
  • weather: {"type":"weather","location":"<city in English>","date":"YYYY-MM-DD","metric":"precipitation"|"temp_max"|"temp_min"|"wind","op":">"|">="|"<"|"<=","value":<number, mm/°C/kmh>}  e.g. "ירד גשם מחר בתל אביב?" → {"type":"weather","location":"Tel Aviv","date":"2026-06-15","metric":"precipitation","op":">","value":0}
  • crypto: {"type":"crypto_price","coin":"bitcoin","currency":"usd","op":">"|"<","value":<number>,"date":"YYYY-MM-DD"(optional)}  e.g. "האם הביטקוין יעבור 100K$ עד מחר?" → {"type":"crypto_price","coin":"bitcoin","currency":"usd","op":">","value":100000}
  • fx (currency): {"type":"fx","base":"USD","quote":"ILS","op":">"|"<","value":<number>,"date":"YYYY-MM-DD"}  e.g. "שער הדולר יעבור 3.75 ₪?" → {"type":"fx","base":"USD","quote":"ILS","op":">","value":3.75}
  If the question is NOT a clean fx/crypto/weather Yes/No, or you cannot express the exact condition, return "".
- estimatedYesProbability: your honest estimate (0..1) that the FIRST option is what happens.

QUALITY RULES — questions that break these are rejected:
1. Genuinely UNCERTAIN: the first option's real chance is ~30–70%. Never ask something whose answer is obvious (that is exactly why "USD below 3.60" when it is really 3.71 is a bad question).
2. NUMERIC thresholds (currency/crypto/price/score): FIRST use web search to confirm the CURRENT real value, then pick a threshold only a small, plausible move away from it — never one detached from reality.
3. TIMING matches the wording ("today"→within a day, "this week"→within a week, "this month"→within the month), and closes_at is in the FUTURE.

CRITICAL: Format all dates EXACTLY as YYYY-MM-DDTHH:MM (e.g. 2026-06-15T20:00).

Return valid JSON according to the schema.`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "deepseek/deepseek-chat",
      plugins: [{ id: "web" }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "creator_questions",
          strict: true,
          schema: {
            type: "object",
            properties: {
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    text_he: { type: "string" },
                    options: { type: "array", items: { type: "string" } },
                    opens_at: { type: "string" },
                    closes_at: { type: "string" },
                    resolves_at: { type: "string" },
                    resolution_meta: { type: "string", description: "JSON string for fx/crypto/weather Yes/No questions, else empty string \"\"" },
                    estimatedYesProbability: { type: "number", description: "0..1 — honest chance the first option happens; aim 0.3–0.7" }
                  },
                  required: ["text_he", "options", "opens_at", "closes_at", "resolves_at", "resolution_meta", "estimatedYesProbability"],
                  additionalProperties: false
                }
              }
            },
            required: ["questions"],
            additionalProperties: false
          }
        }
      },
      messages: [
        { role: "system", content: "You are a precise prediction market generator." },
        { role: "user", content: prompt }
      ]
    })
  });

  if (!res.ok) {
    throw new Error(`OpenRouter error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  const text = data.choices[0].message.content;
  const parsed = JSON.parse(text);

  // Soft quality gate: drop the obviously-bad candidates before they reach the
  // admin (near-certain answers, or a close time already in the past). The admin
  // still reviews/edits the rest, so we keep the threshold lenient.
  const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  const okTiming = (q: any) => {
    if (![q.opens_at, q.closes_at].every((s: any) => DT.test(s))) return true; // let the editor fix odd formats
    const o = Date.parse(q.opens_at), c = Date.parse(q.closes_at);
    return o < c && c > Date.now();
  };
  const okUncertain = (q: any) => {
    const p = Number(q.estimatedYesProbability);
    return Number.isNaN(p) || (p >= 0.15 && p <= 0.85);
  };

  return parsed.questions
    .filter((q: any) => okTiming(q) && okUncertain(q))
    .map((q: any) => ({
      ...q,
      resolution_meta: parseResolutionMeta(q.resolution_meta),
      id: Math.random().toString(36).substring(7)
    })) as AIQuestion[];
}

export async function approveAIQuestionAction(q: AIQuestion, categoryId: number, isMarket: boolean, selfResolve: boolean) {
  const u = await getCurrentUser();
  if (!isAdmin(u)) throw new Error("Unauthorized");

  // Validate before inserting — the admin can freely edit the AI's fields, so
  // guard against a malformed question reaching the DB: 2+ answers and a sane
  // window (opens < closes <= resolves).
  const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  const cleanOptions = q.options.map((t) => t.trim()).filter(Boolean);
  if (cleanOptions.length < 2) throw new Error("צריך לפחות 2 תשובות לשאלה.");
  if (![q.opens_at, q.closes_at, q.resolves_at].every((s) => DT.test(s))) throw new Error("פורמט תאריך/שעה לא תקין.");
  const ot = Date.parse(jlmWallClockToUtcIso(q.opens_at));
  const ct = Date.parse(jlmWallClockToUtcIso(q.closes_at));
  const rt = Date.parse(jlmWallClockToUtcIso(q.resolves_at));
  if (!(ot < ct) || !(rt >= ct)) throw new Error("סדר הזמנים שגוי: פתיחה < סגירה ≤ הכרעה.");

  const options = cleanOptions.map((text_he, i) => ({ id: String.fromCharCode(97 + i), text_he }));

  await adminCreateQuestion({
    text_he: q.text_he,
    category_id: categoryId,
    options,
    opens_at: jlmWallClockToUtcIso(q.opens_at),
    closes_at: jlmWallClockToUtcIso(q.closes_at),
    resolves_at: jlmWallClockToUtcIso(q.resolves_at),
    is_market: isMarket,
    resolution: selfResolve ? "consensus" : "external",
    // Deterministic-resolver hint only matters for agent-resolved (external)
    // questions; consensus polls settle by crowd vote, so leave them null.
    resolution_meta: selfResolve ? null : parseResolutionMeta(q.resolution_meta),
  });

  revalidatePath("/admin");
  revalidatePath("/today");
  revalidatePath("/market");
}

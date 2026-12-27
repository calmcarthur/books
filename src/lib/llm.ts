/**
 * Minimal vision/JSON client over whichever provider has a key configured:
 * GEMINI_API_KEY (free tier from Google AI Studio; optionally GEMINI_MODEL),
 * ANTHROPIC_API_KEY (optionally ANTHROPIC_MODEL) or OPENAI_API_KEY (optionally OPENAI_MODEL).
 */

type Provider = "gemini" | "anthropic" | "openai";

export function llmProvider(): Provider | null {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.OPENAI_API_KEY) return "openai";
  return null;
}

export type ImageInput = { mediaType: string; base64: string };

export function parseDataUrl(dataUrl: string): ImageInput | null {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  return m ? { mediaType: m[1], base64: m[2] } : null;
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("The model didn’t return JSON.");
  const body = text.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (err) {
    // Models sometimes drop the wrapper and send bare comma-separated objects.
    try {
      return JSON.parse(`[${body}]`);
    } catch {
      throw err;
    }
  }
}

export async function askJson(prompt: string, images: ImageInput[] = []): Promise<unknown> {
  const provider = llmProvider();
  if (!provider) throw new Error("No LLM key configured (set GEMINI_API_KEY, ANTHROPIC_API_KEY or OPENAI_API_KEY).");

  const signal = AbortSignal.timeout(55_000);
  if (provider === "gemini") {
    const parts = [
      ...images.map((img) => ({ inline_data: { mime_type: img.mediaType, data: img.base64 } })),
      { text: prompt },
    ];
    // Google retires model names regularly; the "-latest" aliases keep scanning alive when that happens.
    const models = [...new Set([process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest"])];
    let lastError = "Gemini request failed";
    for (const model of models) {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        signal,
        headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        const text = (data.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
        return extractJson(text);
      }
      lastError = data?.error?.message ?? `Gemini error ${res.status}`;
      const retired = res.status === 404 || /no longer available|not found|deprecated/i.test(lastError);
      if (!retired && res.status !== 429 && res.status !== 503) break;
    }
    throw new Error(lastError);
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY!,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5",
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: [
              ...images.map((img) => ({
                type: "image",
                source: { type: "base64", media_type: img.mediaType, data: img.base64 },
              })),
              { type: "text", text: prompt },
            ],
          },
        ],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error?.message ?? `Anthropic error ${res.status}`);
    const text = (data.content ?? []).map((c: { text?: string }) => c.text ?? "").join("");
    return extractJson(text);
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((img) => ({
              type: "image_url",
              image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
            })),
          ],
        },
      ],
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? `OpenAI error ${res.status}`);
  return extractJson(data.choices?.[0]?.message?.content ?? "");
}

export type BookGuess = {
  title: string;
  authors: string;
  genre: string | null;
  series: string | null;
  seriesNumber: number | null;
  isClassic: boolean;
};

const FIELD_RULES = (genres: string[]) => `For each book give:
- "title": the book's real, correctly spelled title (no subtitle unless it's usually included)
- "authors": the author's full name as usually credited (comma-separate co-authors)
- "genre": exactly ONE genre, chosen from this list when one fits: ${JSON.stringify(genres)}. Only invent a new short genre if none fit.
- "series": the series name if it belongs to a well-known series, else null
- "seriesNumber": its number in that series, else null
- "isClassic": true only if it's widely regarded as a literary classic`;

function cleanGuess(raw: unknown): BookGuess | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown): string | null => {
    if (Array.isArray(v)) return str(v.filter((x) => typeof x === "string").join(", "));
    return typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : null;
  };
  const title = str(r.title);
  if (!title) return null;
  const n = Number(r.seriesNumber);
  return {
    title,
    authors: str(r.authors) ?? str(r.author) ?? "",
    genre: str(r.genre),
    series: str(r.series),
    seriesNumber: r.seriesNumber != null && Number.isFinite(n) ? n : null,
    isClassic: r.isClassic === true,
  };
}

export async function readBooksFromPhoto(image: ImageInput, genres: string[]): Promise<BookGuess[]> {
  const prompt = `This is a photo of books — spines on a shelf, a stack seen from the top or side, or covers.
Identify every book whose title you can read or confidently infer. Ignore anything that isn't a book.
If there are several physical copies of the same book, list it once per copy.
${FIELD_RULES(genres)}

Respond with JSON only: {"books": [ ... ]}, in the order they appear (left to right, top to bottom).`;
  const out = (await askJson(prompt, [image])) as { books?: unknown[] };
  return (out.books ?? []).map(cleanGuess).filter((b): b is BookGuess => b !== null);
}

export async function identifyBooks(lines: string[], genres: string[]): Promise<BookGuess[]> {
  const prompt = `Each line below is a book someone owns or wants to add — typed quickly, so titles may be lowercase, misspelled, abbreviated, or include the author.
Work out which book each line most likely means (the best-known book by that title unless the line says otherwise).
${FIELD_RULES(genres)}

Lines:
${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}

Respond with JSON only: {"books": [ ... ]} — exactly one entry per line, in the same order.`;
  const out = (await askJson(prompt, [])) as { books?: unknown[] };
  return (out.books ?? []).map(cleanGuess).filter((b): b is BookGuess => b !== null);
}

export async function classifyBook(
  title: string,
  authors: string,
  genres: string[],
  authorHint: string[] = [],
): Promise<BookGuess | null> {
  const hint = authorHint.length
    ? `\nThis library files other books by this author under: ${authorHint.join(", ")}. Prefer that unless this book clearly differs.`
    : "";
  const prompt = `The book is "${title}" by ${authors || "an unknown author"}.
${FIELD_RULES(genres)}${hint}

Respond with JSON only: {"book": { ... }}.`;
  const out = (await askJson(prompt)) as { book?: unknown };
  return cleanGuess(out.book);
}

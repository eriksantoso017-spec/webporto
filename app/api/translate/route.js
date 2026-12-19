import { NextResponse } from "next/server";
import { getPostById } from "@/lib/markdown";
import { educationList, experienceList } from "@/data/portfolioData";

export const dynamic = "force-dynamic";

// In-memory server cache keyed by `${slug}:${targetLang}:${contentSignature}`
const translationCache = new Map();
const MAX_CHUNK_LENGTH = 1600;

function getTextSignature(raw = "") {
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) | 0;
  }
  return `${raw.length}_${hash}`;
}

function getContentSignature(post) {
  const raw = `${post.title || ""}|${post.excerpt || ""}|${post.content || ""}`;
  return getTextSignature(raw);
}

async function translateEducationSection(targetLang = "en") {
  const signature = getTextSignature(
    JSON.stringify({ educationList, experienceList })
  );
  const cacheKey = `section:education:${targetLang}:${signature}`;

  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  const normalizeYear = (year = "") =>
    year
      .replace(/\bsekarang\b/gi, "Present")
      .replace(/\bkini\b/gi, "Present")
      .replace(/\bmei\b/gi, "May")
      .replace(/\bagu\b/gi, "Aug")
      .replace(/\bokt\b/gi, "Oct")
      .replace(/\bdes\b/gi, "Dec");

  const [translatedEducation, translatedExperiences] = await Promise.all([
    Promise.all(
      educationList.map(async (edu) => {
        const degree = edu.degree_en
          ? edu.degree_en
          : (await translateChunk(edu.degree || "", targetLang)).translated ||
            edu.degree;
        const institution = edu.institution_en || edu.institution;
        return {
          ...edu,
          degree,
          institution,
          year: edu.year_en || normalizeYear(edu.year),
        };
      })
    ),
    Promise.all(
      experienceList.map(async (exp) => {
        const [titleRes, descRes] = await Promise.all([
          exp.title_en
            ? Promise.resolve({ translated: exp.title_en })
            : translateChunk(exp.title || "", targetLang),
          exp.description_en
            ? Promise.resolve({ translated: exp.description_en })
            : translateChunk(exp.description || "", targetLang),
        ]);
        return {
          ...exp,
          title: titleRes.translated || exp.title,
          company: exp.company_en || exp.company,
          year: exp.year_en || normalizeYear(exp.year),
          description: descRes.translated || exp.description,
        };
      })
    ),
  ]);

  const payload = {
    section: "education",
    lang: targetLang,
    education: translatedEducation,
    experiences: translatedExperiences,
    translatedAt: new Date().toISOString(),
  };

  translationCache.set(cacheKey, payload);
  return payload;
}

async function translatePlainTextGoogle(text, targetLang = "en") {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(text)}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Google Translate returned ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error("Unexpected translation payload");
  }

  const translated = data[0]
    .map((segment) => (Array.isArray(segment) ? segment[0] : ""))
    .join("");
  const detectedLang = typeof data[2] === "string" ? data[2] : "auto";

  return { translated, detectedLang };
}

async function translatePlainTextFallback(text, targetLang = "en") {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    text
  )}&langpair=id|${encodeURIComponent(targetLang)}`;

  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`MyMemory returned ${res.status}`);
  }

  const data = await res.json();
  const translated = data?.responseData?.translatedText;
  if (!translated) {
    throw new Error("Empty fallback translation");
  }

  return { translated, detectedLang: "id" };
}

async function translateChunk(text, targetLang = "en") {
  if (!text || !text.trim()) {
    return { translated: text, detectedLang: "auto" };
  }

  try {
    return await translatePlainTextGoogle(text, targetLang);
  } catch {
    return await translatePlainTextFallback(text, targetLang);
  }
}

/**
 * Protect markdown URLs, images, and inline code from being altered by MT,
 * while still allowing link labels & normal prose to be translated naturally.
 */
function protectInlineTokens(line) {
  const tokens = [];
  const createToken = (original) => {
    const idx = tokens.length;
    tokens.push(original);
    return `ZZZTOKEN${idx}ZZZ`;
  };

  let protectedLine = line;

  // 1. Protect inline code `...`
  protectedLine = protectedLine.replace(/`[^`]+`/g, (match) =>
    createToken(match)
  );

  // 2. Protect markdown images ![alt](url) completely
  protectedLine = protectedLine.replace(/!\[[^\]]*\]\([^)]+\)/g, (match) =>
    createToken(match)
  );

  // 3. Protect URL part of markdown links [label](url) so label gets translated cleanly
  protectedLine = protectedLine.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, label, url) => `[${label}](${createToken(url)})`
  );

  // 4. Protect bare URLs
  protectedLine = protectedLine.replace(/https?:\/\/[^\s)]+/g, (match) =>
    createToken(match)
  );

  return { protectedLine, tokens };
}

function restoreInlineTokens(text, tokens) {
  let restored = text;
  tokens.forEach((original, idx) => {
    const pattern = new RegExp(`ZZZ\\s*TOKEN\\s*${idx}\\s*ZZZ`, "gi");
    restored = restored.replace(pattern, original);
  });

  // Clean up stray spaces Google Translate sometimes introduces around Markdown emphasis/links
  restored = restored
    .replace(/\]\s+\(/g, "](")
    .replace(/\*\*\s+([^*]+?)\s+\*\*/g, "**$1**")
    .replace(/(^|\s)_\s+([^_]+?)\s+_(\s|[.,!?;:]|$)/g, "$1_$2_$3");

  return restored;
}

/**
 * Translate a single markdown line while preserving block-level syntax prefixes
 * (headings, blockquotes, unordered/ordered lists, horizontal rules).
 */
async function translateMarkdownLine(line, targetLang) {
  if (!line.trim()) return line;
  if (/^\s*([-*_])\1{2,}\s*$/.test(line)) return line; // horizontal rule

  // Capture leading markdown block prefixes (e.g. "> ", "## ", "- ", "1. ", "> **")
  const prefixMatch = line.match(
    /^(\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+)?)/
  );
  const prefix = prefixMatch ? prefixMatch[1] : "";
  const body = line.slice(prefix.length);

  if (!body.trim()) return line;

  const { protectedLine, tokens } = protectInlineTokens(body);

  // Split very long paragraphs into sentence-safe chunks if needed
  if (protectedLine.length <= MAX_CHUNK_LENGTH) {
    const { translated } = await translateChunk(protectedLine, targetLang);
    return prefix + restoreInlineTokens(translated, tokens);
  }

  const sentences = protectedLine.match(/[^.!?]+[.!?]*\s*/g) || [protectedLine];
  const chunks = [];
  let current = "";
  for (const s of sentences) {
    if ((current + s).length > MAX_CHUNK_LENGTH && current) {
      chunks.push(current);
      current = s;
    } else {
      current += s;
    }
  }
  if (current) chunks.push(current);

  const translatedChunks = await Promise.all(
    chunks.map((chunk) => translateChunk(chunk, targetLang).then((r) => r.translated))
  );

  return prefix + restoreInlineTokens(translatedChunks.join(""), tokens);
}

async function translateMarkdown(markdown, targetLang = "en") {
  if (!markdown) return "";

  const lines = markdown.split(/\r?\n/);
  const result = new Array(lines.length);
  const translatableIndices = [];
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      result[i] = line;
      continue;
    }
    if (inCodeFence || !line.trim()) {
      result[i] = line;
      continue;
    }
    translatableIndices.push(i);
  }

  // Translate lines in small parallel batches to stay fast without rate-limiting
  const BATCH_SIZE = 5;
  for (let i = 0; i < translatableIndices.length; i += BATCH_SIZE) {
    const batch = translatableIndices.slice(i, i + BATCH_SIZE);
    const translatedBatch = await Promise.all(
      batch.map((idx) => translateMarkdownLine(lines[idx], targetLang))
    );
    batch.forEach((idx, pos) => {
      result[idx] = translatedBatch[pos];
    });
  }

  return result.join("\n");
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const section = searchParams.get("section");
  const slug = searchParams.get("slug");
  const targetLang = (searchParams.get("to") || "en").toLowerCase();

  if (targetLang !== "en") {
    return NextResponse.json(
      { error: "Only English ('en') translation is supported" },
      { status: 400 }
    );
  }

  // Handle Education & Experience section translation
  if (section === "education") {
    try {
      const payload = await translateEducationSection(targetLang);
      return NextResponse.json(payload, {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
        },
      });
    } catch (error) {
      console.error("Education translation error:", error);
      return NextResponse.json(
        {
          error:
            "Failed to translate Education & Experience. Please try again later.",
        },
        { status: 502 }
      );
    }
  }

  if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
    return NextResponse.json(
      { error: "Invalid article slug" },
      { status: 400 }
    );
  }

  const post = getPostById(slug);
  if (!post) {
    return NextResponse.json(
      { error: "Article not found" },
      { status: 404 }
    );
  }

  const signature = getContentSignature(post);
  const cacheKey = `${slug}:${targetLang}:${signature}`;

  if (translationCache.has(cacheKey)) {
    return NextResponse.json(translationCache.get(cacheKey), {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  }

  try {
    // Support optional manual English fields in frontmatter if author ever provides them
    const [titleRes, excerptRes, translatedContent] = await Promise.all([
      post.title_en
        ? Promise.resolve({ translated: post.title_en, detectedLang: "id" })
        : translateChunk(post.title || "", targetLang),
      post.excerpt_en
        ? Promise.resolve({ translated: post.excerpt_en, detectedLang: "id" })
        : translateChunk(post.excerpt || "", targetLang),
      post.content_en
        ? Promise.resolve(post.content_en)
        : translateMarkdown(post.content || "", targetLang),
    ]);

    const payload = {
      slug,
      lang: targetLang,
      detectedSourceLang: titleRes.detectedLang || "id",
      title: titleRes.translated || post.title,
      excerpt: excerptRes.translated || post.excerpt,
      content: translatedContent || post.content,
      translatedAt: new Date().toISOString(),
    };

    translationCache.set(cacheKey, payload);

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error("Blog translation error:", error);
    return NextResponse.json(
      { error: "Failed to translate article. Please try again later." },
      { status: 502 }
    );
  }
}

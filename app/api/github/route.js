import { NextResponse } from "next/server";
import { githubProfile, githubReposFallback } from "@/data/portfolioData";

export const dynamic = "force-dynamic";

const CACHE_SECONDS = 300; // Auto-refresh every 5 minutes
const USERNAME = githubProfile.username;
const EXCLUDED_REPOS = new Set(["webporto"]);

function decodeHtmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
}

function getFetchOptions(forceRefresh, headers) {
  return {
    headers,
    ...(forceRefresh
      ? { cache: "no-store" }
      : { next: { revalidate: CACHE_SECONDS } }),
    signal: AbortSignal.timeout(7000),
  };
}

function normalizeHomepage(homepage) {
  if (!homepage || typeof homepage !== "string") return null;
  const trimmed = homepage.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

async function fetchViaGitHubApi(forceRefresh) {
  const headers = {
    "User-Agent": "portoweb-github-showcase",
    Accept: "application/vnd.github+json",
    ...(process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {}),
  };

  const [userRes, reposRes] = await Promise.all([
    fetch(
      `https://api.github.com/users/${encodeURIComponent(USERNAME)}`,
      getFetchOptions(forceRefresh, headers)
    ),
    fetch(
      `https://api.github.com/users/${encodeURIComponent(
        USERNAME
      )}/repos?type=owner&sort=updated&per_page=100`,
      getFetchOptions(forceRefresh, headers)
    ),
  ]);

  if (!reposRes.ok) {
    throw new Error(`GitHub API returned ${reposRes.status}`);
  }

  const reposJson = await reposRes.json();
  if (!Array.isArray(reposJson)) {
    throw new Error("Invalid GitHub API repos payload");
  }

  let profile = { ...githubProfile };
  if (userRes.ok) {
    const userJson = await userRes.json();
    profile = {
      username: userJson.login || githubProfile.username,
      name: userJson.name || githubProfile.name,
      url: userJson.html_url || githubProfile.url,
      avatar: userJson.avatar_url || githubProfile.avatar,
      bio: userJson.bio || githubProfile.bio,
    };
  }

  const repos = reposJson
    .filter(
      (repo) =>
        !repo.private &&
        !repo.fork &&
        !EXCLUDED_REPOS.has((repo.name || "").toLowerCase())
    )
    .map((repo) => ({
      id: repo.name,
      name: repo.name,
      description: repo.description || null,
      language: repo.language || null,
      topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 4) : [],
      url: repo.html_url,
      homepage: normalizeHomepage(repo.homepage),
      updatedAt: repo.pushed_at || repo.updated_at || null,
    }));

  return { profile, repos, source: "api" };
}

/**
 * Fallback parser for public GitHub repositories HTML page.
 * Avoids the 60 req/hr unauthenticated GitHub REST API rate limit on shared IPs.
 */
async function fetchViaGitHubHtml(forceRefresh) {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
  };

  const res = await fetch(
    `https://github.com/${encodeURIComponent(USERNAME)}?tab=repositories`,
    getFetchOptions(forceRefresh, headers)
  );

  if (!res.ok) {
    throw new Error(`GitHub HTML returned ${res.status}`);
  }

  const html = await res.text();
  const repoBlocks = html.split(/<li[^>]*itemprop="owns"/).slice(1);
  const repos = [];

  for (const block of repoBlocks) {
    // Skip forked repositories in owned list if marked as fork
    if (/class="[^"]*fork[^"]*"/i.test(block.slice(0, 300))) continue;

    const nameMatch = block.match(/itemprop="name codeRepository"[^>]*>\s*([^<\s]+)/);
    if (!nameMatch) continue;

    const name = nameMatch[1].trim();
    if (EXCLUDED_REPOS.has(name.toLowerCase())) continue;
    const descMatch = block.match(/itemprop="description"[^>]*>([\s\S]*?)<\/p>/);
    const langMatch = block.match(/itemprop="programmingLanguage"[^>]*>([^<]+)</);
    const timeMatch = block.match(/<relative-time[^>]*datetime="([^"]+)"/);

    const topicMatches = [...block.matchAll(/class="topic-tag[^"]*"[^>]*>([\s\S]*?)<\/a>/g)]
      .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
      .filter(Boolean)
      .slice(0, 4);

    repos.push({
      id: name,
      name,
      description: descMatch
        ? decodeHtmlEntities(descMatch[1].replace(/<[^>]+>/g, "").trim().replace(/\s+/g, " "))
        : null,
      language: langMatch ? langMatch[1].trim() : null,
      topics: topicMatches,
      url: `https://github.com/${USERNAME}/${name}`,
      homepage: null,
      updatedAt: timeMatch ? timeMatch[1] : null,
    });
  }

  if (repos.length === 0) {
    throw new Error("No repositories parsed from GitHub HTML");
  }

  const bioMatch = html.match(
    /<div[^>]*class="[^"]*user-profile-bio[^"]*"[^>]*>[\s\S]*?<div>([\s\S]*?)<\/div>/
  );
  const nameMatch = html.match(/itemprop="name"[^>]*>([\s\S]*?)<\/span>/);

  const profile = {
    ...githubProfile,
    name: nameMatch ? decodeHtmlEntities(nameMatch[1].trim()) || githubProfile.name : githubProfile.name,
    bio: bioMatch
      ? decodeHtmlEntities(bioMatch[1].replace(/<[^>]+>/g, "").trim()) || githubProfile.bio
      : githubProfile.bio,
  };

  return { profile, repos, source: "html" };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  const cacheHeader = forceRefresh
    ? "no-store"
    : `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_SECONDS * 2}`;

  try {
    let result;
    try {
      result = await fetchViaGitHubApi(forceRefresh);
    } catch {
      result = await fetchViaGitHubHtml(forceRefresh);
    }

    // Sort newest updated first
    const sortedRepos = [...result.repos].sort((a, b) => {
      const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return timeB - timeA;
    });

    return NextResponse.json(
      {
        profile: result.profile,
        repos: sortedRepos,
        fetchedAt: new Date().toISOString(),
        source: result.source,
        liveSynced: true,
      },
      {
        status: 200,
        headers: { "Cache-Control": cacheHeader },
      }
    );
  } catch (error) {
    console.error("GitHub API route error:", error);
    return NextResponse.json(
      {
        profile: githubProfile,
        repos: githubReposFallback,
        fetchedAt: new Date().toISOString(),
        source: "fallback",
        liveSynced: false,
      },
      { status: 200 }
    );
  }
}

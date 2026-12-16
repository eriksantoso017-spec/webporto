import { NextResponse } from "next/server";
import { youtubeChannels } from "@/data/portfolioData";

// Always execute dynamically so ?refresh=1 works and updates never require a rebuild
export const dynamic = "force-dynamic";

const CACHE_SECONDS = 300; // Auto-refresh from YouTube every 5 minutes

const REQUEST_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8",
};

function decodeXmlEntities(str = "") {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)));
}

function getFetchOptions(forceRefresh) {
  return {
    headers: REQUEST_HEADERS,
    ...(forceRefresh
      ? { cache: "no-store" }
      : { next: { revalidate: CACHE_SECONDS } }),
    signal: AbortSignal.timeout(7000),
  };
}

function parseRssFeed(xml) {
  const entries = xml.split("<entry>").slice(1);
  const videos = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const titleMatch = entry.match(/<title>([^<]+)<\/title>/);
    const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);
    const linkMatch = entry.match(/<link rel="alternate" href="([^"]+)"/);

    if (!idMatch) continue;

    const id = idMatch[1].trim();
    const link = linkMatch ? linkMatch[1] : `https://www.youtube.com/watch?v=${id}`;

    videos.push({
      id,
      title: decodeXmlEntities(titleMatch ? titleMatch[1].trim() : ""),
      published: publishedMatch ? publishedMatch[1].trim() : null,
      isShort: link.includes("/shorts/"),
    });
  }

  return videos;
}

async function fetchLiveRssVideos(channelId, forceRefresh) {
  try {
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
        channelId
      )}`,
      getFetchOptions(forceRefresh)
    );

    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssFeed(xml);
  } catch {
    return [];
  }
}

function extractVideosFromInitialData(data, defaultIsShort) {
  const videos = [];
  const seen = new Set();

  const walk = (node) => {
    if (!node || typeof node !== "object") return;

    if (node.videoRenderer?.videoId) {
      const v = node.videoRenderer;
      if (!seen.has(v.videoId)) {
        seen.add(v.videoId);
        const title =
          v.title?.runs?.[0]?.text || v.title?.simpleText || "";
        videos.push({
          id: v.videoId,
          title,
          published: null,
          views: null,
          isShort: defaultIsShort,
        });
      }
    }

    if (node.reelItemRenderer?.videoId) {
      const v = node.reelItemRenderer;
      if (!seen.has(v.videoId)) {
        seen.add(v.videoId);
        videos.push({
          id: v.videoId,
          title: v.headline?.simpleText || "",
          published: null,
          views: null,
          isShort: true,
        });
      }
    }

    if (node.shortsLockupViewModel) {
      const s = node.shortsLockupViewModel;
      const vid = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
      const title =
        s.overlayMetadata?.primaryText?.content || s.accessibilityText || "";
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        videos.push({
          id: vid,
          title,
          published: null,
          views: null,
          isShort: true,
        });
      }
    }

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else {
      for (const key of Object.keys(node)) walk(node[key]);
    }
  };

  walk(data);
  return videos;
}

async function fetchChannelPageData(handle, forceRefresh) {
  const cleanHandle = handle.startsWith("@") ? handle : `@${handle}`;
  const tabs = [
    { path: "shorts", isShort: true },
    { path: "videos", isShort: false },
  ];

  let meta = null;
  const pageVideos = [];
  const seen = new Set();

  await Promise.all(
    tabs.map(async ({ path, isShort }) => {
      try {
        const res = await fetch(
          `https://www.youtube.com/${cleanHandle}/${path}`,
          getFetchOptions(forceRefresh)
        );
        if (!res.ok) return;
        const html = await res.text();

        if (!meta) {
          const avatarMatch = html.match(
            /<meta property="og:image" content="([^"]+)"/
          );
          const descMatch = html.match(
            /<meta property="og:description" content="([^"]*)"/
          );

          meta = {
            avatar: avatarMatch ? avatarMatch[1] : null,
            description:
              descMatch && descMatch[1].trim()
                ? decodeXmlEntities(descMatch[1].trim())
                : null,
          };
        }

        const dataMatch = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
        if (!dataMatch) return;

        const initialData = JSON.parse(dataMatch[1]);
        const extracted = extractVideosFromInitialData(initialData, isShort);
        for (const v of extracted) {
          if (!seen.has(v.id)) {
            seen.add(v.id);
            pageVideos.push(v);
          }
        }
      } catch {
        // Ignore individual tab scrape failures
      }
    })
  );

  return { meta, pageVideos };
}

// Optional: if YOUTUBE_API_KEY is configured in .env.local / Vercel,
// fetch up to 50 uploads directly via official YouTube Data API v3
async function fetchOfficialApiVideos(channelId, forceRefresh) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || !channelId?.startsWith("UC")) return [];

  try {
    const uploadsPlaylistId = `UU${channelId.slice(2)}`;
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(
      uploadsPlaylistId
    )}&key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      ...(forceRefresh
        ? { cache: "no-store" }
        : { next: { revalidate: CACHE_SECONDS } }),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data.items)) return [];

    return data.items
      .map((item) => {
        const snippet = item.snippet;
        const id = snippet?.resourceId?.videoId;
        if (!id) return null;
        return {
          id,
          title: snippet.title || "",
          published: snippet.publishedAt || null,
          views: null,
          isShort: true,
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function mergeVideoSources(rssVideos, apiVideos, pageVideos, fallbackVideos) {
  const byId = new Map();
  const order = [];

  const upsert = (video, preferIncoming = false) => {
    if (!video?.id) return;
    if (!byId.has(video.id)) {
      order.push(video.id);
      byId.set(video.id, { ...video });
    } else {
      const existing = byId.get(video.id);
      byId.set(video.id, {
        ...existing,
        title:
          (preferIncoming && video.title) || existing.title || video.title || "",
        published: existing.published || video.published || null,
        isShort:
          existing.isShort !== undefined ? existing.isShort : video.isShort,
      });
    }
  };

  // 1. RSS feed first: newest uploads with exact published date, views, original title, & isShort
  for (const v of rssVideos) upsert(v, true);
  // 2. Official YouTube Data API (if key configured): up to 50 uploads with exact dates
  for (const v of apiVideos) upsert(v, false);
  // 3. Live /shorts & /videos pages: catches videos beyond 15-item RSS cap & instant new uploads
  for (const v of pageVideos) upsert(v, false);
  // 4. Static fallback: ensures showcase never breaks offline
  for (const v of fallbackVideos) upsert(v, false);

  return order.map((id) => byId.get(id));
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  try {
    const enrichedChannels = await Promise.all(
      youtubeChannels.map(async (channel) => {
        const [rssVideos, apiVideos, pageData] = await Promise.all([
          fetchLiveRssVideos(channel.channelId, forceRefresh),
          fetchOfficialApiVideos(channel.channelId, forceRefresh),
          fetchChannelPageData(channel.handle, forceRefresh),
        ]);

        const mergedVideos = mergeVideoSources(
          rssVideos,
          apiVideos,
          pageData.pageVideos,
          channel.videos || []
        );

        return {
          ...channel,
          avatar: pageData.meta?.avatar || channel.avatar,
          description: pageData.meta?.description || channel.description,
          videos: mergedVideos.map(({ views, ...rest }) => rest),
        };
      })
    );

    return NextResponse.json(
      {
        channels: enrichedChannels,
        fetchedAt: new Date().toISOString(),
        liveSynced: true,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": forceRefresh
            ? "no-store"
            : `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${
                CACHE_SECONDS * 2
              }`,
        },
      }
    );
  } catch (error) {
    console.error("YouTube API route error:", error);
    return NextResponse.json(
      {
        channels: youtubeChannels,
        fetchedAt: new Date().toISOString(),
        liveSynced: false,
        fallback: true,
      },
      { status: 200 }
    );
  }
}

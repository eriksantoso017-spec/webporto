"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Youtube,
  Play,
  ExternalLink,
  Film,
  ArrowDown,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/Components";
import { youtubeChannels as initialChannels } from "@/data/portfolioData";

const INITIAL_VISIBLE_VIDEOS = 10;
const LOAD_MORE_STEP = 10;
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000; // Auto-check every 5 minutes
const FOCUS_SYNC_COOLDOWN_MS = 60 * 1000; // Minimum 60s between tab-focus syncs

function getThumbnailCandidates(videoId, isShort) {
  if (isShort) {
    return [
      `https://i.ytimg.com/vi/${videoId}/oar2.jpg`,
      `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    ];
  }
  return [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
  ];
}

const ChannelCard = ({ channel, isSelected, onSelect }) => {
  const [avatarError, setAvatarError] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(channel.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(channel.id);
        }
      }}
      className="relative group cursor-pointer text-left focus:outline-none"
    >
      <div
        className={`absolute -inset-0.5 bg-gradient-to-r ${channel.gradientClass} rounded-xl blur transition duration-500 ${
          isSelected ? "opacity-90" : "opacity-40 group-hover:opacity-80"
        }`}
      />
      <div
        className={`relative bg-black rounded-xl p-5 sm:p-6 border transition-all duration-300 h-full flex flex-col justify-between gap-4 ${
          isSelected
            ? "border-purple-400/80"
            : "border-gray-800 group-hover:border-gray-700"
        }`}
      >
        <div className="flex items-start gap-4">
          <div className="relative flex-shrink-0">
            {channel.avatar && !avatarError ? (
              <img
                src={channel.avatar}
                alt={`${channel.name} channel avatar`}
                onError={() => setAvatarError(true)}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-gray-700 group-hover:border-purple-400 transition-colors"
              />
            ) : (
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br ${channel.gradientClass} flex items-center justify-center text-white font-bold text-xl`}
              >
                {channel.name.charAt(0)}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 bg-red-600 text-white rounded-full p-1 border-2 border-black">
              <Youtube className="w-3 h-3" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg sm:text-xl font-bold text-white truncate">
                {channel.name}
              </h3>
              {isSelected && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-purple-600/30 text-purple-300 border border-purple-500/40">
                  Selected
                </span>
              )}
            </div>
            <p className={`text-sm font-mono ${channel.accentText}`}>
              {channel.handle}
            </p>
            {channel.description && (
              <p className="text-gray-400 text-xs sm:text-sm mt-1.5 line-clamp-2">
                {channel.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-gray-800/80 flex-wrap">
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="inline-flex items-center gap-1.5 bg-gray-900 border border-gray-800 px-2.5 py-1 rounded-md text-gray-300">
              <Film className="w-3.5 h-3.5 text-purple-400" />
              {channel.videos.length} Videos
            </span>
          </div>

          <a
            href={channel.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white transition-colors"
          >
            <span>Visit Channel</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};

const ShowcaseVideoCard = ({ video, channel, isPlaying, onPlay }) => {
  const isShort = video.isShort !== false;
  const candidates = useMemo(
    () => getThumbnailCandidates(video.id, isShort),
    [video.id, isShort]
  );
  const [thumbIdx, setThumbIdx] = useState(0);
  const imgRef = useRef(null);

  useEffect(() => {
    setThumbIdx(0);
  }, [candidates]);

  useEffect(() => {
    const img = imgRef.current;
    if (
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      img.naturalWidth <= 120 &&
      thumbIdx < candidates.length - 1
    ) {
      setThumbIdx((prev) => prev + 1);
    }
  }, [thumbIdx, candidates.length]);

  const watchUrl = isShort
    ? `https://www.youtube.com/shorts/${video.id}`
    : `https://www.youtube.com/watch?v=${video.id}`;

  return (
    <div className="relative group flex flex-col w-full max-w-[300px] mx-auto md:max-w-none">
      <div
        className={`absolute -inset-0.5 bg-gradient-to-r ${channel.gradientClass} rounded-xl blur opacity-35 group-hover:opacity-90 transition duration-500`}
      />
      <div className="relative bg-black rounded-xl overflow-hidden border border-gray-800 flex flex-col h-full">
        {/* Video Thumbnail / Active Embed */}
        <div
          className={`relative w-full bg-gray-950 overflow-hidden ${
            isShort ? "aspect-[9/16]" : "aspect-video"
          }`}
        >
          {isPlaying ? (
            <iframe
              width="100%"
              height="100%"
              src={`https://www.youtube.com/embed/${video.id}?autoplay=1&rel=0`}
              title={video.title}
              frameBorder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => onPlay(video.id)}
              aria-label={`Play ${video.title}`}
              className="relative w-full h-full block cursor-pointer focus:outline-none group/play"
            >
              <img
                ref={imgRef}
                src={candidates[thumbIdx] || candidates[candidates.length - 1]}
                alt={video.title}
                referrerPolicy="no-referrer"
                loading="lazy"
                onLoad={(e) => {
                  // YouTube returns a 120x90 gray placeholder when a thumbnail variant doesn't exist
                  if (
                    e.currentTarget.naturalWidth > 0 &&
                    e.currentTarget.naturalWidth <= 120 &&
                    thumbIdx < candidates.length - 1
                  ) {
                    setThumbIdx((prev) => prev + 1);
                  }
                }}
                onError={() => {
                  if (thumbIdx < candidates.length - 1) {
                    setThumbIdx((prev) => prev + 1);
                  }
                }}
                className="w-full h-full object-cover transition-transform duration-500 group-hover/play:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/30 group-hover/play:bg-black/25 transition-colors duration-300" />

              {/* Shorts / Video badge */}
              <div className="absolute top-2 left-2 flex items-center gap-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-600/90 text-white backdrop-blur-sm">
                  <Youtube className="w-2.5 h-2.5" />
                  {isShort ? "Shorts" : "Video"}
                </span>
              </div>

              {/* Center Play Button */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/70 border border-white/25 backdrop-blur-sm flex items-center justify-center text-white group-hover/play:scale-110 group-hover/play:bg-red-600 group-hover/play:border-red-400 transition-all duration-300 shadow-lg">
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Video Info */}
        <div className="p-2.5 sm:p-3 flex flex-col justify-between gap-2 flex-1 bg-black">
          <h4
            title={video.title}
            className="text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug"
          >
            {video.title}
          </h4>

          <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-gray-800/70 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${channel.accentBg} ${channel.accentText}`}
              >
                {channel.name}
              </span>
            </div>

            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on YouTube"
              className="text-gray-400 hover:text-white transition-colors flex-shrink-0 p-0.5"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

const YouTubeShowcase = () => {
  const [channels, setChannels] = useState(initialChannels);
  const [selectedChannelId, setSelectedChannelId] = useState("all");
  const [activeVideoId, setActiveVideoId] = useState(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_VIDEOS);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const lastSyncRef = useRef(0);

  const syncChannels = useCallback(async ({ force = false } = {}) => {
    setIsSyncing(true);
    try {
      const endpoint = force ? "/api/youtube?refresh=1" : "/api/youtube";
      const res = await fetch(endpoint, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.channels) && data.channels.length > 0) {
        setChannels(data.channels);
        lastSyncRef.current = Date.now();
        setLastSyncedAt(data.fetchedAt || new Date().toISOString());
      }
    } catch {
      // Keep current/fallback list seamlessly
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Auto-sync on mount, every 5 minutes, and when returning to the tab
  useEffect(() => {
    syncChannels();

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncChannels();
      }
    }, AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastSyncRef.current >= FOCUS_SYNC_COOLDOWN_MS
      ) {
        syncChannels();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [syncChannels]);

  const handleSelectChannel = (channelId) => {
    setSelectedChannelId((prev) => (prev === channelId ? "all" : channelId));
    setVisibleCount(INITIAL_VISIBLE_VIDEOS);
    setActiveVideoId(null);
  };

  const handleFilterClick = (filterId) => {
    setSelectedChannelId(filterId);
    setVisibleCount(INITIAL_VISIBLE_VIDEOS);
    setActiveVideoId(null);
  };

  const totalVideoCount = useMemo(
    () => channels.reduce((sum, ch) => sum + (ch.videos?.length || 0), 0),
    [channels]
  );

  const filteredVideos = useMemo(() => {
    const list = [];
    for (const channel of channels) {
      if (selectedChannelId !== "all" && channel.id !== selectedChannelId) {
        continue;
      }
      for (const video of channel.videos || []) {
        list.push({ video, channel });
      }
    }

    if (selectedChannelId === "all") {
      list.sort((a, b) => {
        const dateA = a.video.published ? new Date(a.video.published).getTime() : 0;
        const dateB = b.video.published ? new Date(b.video.published).getTime() : 0;
        return dateB - dateA;
      });
    }

    return list;
  }, [channels, selectedChannelId]);

  const displayedVideos = filteredVideos.slice(0, visibleCount);
  const remainingCount = filteredVideos.length - displayedVideos.length;

  return (
    <div className="space-y-8">
      {/* Channel Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {channels.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            isSelected={selectedChannelId === channel.id}
            onSelect={handleSelectChannel}
          />
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleFilterClick("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 border ${
              selectedChannelId === "all"
                ? "bg-purple-600 text-white border-purple-500"
                : "bg-gray-900 text-gray-400 border-gray-800 hover:text-white hover:border-gray-700"
            }`}
          >
            All Channels ({totalVideoCount})
          </button>
          {channels.map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => handleFilterClick(channel.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 border ${
                selectedChannelId === channel.id
                  ? "bg-purple-600 text-white border-purple-500"
                  : "bg-gray-900 text-gray-400 border-gray-800 hover:text-white hover:border-gray-700"
              }`}
            >
              {channel.name} ({channel.videos.length})
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isSyncing ? "bg-yellow-400 animate-pulse" : "bg-emerald-500"
              }`}
            />
            {isSyncing
              ? "Syncing YouTube..."
              : lastSyncedAt
                ? `Auto-synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Auto-sync active"}
          </span>
          <button
            type="button"
            onClick={() => syncChannels({ force: true })}
            disabled={isSyncing}
            title="Refresh video list from YouTube now"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-900 border border-gray-800 hover:border-purple-500 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Videos Grid - 1 Short per row on mobile, compact multi-column on desktop */}
      <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-5 gap-5 md:gap-4">
        {displayedVideos.map(({ video, channel }) => (
          <ShowcaseVideoCard
            key={`${channel.id}-${video.id}`}
            video={video}
            channel={channel}
            isPlaying={activeVideoId === video.id}
            onPlay={(id) => setActiveVideoId(id)}
          />
        ))}
      </div>

      {/* Load More Button */}
      {remainingCount > 0 && (
        <div className="flex justify-center pt-2">
          <Button
            onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
            className="bg-gray-900 text-white hover:bg-gray-800 border border-gray-700 hover:border-purple-500 flex items-center gap-2 px-6 py-3 rounded-lg transition-all duration-300"
          >
            <span>Load More ({remainingCount} more)</span>
            <ArrowDown className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  );
};

export default YouTubeShowcase;

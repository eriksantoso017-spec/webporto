"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Github,
  ExternalLink,
  RefreshCw,
  FolderGit2,
  ArrowDown,
  Globe,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/Components";
import {
  githubProfile as initialProfile,
  githubReposFallback as initialRepos,
} from "@/data/portfolioData";

const INITIAL_VISIBLE_REPOS = 9;
const LOAD_MORE_STEP = 9;
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const FOCUS_SYNC_COOLDOWN_MS = 60 * 1000;

const LANGUAGE_META = {
  TypeScript: {
    dot: "#3178c6",
    gradient: "from-blue-600 via-indigo-500 to-purple-600",
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/35",
    ext: ".ts",
  },
  JavaScript: {
    dot: "#f1e05a",
    gradient: "from-amber-500 via-yellow-500 to-orange-500",
    badge: "bg-yellow-500/15 text-yellow-300 border-yellow-500/35",
    ext: ".js",
  },
  Dart: {
    dot: "#00B4AB",
    gradient: "from-cyan-500 via-teal-500 to-blue-600",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    ext: ".dart",
  },
  HTML: {
    dot: "#e34c26",
    gradient: "from-orange-500 via-red-500 to-pink-600",
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/35",
    ext: ".html",
  },
  CSS: {
    dot: "#563d7c",
    gradient: "from-purple-600 via-fuchsia-500 to-pink-500",
    badge: "bg-purple-500/15 text-purple-300 border-purple-500/35",
    ext: ".css",
  },
  Python: {
    dot: "#3572A5",
    gradient: "from-blue-500 via-cyan-500 to-emerald-500",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/35",
    ext: ".py",
  },
  Rust: {
    dot: "#dea584",
    gradient: "from-orange-600 via-amber-600 to-red-600",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    ext: ".rs",
  },
  Go: {
    dot: "#00ADD8",
    gradient: "from-cyan-500 via-sky-500 to-blue-500",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
    ext: ".go",
  },
};

const DEFAULT_LANG_META = {
  dot: "#a855f7",
  gradient: "from-purple-600 via-pink-600 to-blue-600",
  badge: "bg-purple-500/15 text-purple-300 border-purple-500/35",
  ext: ".code",
};

function getLanguageMeta(language) {
  return (language && LANGUAGE_META[language]) || DEFAULT_LANG_META;
}

function formatUpdatedDate(dateStr) {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const RepoCodeWindowCard = ({ repo }) => {
  const langMeta = getLanguageMeta(repo.language);
  const updatedLabel = formatUpdatedDate(repo.updatedAt);

  return (
    <div className="relative group h-full flex flex-col">
      <div
        className={`absolute -inset-0.5 bg-gradient-to-r ${langMeta.gradient} rounded-xl blur opacity-40 group-hover:opacity-95 transition duration-500`}
      />
      <div className="relative bg-black rounded-xl border border-gray-800 group-hover:border-transparent transition-all duration-300 flex flex-col h-full overflow-hidden">
        {/* macOS Code Window Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-gray-950/90 border-b border-gray-800/90">
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
          </div>
          <span className="text-[11px] font-jetbrains-mono text-gray-500 truncate">
            {repo.name}
            {langMeta.ext}
          </span>
        </div>

        {/* Code Window Body */}
        <div className="p-5 flex flex-col justify-between gap-5 flex-1">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <a
                href={repo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-jetbrains-mono text-base sm:text-lg font-semibold text-[#dfa73a] group-hover:text-purple-400 transition-colors break-all leading-snug"
              >
                {repo.name}
              </a>
              <FolderGit2 className="w-4 h-4 text-gray-500 group-hover:text-purple-400 transition-colors flex-shrink-0 mt-1" />
            </div>

            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed line-clamp-3 min-h-[3rem]">
              {repo.description ? (
                repo.description
              ) : (
                <span className="text-gray-500 italic">
                  Open-source repository on GitHub.
                </span>
              )}
            </p>

            {Array.isArray(repo.topics) && repo.topics.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {repo.topics.map((topic) => (
                  <span
                    key={topic}
                    className="px-2 py-0.5 rounded-md text-[11px] font-jetbrains-mono bg-gray-900 border border-gray-800 text-purple-300"
                  >
                    #{topic}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Footer: Language, Updated Date & Action Links */}
          <div className="space-y-3 pt-3 border-t border-gray-800/80">
            <div className="flex items-center justify-between gap-2 text-xs">
              {repo.language ? (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${langMeta.badge}`}
                >
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: langMeta.dot }}
                  />
                  {repo.language}
                </span>
              ) : (
                <span className="text-gray-500 text-[11px]">Repository</span>
              )}

              {updatedLabel && (
                <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 whitespace-nowrap">
                  <Clock className="w-3 h-3" />
                  {updatedLabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={repo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 hover:border-purple-500 text-white text-xs font-medium transition-all duration-200"
              >
                <Github className="w-3.5 h-3.5" />
                <span>View Code</span>
                <ExternalLink className="w-3 h-3 opacity-75" />
              </a>

              {repo.homepage && (
                <a
                  href={repo.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/90 hover:bg-purple-600 text-white text-xs font-medium transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Live</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const GitHubShowcase = () => {
  const [profile, setProfile] = useState(initialProfile);
  const [repos, setRepos] = useState(initialRepos);
  const [selectedLang, setSelectedLang] = useState("all");
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_REPOS);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [avatarError, setAvatarError] = useState(false);
  const lastSyncRef = useRef(0);

  const syncGitHub = useCallback(async ({ force = false } = {}) => {
    setIsSyncing(true);
    try {
      const endpoint = force ? "/api/github?refresh=1" : "/api/github";
      const res = await fetch(endpoint, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.profile) {
        setProfile(data.profile);
      }
      if (Array.isArray(data?.repos) && data.repos.length > 0) {
        setRepos(data.repos);
        lastSyncRef.current = Date.now();
        setLastSyncedAt(data.fetchedAt || new Date().toISOString());
      }
    } catch {
      // Keep fallback data seamlessly
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    syncGitHub();

    const intervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncGitHub();
      }
    }, AUTO_SYNC_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastSyncRef.current >= FOCUS_SYNC_COOLDOWN_MS
      ) {
        syncGitHub();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [syncGitHub]);

  const languageFilters = useMemo(() => {
    const counts = new Map();
    for (const repo of repos) {
      if (!repo.language) continue;
      counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [repos]);

  const filteredRepos = useMemo(() => {
    if (selectedLang === "all") return repos;
    return repos.filter((repo) => repo.language === selectedLang);
  }, [repos, selectedLang]);

  const displayedRepos = filteredRepos.slice(0, visibleCount);
  const remainingCount = filteredRepos.length - displayedRepos.length;

  const handleLanguageSelect = (lang) => {
    setSelectedLang(lang);
    setVisibleCount(INITIAL_VISIBLE_REPOS);
  };

  return (
    <div className="space-y-8">
      {/* GitHub Profile Banner Card */}
      <div className="relative group">
        <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 rounded-xl blur opacity-45 group-hover:opacity-85 transition duration-500" />
        <div className="relative bg-black rounded-xl p-5 sm:p-6 border border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative flex-shrink-0">
              {profile.avatar && !avatarError ? (
                <img
                  src={profile.avatar}
                  alt={`${profile.name} GitHub avatar`}
                  onError={() => setAvatarError(true)}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-gray-700 group-hover:border-purple-400 transition-colors"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-purple-600 to-blue-600 flex items-center justify-center text-white">
                  <Github className="w-7 h-7" />
                </div>
              )}
              <span className="absolute -bottom-1 -right-1 bg-gray-900 text-white rounded-full p-1 border-2 border-black">
                <Github className="w-3 h-3" />
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg sm:text-xl font-bold text-white truncate">
                  {profile.name}
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs bg-gray-900 border border-gray-800 px-2.5 py-0.5 rounded-md text-gray-300">
                  <FolderGit2 className="w-3.5 h-3.5 text-purple-400" />
                  {repos.length} Repositories
                </span>
              </div>
              <p className="text-sm font-jetbrains-mono text-purple-400">
                @{profile.username}
              </p>
              {profile.bio && (
                <p className="text-gray-400 text-xs sm:text-sm mt-1 line-clamp-2">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          <a
            href={profile.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 hover:border-purple-500 text-white text-xs sm:text-sm font-medium transition-all duration-200 flex-shrink-0"
          >
            <Github className="w-4 h-4" />
            <span>Visit GitHub</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Language Filter & Auto-Sync Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleLanguageSelect("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 border cursor-pointer ${
              selectedLang === "all"
                ? "bg-purple-600 text-white border-purple-500"
                : "bg-gray-900 text-gray-400 border-gray-800 hover:text-white hover:border-gray-700"
            }`}
          >
            All ({repos.length})
          </button>
          {languageFilters.map(([lang, count]) => {
            const meta = getLanguageMeta(lang);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => handleLanguageSelect(lang)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 border cursor-pointer ${
                  selectedLang === lang
                    ? "bg-purple-600 text-white border-purple-500"
                    : "bg-gray-900 text-gray-400 border-gray-800 hover:text-white hover:border-gray-700"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: meta.dot }}
                />
                <span>
                  {lang} ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                isSyncing ? "bg-yellow-400 animate-pulse" : "bg-emerald-500"
              }`}
            />
            {isSyncing
              ? "Syncing GitHub..."
              : lastSyncedAt
                ? `Auto-synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Auto-sync active"}
          </span>
          <button
            type="button"
            onClick={() => syncGitHub({ force: true })}
            disabled={isSyncing}
            title="Refresh repositories from GitHub now"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-900 border border-gray-800 hover:border-purple-500 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Code Window Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {displayedRepos.map((repo) => (
          <RepoCodeWindowCard key={repo.id || repo.name} repo={repo} />
        ))}
      </div>

      {/* Load More */}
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

export default GitHubShowcase;

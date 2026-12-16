"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Components";
import { ArrowLeft, ArrowUp, X, Languages, Loader2 } from "lucide-react";
import { useState, useEffect, useMemo, useCallback, memo } from "react";
import dynamic from "next/dynamic";
import { useDeviceType } from "@/hooks/useDeviceType";

// Lazy load ReactMarkdown - hanya load saat diperlukan
const ReactMarkdown = dynamic(() => import("react-markdown"), {
  ssr: false,
  loading: () => (
    <div className="text-gray-400 animate-pulse">Loading content...</div>
  ),
});

// Memoized Markdown component untuk mencegah re-render yang tidak perlu
const MemoizedMarkdown = memo(({ content }) => {
  return <ReactMarkdown>{content}</ReactMarkdown>;
}, (prevProps, nextProps) => prevProps.content === nextProps.content);

MemoizedMarkdown.displayName = "MemoizedMarkdown";

export default function BlogPostClient({ post }) {
  const router = useRouter();
  const [scrollPercentage, setScrollPercentage] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [lang, setLang] = useState("id");
  const [translatedPost, setTranslatedPost] = useState(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState(null);
  const { isMobileDevice, isDesktopDevice, viewportWidth } = useDeviceType();

  const translationStorageKey = useMemo(
    () =>
      `blog-tr-en:${post.id}:${(post.title || "").length}:${(post.content || "").length}`,
    [post.id, post.title, post.content]
  );

  const translateToEnglish = useCallback(
    async ({ ignoreStateCache = false } = {}) => {
      setTranslateError(null);

      if (!ignoreStateCache && translatedPost) {
        setLang("en");
        try {
          localStorage.setItem("blog-preferred-lang", "en");
        } catch {}
        return;
      }

      // Check sessionStorage cache first for instant switching
      try {
        const cached = sessionStorage.getItem(translationStorageKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed?.title && parsed?.content) {
            setTranslatedPost(parsed);
            setLang("en");
            localStorage.setItem("blog-preferred-lang", "en");
            return;
          }
        }
      } catch {}

      setIsTranslating(true);
      try {
        const res = await fetch(
          `/api/translate?slug=${encodeURIComponent(post.id)}&to=en`
        );
        const data = await res.json();
        if (!res.ok || !data?.content) {
          throw new Error(data?.error || "Translation failed");
        }

        const translated = {
          title: data.title,
          excerpt: data.excerpt,
          content: data.content,
        };
        setTranslatedPost(translated);
        setLang("en");

        try {
          sessionStorage.setItem(
            translationStorageKey,
            JSON.stringify(translated)
          );
          localStorage.setItem("blog-preferred-lang", "en");
        } catch {}
      } catch (err) {
        setTranslateError(
          err?.message || "Failed to translate article. Please try again."
        );
      } finally {
        setIsTranslating(false);
      }
    },
    [post.id, translatedPost, translationStorageKey]
  );

  const handleLanguageChange = (nextLang) => {
    if (nextLang === lang && !translateError) return;
    if (nextLang === "id") {
      setLang("id");
      setTranslateError(null);
      try {
        localStorage.setItem("blog-preferred-lang", "id");
      } catch {}
      return;
    }
    translateToEnglish();
  };

  // Reset translation state when switching to a different article and honor saved preference
  useEffect(() => {
    setTranslatedPost(null);
    setTranslateError(null);
    setLang("id");

    try {
      if (localStorage.getItem("blog-preferred-lang") === "en") {
        translateToEnglish({ ignoreStateCache: true });
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id]);

  const displayTitle =
    lang === "en" && translatedPost?.title ? translatedPost.title : post.title;
  const displayExcerpt =
    lang === "en" && translatedPost?.excerpt
      ? translatedPost.excerpt
      : post.excerpt;
  const displayContent =
    lang === "en" && translatedPost?.content
      ? translatedPost.content
      : post.content;
  
  // Tentukan margin berdasarkan device type - memoized untuk performa
  // Desktop asli: margin normal (290px) dengan centering
  // Mobile di desktop mode: margin lebih kecil (100px) dengan centering
  // Mobile: margin kecil dengan centering yang tepat
  const articleMargin = useMemo(() => {
    // Fallback jika viewportWidth belum terdeteksi (0 atau undefined)
    const width = viewportWidth || (typeof window !== 'undefined' ? window.innerWidth : 768);
    
    if (width < 768) {
      return "mx-auto max-w-full px-[38px]"; // Mobile viewport (< 768px) - centered dengan padding
    }
    // Viewport >= 768px (desktop mode)
    if (isMobileDevice) {
      return "mx-auto max-w-[calc(100vw-200px)] px-[100px]"; // Mobile device di desktop mode dengan centering
    }
    return "mx-auto max-w-[calc(100vw-580px)] px-[290px]"; // Desktop asli dengan centering
  }, [viewportWidth, isMobileDevice]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Loading progress bar - track page load
  useEffect(() => {
    setIsLoading(true);
    setLoadingProgress(0);

    let progressInterval;
    let domCheckInterval;
    let timeout;
    const imageLoadHandlers = [];

    // Simulate initial progress
    const simulateProgress = () => {
      let currentProgress = 0;
      progressInterval = setInterval(() => {
        if (currentProgress < 80) {
          currentProgress += Math.random() * 15 + 5; // Random increment between 5-20
          currentProgress = Math.min(currentProgress, 80);
          setLoadingProgress(Math.floor(currentProgress));
        }
      }, 100);
    };

    // Check when all resources are loaded
    const handleComplete = () => {
      if (progressInterval) clearInterval(progressInterval);
      if (domCheckInterval) clearInterval(domCheckInterval);
      if (timeout) clearTimeout(timeout);
      
      // Remove all image event listeners
      imageLoadHandlers.forEach(({ img, handler }) => {
        img.removeEventListener('load', handler);
        img.removeEventListener('error', handler);
      });
      imageLoadHandlers.length = 0;

      setLoadingProgress(100);
      setTimeout(() => {
        setIsLoading(false);
      }, 300); // Small delay to show 100% before hiding
    };

    // Check images loaded
    const checkImagesLoaded = () => {
      const images = document.querySelectorAll('img');
      if (images.length === 0) {
        handleComplete();
        return;
      }

      let loadedCount = 0;
      const totalImages = images.length;

      const imageLoadHandler = (img) => () => {
        loadedCount++;
        const progress = 80 + Math.floor((loadedCount / totalImages) * 20);
        setLoadingProgress(Math.min(progress, 100));
        
        if (loadedCount === totalImages) {
          handleComplete();
        }
      };

      images.forEach((img) => {
        const handler = imageLoadHandler(img);
        if (img.complete) {
          loadedCount++;
          const progress = 80 + Math.floor((loadedCount / totalImages) * 20);
          setLoadingProgress(Math.min(progress, 100));
        } else {
          img.addEventListener('load', handler);
          img.addEventListener('error', handler); // Count errors as loaded
          imageLoadHandlers.push({ img, handler });
        }
      });

      // If all images are already loaded
      if (loadedCount === totalImages) {
        handleComplete();
      }
    };

    // Start progress simulation
    simulateProgress();

    // Check DOM ready state
    const checkDOMReady = () => {
      if (document.readyState === 'complete') {
        if (domCheckInterval) clearInterval(domCheckInterval);
        // Wait a bit for React to render
        setTimeout(() => {
          checkImagesLoaded();
        }, 100);
      }
    };

    // Initial DOM check
    checkDOMReady();

    // Poll DOM ready state
    domCheckInterval = setInterval(checkDOMReady, 50);

    // Fallback timeout - ensure progress bar disappears even if something goes wrong
    timeout = setTimeout(() => {
      handleComplete();
    }, 5000);

    // Also listen to window load event
    window.addEventListener('load', handleComplete, { once: true });

    return () => {
      if (progressInterval) clearInterval(progressInterval);
      if (domCheckInterval) clearInterval(domCheckInterval);
      if (timeout) clearTimeout(timeout);
      window.removeEventListener('load', handleComplete);
      imageLoadHandlers.forEach(({ img, handler }) => {
        img.removeEventListener('load', handler);
        img.removeEventListener('error', handler);
      });
    };
  }, [post.id]); // Re-run when post changes

  // Calculate scroll percentage - optimized for mobile performance
  useEffect(() => {
    // Disable scroll percentage on mobile for better performance
    if (isMobileDevice) {
      setScrollPercentage(0);
      return;
    }

    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const windowHeight = window.innerHeight;
          const documentHeight = document.documentElement.scrollHeight;
          const scrollTop = window.scrollY || document.documentElement.scrollTop;
          
          const scrollableHeight = documentHeight - windowHeight;
          const percentage = scrollableHeight > 0 
            ? Math.round((scrollTop / scrollableHeight) * 100)
            : 0;
          
          setScrollPercentage(Math.min(100, Math.max(0, percentage)));
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll(); // Initial call

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isMobileDevice]);

  return (
    <div className="min-h-screen p-8 bg-black blog-background font-open-sans blog-tab-container">
      {/* Loading Progress Bar */}
      {isLoading && (
        <div 
          className="fixed top-0 left-0 w-full bg-transparent z-[200]"
          style={{ height: '0.9px' }}
        >
          <div
            className="h-full bg-purple-500 transition-all duration-300 ease-out"
            style={{
              width: `${loadingProgress}%`,
              boxShadow: '0 0 10px rgba(168, 85, 247, 0.8), 0 0 5px rgba(168, 85, 247, 0.5)',
            }}
          />
        </div>
      )}
      <Button
        onClick={() => router.push("/")}
        className="action-btn action-btn-close bg-gray-900 text-white hover:bg-gray-800 border border-gray-700 hover:border-red-500 w-10 h-10 md:w-auto md:h-auto md:px-2 md:py-1.5 p-0 rounded-lg animate-pulse-slow transition-all duration-300 group"
      >
        <X className="action-btn-icon w-6 h-6 md:w-4 md:h-4 md:mr-2.5 group-hover:rotate-90 transition-transform duration-300" />
        <span className="hidden md:inline">Close</span>
      </Button>
      <Link href="/blog" className="hidden md:block">
        <Button className="action-btn action-btn-back-to-blog bg-gray-900 text-white hover:bg-gray-800 border border-gray-700 hover:border-purple-500 w-10 h-10 md:w-auto md:h-auto md:px-3 md:py-1.5 p-0 hidden md:flex rounded-lg animate-pulse-slow transition-all duration-300 group">
          <ArrowLeft className="action-btn-icon w-6 h-6 md:w-4 md:h-4 md:mr-1.5 group-hover:-translate-x-1 transition-transform duration-300" />
          <span className="hidden md:inline">To Blog</span>
        </Button>
      </Link>
      <div className={`${articleMargin || 'mx-4'} blog-content mt-[40px] mb-[85px]`}>
        <article className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-gray-400 blog-article-date">
              <span>{post.date}</span>
              <span>•</span>
              <span>{post.readTime}</span>
            </div>

            {/* Auto-Translate Toggle (ID / EN) */}
            <div
              className="inline-flex items-center gap-1.5 bg-gray-900/90 border border-gray-700 rounded-lg p-1 text-xs"
              role="group"
              aria-label="Article language"
            >
              <span className="inline-flex items-center pl-1.5 pr-0.5 text-purple-400">
                {isTranslating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
              </span>
              <button
                type="button"
                onClick={() => handleLanguageChange("id")}
                disabled={isTranslating}
                className={`px-2.5 py-1 rounded-md font-medium transition-all duration-200 cursor-pointer ${
                  lang === "id"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                ID
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange("en")}
                disabled={isTranslating}
                className={`px-2.5 py-1 rounded-md font-medium transition-all duration-200 cursor-pointer ${
                  lang === "en"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {isTranslating ? "Translating..." : "EN"}
              </button>
            </div>
          </div>

          {lang === "en" && translatedPost && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-purple-950/30 border border-purple-500/30 text-xs text-purple-200">
              <span>Auto-translated to English</span>
              <button
                type="button"
                onClick={() => handleLanguageChange("id")}
                className="text-purple-400 hover:text-purple-300 underline cursor-pointer"
              >
                View Original (ID)
              </button>
            </div>
          )}

          {translateError && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-red-950/30 border border-red-500/30 text-xs text-red-300">
              <span>{translateError}</span>
              <button
                type="button"
                onClick={translateToEnglish}
                className="text-red-200 hover:text-white underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <h1 className="text-4xl md:text-5xl font-bold text-white font-merriweather blog-article-title">
            {displayTitle}
          </h1>

          {/* Thumbnail Image */}
          {post.thumbnail && (
            <div className="w-full flex justify-center my-6">
              <Image
                src={post.thumbnail}
                alt={displayTitle}
                width={1200}
                height={630}
                className="w-full max-w-full h-auto object-contain rounded-lg shadow-2xl"
                priority
                quality={85}
              />
            </div>
          )}

          <div className="pt-6">
            <p className="text-xl text-gray-300 leading-relaxed mb-6 font-pt-sans blog-article-excerpt">
              {displayExcerpt}
            </p>
            <div className="text-gray-300 leading-relaxed space-y-4 prose prose-invert prose-p:text-gray-300 prose-headings:text-white prose-a:text-purple-400 prose-strong:text-white prose-code:text-pink-400 prose-img:rounded-lg prose-img:shadow-lg prose-img:my-8 prose-blockquote:border-l-4 prose-blockquote:border-purple-500 prose-blockquote:pl-6 prose-blockquote:pr-4 prose-blockquote:py-4 prose-blockquote:my-6 prose-blockquote:bg-gray-800/50 prose-blockquote:rounded-r-lg prose-blockquote:text-gray-200 prose-blockquote:italic max-w-none blog-article-content">
              <MemoizedMarkdown content={displayContent} />
            </div>
          </div>
        </article>
      </div>
      <Button
        onClick={scrollToTop}
        onMouseEnter={() => !isMobileDevice && setIsHovered(true)}
        onMouseLeave={() => !isMobileDevice && setIsHovered(false)}
        className="action-btn action-btn-back-to-top bg-gray-900 text-white hover:bg-gray-800 border border-gray-700 hover:border-purple-500 w-10 h-10 p-0 rounded-lg transition-all duration-300 group animate-float"
      >
        {isMobileDevice ? (
          // Mobile: hanya tampilkan icon arrow up
          <ArrowUp className="action-btn-icon w-6 h-6 transition-transform duration-300" />
        ) : (
          // Desktop: pertahankan behavior hover (scroll percentage atau arrow up)
          isHovered ? (
            <ArrowUp className="action-btn-icon w-6 h-6 transition-transform duration-300" />
          ) : (
            <span className="text-[10px] md:text-[10.8px] font-semibold transition-opacity duration-300">
              {scrollPercentage}%
            </span>
          )
        )}
      </Button>
    </div>
  );
}

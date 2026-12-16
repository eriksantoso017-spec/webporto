const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Optimize bundle size
  swcMinify: true,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  // Experimental features for better code splitting and tree-shaking
  experimental: {
    optimizePackageImports: ['lucide-react', 'react-markdown'],
  },
  // Webpack configuration for better code splitting and tree-shaking
  webpack: (config, { isServer, dev }) => {
    if (!isServer && !dev) {
      // Better tree-shaking in production
      config.optimization = {
        ...config.optimization,
        usedExports: true,
        // Enable module concatenation for better tree-shaking
        concatenateModules: true,
        // Better minification
        minimize: true,
      };
      
      // Improve code splitting
      if (config.optimization.splitChunks) {
        config.optimization.splitChunks = {
          ...config.optimization.splitChunks,
          chunks: 'all',
          cacheGroups: {
            ...config.optimization.splitChunks.cacheGroups,
            // Separate vendor chunk
            vendor: {
              test: /[\\/]node_modules[\\/]/,
              name: 'vendors',
              chunks: 'all',
              priority: 10,
            },
          },
        };
      }
    }
    return config;
  },
  // Note: Compression (Gzip/Brotli) is automatically handled by:
  // - Vercel (if deployed there) - automatic compression
  // - Next.js standalone server - automatic compression
  // - For custom servers, configure compression in your server (nginx/Apache)
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "placehold.co",
      },
    ],
  },
  // Security Headers
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const staticCacheHeaders = isProd
      ? [
          // Caching headers for static assets (production only so dev HMR/refresh isn't stale)
          {
            source: "/images/:path*",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
          {
            source: "/_next/static/:path*",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
          {
            source: "/_next/image/:path*",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
          {
            source: "/icons/:path*",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
          // Cache JavaScript and CSS files
          {
            source: "/_next/:path*.js",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
          {
            source: "/_next/:path*.css",
            headers: [
              {
                key: "Cache-Control",
                value: "public, max-age=31536000, immutable",
              },
            ],
          },
        ]
      : [];

    return [
      {
        source: "/:path*",
        headers: [
          // Prevent clickjacking
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          // Prevent MIME type sniffing
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          // XSS Protection
          {
            key: "X-XSS-Protection",
            value: "1; mode=block",
          },
          // Referrer Policy
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          // Permissions Policy
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // Strict Transport Security (HTTPS only)
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
        ],
      },
      ...staticCacheHeaders,
    ];
  },
};

module.exports = withBundleAnalyzer(nextConfig);

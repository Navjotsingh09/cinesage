/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        pathname: "/t/p/**",
      },
    ],
  },
  env: {
    NEXT_PUBLIC_API_URL: process.env.API_URL || "http://localhost:4000",
  },
};

module.exports = nextConfig;

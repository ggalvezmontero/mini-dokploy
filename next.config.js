/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  // nanoid v5 ships as ESM-only; Next.js needs to transpile it for API routes
  transpilePackages: ["nanoid"],
};

module.exports = nextConfig;

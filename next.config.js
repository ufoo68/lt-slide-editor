/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: __dirname,
  outputFileTracingIncludes: {
    "/api/ai/deck-agent/render": ["./node_modules/playwright-core/**/*"],
  },
  serverExternalPackages: ["playwright-core"],
};

module.exports = nextConfig;

/** @type {import('next').NextConfig} */
const path = require('node:path');

module.exports = (phase) => ({
  devIndicators: false,
  // Keep a running development preview out of production build artifacts.
  distDir: process.env.GROOMPRO_BUILD_DIR || (phase === "phase-development-server" ? ".next-dev" : ".next"),
  experimental: { cpus: 2 },
  serverExternalPackages: ["@prisma/client"],
  outputFileTracingIncludes: { "/*": ["./node_modules/.prisma/client/libquery_engine-*.so.node", "./node_modules/next/dist/compiled/cookie/**/*"], '/api/integrations/123pet/download': ['./connectors/123pet/*.ps1','./connectors/123pet/*.cmd','./connectors/123pet/README.md'], '/api/setup/prepared-data': ['./transfer-data/GroomPro-Full-Customer-and-Ticket-History.zip','./transfer-data/GroomPro-Local-Services.json'] },
  onDemandEntries: { maxInactiveAge: 600000, pagesBufferLength: 100 },
  webpack: (config, { dev }) => {
    // Keep hosted builds isolated from stale snapshots. Local Windows previews
    // can reuse Next's disk cache instead of rebuilding every route in series.
    if (dev && process.platform === "win32") {
      config.parallelism = 4;
      if (config.cache && config.cache.type === 'filesystem') config.cache.maxMemoryGenerations = 1;
    } else {
      config.cache = dev ? { type: 'memory' } : false;
      if (process.platform === "win32") config.parallelism = 1;
    }
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      '@': path.resolve(__dirname),
      '@/src': path.resolve(__dirname, 'src'),
    };
    return config;
  },
});

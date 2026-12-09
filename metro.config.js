// Metro config — exists for the expo-sqlite web worker (wa-sqlite):
// 1) 'wasm' must be a Metro asset extension, otherwise
//    expo-sqlite/web/worker.ts fails to resolve ./wa-sqlite/wa-sqlite.wasm
//    (UnableToResolveError on web).
// 2) The worker's synchronous API (execSync/getFirstSync/withTransactionSync)
//    uses SharedArrayBuffer + Atomics, which browsers only expose on
//    cross-origin-isolated documents — hence the COOP/COEP response headers.
//    (SDK 58 docs suggest COEP 'credentialless' as an alternative to
//    'require-corp'; both enable SharedArrayBuffer.)
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// 2a) Official hook: covers Metro-served responses (bundles, .wasm asset, etc.).
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhancedMiddleware = enhanceMiddleware
    ? enhanceMiddleware(middleware, metroServer)
    : middleware;
  return (req, res, next) => {
    for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
      res.setHeader(name, value);
    }
    return enhancedMiddleware(req, res, next);
  };
};

// 2b) In SDK 58 the web HTML document is served by @expo/cli's manifest
// middleware, which is prepended BEFORE the Metro middleware stack, so it
// never passes through server.enhanceMiddleware. Wrap http(s).createServer
// so the isolation headers also land on the top-level document (required:
// without them crossOriginIsolated stays false and SharedArrayBuffer —
// used by expo-sqlite's sync API — throws). Idempotent, no-op by default.
const applyIsolationHeaders = (res) => {
  for (const [name, value] of Object.entries(ISOLATION_HEADERS)) {
    if (!res.getHeader(name)) res.setHeader(name, value);
  }
};
for (const httpModule of [require('http'), require('https')]) {
  if (httpModule.__kodumiIsolationPatched) continue;
  httpModule.__kodumiIsolationPatched = true;
  const originalCreateServer = httpModule.createServer;
  httpModule.createServer = function createServerWithIsolationHeaders(...args) {
    const [handler, ...rest] = args;
    const wrappedHandler =
      typeof handler === 'function'
        ? function (req, res) {
            applyIsolationHeaders(res);
            return handler.call(this, req, res);
          }
        : handler;
    return originalCreateServer.call(this, wrappedHandler, ...rest);
  };
}

module.exports = config;

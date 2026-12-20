const path = require('node:path');

exports.outputDirectory = fallback => path.resolve(process.env.LIVE_OUTPUT_DIR || fallback);
exports.facadeHealth = async (base, timeoutMs) => {
  const response = await fetch(base + '/health', timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : undefined);
  return response.json();
};

/* LogStream starter adapter.
   If the event organizer supplies an official generator.js, keep its API and
   replace this file. This self-contained generator exposes the same simple
   stream contract so the project runs immediately without external services. */
(() => {
  "use strict";
  const levels = ["INFO", "INFO", "INFO", "DEBUG", "WARN", "ERROR"];
  const services = ["api-gateway", "auth-service", "worker-03", "billing", "cache-node", "websocket"];
  const messages = {
    INFO: ["Request completed successfully", "Health check passed", "Cache entry refreshed", "Connection pool ready", "Job acknowledged"],
    DEBUG: ["Retry policy evaluated", "Payload checksum verified", "Trace context propagated", "Worker heartbeat received"],
    WARN: ["Request latency above threshold", "Retry scheduled after transient failure", "Cache miss ratio increasing", "Rate limit approaching"],
    ERROR: ["Upstream service returned 503", "Database transaction rolled back", "Authentication token rejected", "Queue delivery failed"]
  };
  let sequence = 0;
  const pad = n => String(n).padStart(2, "0");
  function makeLog(index, live = false) {
    const level = live ? levels[Math.floor(Math.random() * levels.length)] : levels[(index * 17 + 3) % levels.length];
    const service = services[(index * 7 + 2) % services.length];
    const options = messages[level];
    const message = options[(index * 13 + (live ? Math.floor(Math.random() * options.length) : 0)) % options.length];
    const time = new Date(Date.now() - (live ? 0 : (50000 - index) * 180));
    return { id: index + 1, timestamp: `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}.${String(time.getMilliseconds()).padStart(3, "0")}`, level, service, message: live ? `${message} · trace=${(Math.random().toString(16).slice(2, 10))}` : message };
  }
  function createInitialLogs(count = 50000) {
    return Array.from({ length: count }, (_, i) => makeLog(i));
  }
  function startStream(onLog, intervalMs = 40) {
    const timer = setInterval(() => onLog(makeLog(50000 + sequence++, true)), intervalMs);
    return () => clearInterval(timer);
  }
  window.LogStreamGenerator = { createInitialLogs, startStream };
})();
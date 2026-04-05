const level = process.env.LOG_LEVEL || "info";
const levels: Record<string, number> = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60 };
const threshold = levels[level] ?? 30;

function shouldLog(lvl: string) {
  return (levels[lvl] ?? 30) >= threshold;
}

function formatMsg(lvl: string, first: unknown, second?: string) {
  const ts = new Date().toISOString();
  // Support pino-style (obj, msg) and simple (msg) signatures
  if (typeof first === "string") {
    return `[${ts}] ${lvl.toUpperCase()}: ${first}`;
  }
  const obj = typeof first === "object" && first !== null ? JSON.stringify(first) : String(first);
  const msg = second ?? "";
  return `[${ts}] ${lvl.toUpperCase()}: ${msg} ${obj}`;
}

type LogFn = (first: unknown, second?: string) => void;

export const logger: Record<string, LogFn> = {
  trace: (first, second?) => { if (shouldLog("trace")) console.debug(formatMsg("trace", first, second)); },
  debug: (first, second?) => { if (shouldLog("debug")) console.debug(formatMsg("debug", first, second)); },
  info: (first, second?) => { if (shouldLog("info")) console.log(formatMsg("info", first, second)); },
  warn: (first, second?) => { if (shouldLog("warn")) console.warn(formatMsg("warn", first, second)); },
  error: (first, second?) => { if (shouldLog("error")) console.error(formatMsg("error", first, second)); },
  fatal: (first, second?) => { if (shouldLog("fatal")) console.error(formatMsg("fatal", first, second)); },
};

// Store only a coarse source label for this tab. Raw referring URLs can contain identifiers.
const sources: Record<string, string> = {
  "chatgpt.com": "chatgpt", "claude.ai": "claude", "perplexity.ai": "perplexity",
  "gemini.google.com": "gemini", "copilot.microsoft.com": "copilot",
  "google.com": "google", "bing.com": "bing", "search.brave.com": "brave",
  "duckduckgo.com": "duckduckgo",
};

export function acquisitionSource(): string {
  const key = "diagnosticpro.acquisition";
  let source = "unknown";
  try {
    const host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "";
    if (host && host !== location.hostname.replace(/^www\./, "")) {
      source = sources[host] ?? "referral";
    } else if (new URLSearchParams(location.search).get("utm_source") === "chatgpt.com") {
      source = "chatgpt";
    } else {
      const cached = JSON.parse(sessionStorage.getItem(key) || "null");
      if (cached && cached.until > Date.now()) return cached.source;
    }
    sessionStorage.setItem(key, JSON.stringify({ source, until: Date.now() + 30 * 60 * 1000 }));
  } catch {
    // Storage is optional in restricted browsers.
  }
  return source;
}

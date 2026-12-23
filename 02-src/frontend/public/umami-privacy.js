// Customer-specific URLs and Stripe return parameters must stay out of visitor analytics.
window.diagnosticProAnalytics = function (_type, payload) {
  // Automated browsers are our own tests or bots, never customers.
  if (navigator.webdriver) return false;
  const page = new URL(payload.url || location.href, location.origin);
  if (/^\/(?:report|reports|auth|checkout|evidence|view)(?:\/|$)/.test(page.pathname)) return false;
  return {
    ...payload,
    url: page.pathname,
    referrer: payload.referrer ? new URL(payload.referrer, location.origin).origin : "",
  };
};

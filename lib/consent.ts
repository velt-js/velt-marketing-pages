// First-party cookie-consent store.
//
// The visitor's choice lives in a single first-party cookie (`velt_consent`)
// so it survives reloads and is shared by every page on velt.dev. Nothing
// non-essential may load until a choice exists and grants that category:
// components/consent/ConsentManager.tsx reads this store and only then
// mounts the matching scripts in components/analytics/Analytics.tsx.
//
// Categories:
//   - essential: always on (site operation, the consent cookie itself, the
//     Intercom support chat). Not stored; cannot be turned off.
//   - analytics: product analytics (GA4, Amplitude).
//   - marketing: ad pixels and B2B visitor identification (Google Ads,
//     Reddit, X, Apollo, reb2b, Common Room).

export type ConsentChoice = {
  analytics: boolean;
  marketing: boolean;
  /** Epoch ms when the visitor made this choice. */
  updatedAt: number;
};

/** Bump when categories change in a way that needs fresh consent. */
const CONSENT_VERSION = 1;
const CONSENT_COOKIE = "velt_consent";
/** Re-ask after ~6 months, the common guidance for consent lifetime. */
const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 182;

const CHANGE_EVENT = "velt:consent-change";
const OPEN_EVENT = "velt:consent-open";

/**
 * Cookies set by the gated third parties, per category. When a category is
 * denied we delete these (best effort: only first-party cookies visible to
 * JS), both when consent is withdrawn and on every later page load, since
 * some trackers rewrite their cookies while the page unloads.
 */
const TRACKING_COOKIE_PATTERNS: Record<"analytics" | "marketing", RegExp[]> = {
  analytics: [
    /^_ga/, // Google Analytics
    /^_gid$/,
    /^mp_/, // Mixpanel (removed from the site; clears old cookies)
    /^AMP_/, // Amplitude
  ],
  marketing: [
    /^_gcl/, // Google Ads
    /^_rdt/, // Reddit
    /^_li/, // LinkedIn (loaded by reb2b)
    /^_lc2/,
    /^signals-sdk/, // Common Room
    /^apollo/i,
    /^muc_ads$/, // X
    /^personalization_id$/,
  ],
};

/** Parses the consent cookie; returns null when absent, stale or malformed. */
function parseConsent(raw: string | undefined): ConsentChoice | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as {
      v?: number;
      a?: number;
      m?: number;
      t?: number;
    };
    if (data.v !== CONSENT_VERSION) return null;
    return {
      analytics: data.a === 1,
      marketing: data.m === 1,
      updatedAt: typeof data.t === "number" ? data.t : 0,
    };
  } catch {
    return null;
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

// Cache keyed on the raw cookie string so useSyncExternalStore gets a stable
// object between renders.
let cachedRaw: string | undefined;
let cachedChoice: ConsentChoice | null = null;

/** Current consent, or null when the visitor has not chosen yet. */
export function getConsent(): ConsentChoice | null {
  const raw = readCookie(CONSENT_COOKIE);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedChoice = parseConsent(raw);
  }
  return cachedChoice;
}

/**
 * Removes cookies set by trackers in any category the visitor denied, on this
 * host and its parent domains.
 */
export function clearDeniedTrackingCookies(choice: {
  analytics: boolean;
  marketing: boolean;
}): void {
  const patterns = [
    ...(choice.analytics ? [] : TRACKING_COOKIE_PATTERNS.analytics),
    ...(choice.marketing ? [] : TRACKING_COOKIE_PATTERNS.marketing),
  ];
  if (patterns.length === 0) return;
  const names = document.cookie
    .split("; ")
    .map((part) => part.split("=")[0])
    .filter((name) => patterns.some((re) => re.test(name)));
  if (names.length === 0) return;

  // Cookies may be scoped to the host or to any parent domain (.velt.dev).
  const hostParts = window.location.hostname.split(".");
  const domains: (string | null)[] = [null];
  for (let i = 0; i < hostParts.length - 1; i++) {
    domains.push(`.${hostParts.slice(i).join(".")}`);
  }
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${
        domain ? `; Domain=${domain}` : ""
      }`;
    }
  }
}

/**
 * Saves the visitor's choice. Granting more loads the newly allowed scripts
 * in place; withdrawing anything already granted clears tracker cookies and
 * reloads, since a loaded third-party script cannot be unloaded.
 */
export function setConsent(choice: {
  analytics: boolean;
  marketing: boolean;
}): void {
  const previous = getConsent();
  const value = encodeURIComponent(
    JSON.stringify({
      v: CONSENT_VERSION,
      a: choice.analytics ? 1 : 0,
      m: choice.marketing ? 1 : 0,
      t: Date.now(),
    }),
  );
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;

  const withdrew =
    (previous?.analytics && !choice.analytics) ||
    (previous?.marketing && !choice.marketing);
  if (withdrew) {
    clearDeniedTrackingCookies(choice);
    window.location.reload();
    return;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Subscribe to consent changes (for useSyncExternalStore). */
export function subscribeConsent(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Re-opens the preferences panel, e.g. from a "Cookie settings" link. */
export function openConsentPreferences(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Subscribe to requests to open the preferences panel. */
export function onConsentPreferencesRequested(
  handler: () => void,
): () => void {
  window.addEventListener(OPEN_EVENT, handler);
  return () => window.removeEventListener(OPEN_EVENT, handler);
}

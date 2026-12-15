"use client";

// Site-wide cookie consent: renders the banner / preferences panel and mounts
// only the tracking scripts the visitor has allowed. Mounted once in
// app/layout.tsx. The stored choice lives in lib/consent.ts.

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Analytics } from "@/components/analytics/Analytics";
import {
  clearDeniedTrackingCookies,
  getConsent,
  onConsentPreferencesRequested,
  setConsent,
  subscribeConsent,
  type ConsentChoice,
} from "@/lib/consent";
import "./ConsentManager.css";

/** Server render and first hydration pass: no choice known yet. */
const getServerConsent = (): ConsentChoice | null | undefined => undefined;

export function ConsentManager() {
  // undefined = not hydrated yet (render nothing), null = no choice yet.
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsent,
    getServerConsent,
  );
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(
    () => onConsentPreferencesRequested(() => setPanelOpen(true)),
    [],
  );

  const analytics = consent?.analytics ?? false;
  const marketing = consent?.marketing ?? false;

  // Sweep up cookies left by trackers in a denied category (e.g. from before
  // consent was withdrawn). Runs once a choice exists.
  const hasChoice = consent != null;
  useEffect(() => {
    if (hasChoice) clearDeniedTrackingCookies({ analytics, marketing });
  }, [hasChoice, analytics, marketing]);

  // Amplitude is an npm SDK rather than a script tag, so it is gated here.
  // Loaded on demand so it is not even downloaded without consent.
  useEffect(() => {
    if (!analytics) return;
    import("@/lib/analytics/amplitude")
      .then(({ initAmplitude }) => initAmplitude())
      .catch((error) =>
        console.error("[Analytics] Failed to load Amplitude:", error),
      );
  }, [analytics]);

  const showBanner = consent === null || panelOpen;

  return (
    <>
      <Analytics analytics={analytics} marketing={marketing} />
      {consent !== undefined && showBanner && (
        <CookieBanner
          initial={consent}
          startInPreferences={panelOpen}
          onDone={() => setPanelOpen(false)}
        />
      )}
    </>
  );
}

type CookieBannerProps = {
  initial: ConsentChoice | null;
  startInPreferences: boolean;
  onDone: () => void;
};

function CookieBanner({ initial, startInPreferences, onDone }: CookieBannerProps) {
  const [showPreferences, setShowPreferences] = useState(startInPreferences);
  const [analytics, setAnalytics] = useState(initial?.analytics ?? false);
  const [marketing, setMarketing] = useState(initial?.marketing ?? false);
  const titleId = useId();
  const descId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  // When reopened from "Cookie settings", move focus into the panel.
  useEffect(() => {
    if (startInPreferences) rootRef.current?.focus();
  }, [startInPreferences]);

  const save = (choice: { analytics: boolean; marketing: boolean }) => {
    setConsent(choice);
    onDone();
  };

  return (
    <div
      ref={rootRef}
      className="vcc"
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-describedby={descId}
      tabIndex={-1}
      onKeyDown={(event) => {
        // Escape closes the reopened panel; a first-time visitor must choose.
        if (event.key === "Escape" && initial) onDone();
      }}
    >
      <p className="vcc-eyebrow">
        <span className="vcc-dot" aria-hidden="true" />
        Cookies
      </p>
      <h2 id={titleId} className="vcc-title">
        {showPreferences ? "Cookie preferences" : "We value your privacy"}
      </h2>
      <p id={descId} className="vcc-body">
        We use essential cookies to run this site. With your permission we
        also use analytics cookies to understand how the site is used, and
        marketing cookies to measure our ads. See our{" "}
        <a href="/privacy" className="vcc-link">
          privacy policy
        </a>
        .
      </p>

      {showPreferences && (
        <ul className="vcc-categories">
          <CategoryRow
            label="Essential"
            description="Needed for the site, support chat and saving this choice."
            checked
            disabled
          />
          <CategoryRow
            label="Analytics"
            description="Google Analytics and Amplitude usage stats."
            checked={analytics}
            onChange={setAnalytics}
          />
          <CategoryRow
            label="Marketing"
            description="Ad conversion and visitor-identification pixels (Google Ads, Reddit, X, Apollo, reb2b, Common Room)."
            checked={marketing}
            onChange={setMarketing}
          />
        </ul>
      )}

      <div className="vcc-actions">
        {showPreferences ? (
          <>
            <button
              type="button"
              className="vcc-btn vcc-btn--primary"
              onClick={() => save({ analytics, marketing })}
            >
              Save preferences
            </button>
            <button
              type="button"
              className="vcc-btn vcc-btn--outline"
              onClick={() => save({ analytics: true, marketing: true })}
            >
              Accept all
            </button>
            <button
              type="button"
              className="vcc-btn vcc-btn--outline"
              onClick={() => save({ analytics: false, marketing: false })}
            >
              Reject all
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="vcc-btn vcc-btn--primary"
              onClick={() => save({ analytics: true, marketing: true })}
            >
              Accept all
            </button>
            <button
              type="button"
              className="vcc-btn vcc-btn--outline"
              onClick={() => save({ analytics: false, marketing: false })}
            >
              Reject all
            </button>
            <button
              type="button"
              className="vcc-btn vcc-btn--text"
              onClick={() => setShowPreferences(true)}
            >
              Preferences
            </button>
          </>
        )}
      </div>
    </div>
  );
}

type CategoryRowProps = {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
};

function CategoryRow({ label, description, checked, disabled, onChange }: CategoryRowProps) {
  const id = useId();
  return (
    <li className="vcc-category">
      <div>
        <label htmlFor={id} className="vcc-category-label">
          {label}
          {disabled && <span className="vcc-always">Always on</span>}
        </label>
        <p className="vcc-category-desc">{description}</p>
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="vcc-switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
      />
    </li>
  );
}

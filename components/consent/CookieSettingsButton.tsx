"use client";

import { openConsentPreferences } from "@/lib/consent";
import "./ConsentManager.css";

/**
 * Footer control that reopens the cookie preferences panel, so visitors can
 * change or withdraw consent at any time.
 */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={`vcc-settings-link${className ? ` ${className}` : ""}`}
      onClick={openConsentPreferences}
    >
      Cookie settings
    </button>
  );
}

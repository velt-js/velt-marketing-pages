import { readFileSync } from "node:fs";
import path from "node:path";
import LegalPageView from "@/components/legal-new/LegalPageView";
import { JsonLd } from "@/app/_seo/JsonLd";
import {
  SITE_URL,
  buildBreadcrumbList,
  buildWebPageSchema,
} from "@/app/_seo/schema";
import { buildPageMetadata } from "@/app/_seo/page-metadata";

const PRIVACY_DESCRIPTION =
  "Learn how Velt collects, uses, and protects your personal information when you use our collaboration SDK and marketing website.";

// Concise hero line (the full sentence above stays the meta description).
const PRIVACY_SUBTITLE =
  "How Velt collects, uses, and protects your information across our SDK and website.";

// Policy text lives in markdown next to the legal shell; read at build time
// (the page is statically rendered).
const PRIVACY_MARKDOWN = readFileSync(
  path.join(process.cwd(), "components/legal-new/content/privacy-notice.md"),
  "utf8"
);

const PRIVACY_BREADCRUMB = buildBreadcrumbList([
  { name: "Home", url: SITE_URL },
  { name: "Privacy Notice", url: `${SITE_URL}/privacy` },
]);

const PRIVACY_WEBPAGE = buildWebPageSchema({
  name: "Privacy Notice: Velt",
  description: PRIVACY_DESCRIPTION,
  url: `${SITE_URL}/privacy`,
  breadcrumb: PRIVACY_BREADCRUMB,
});

export const metadata = buildPageMetadata({
  title: "Privacy Notice",
  description: PRIVACY_DESCRIPTION,
  path: "/privacy",
  ogImage: "/og/privacy.png",
});

export default function PrivacyPage() {
  return (
    <LegalPageView
      title="Privacy notice"
      subtitle={PRIVACY_SUBTITLE}
      markdown={PRIVACY_MARKDOWN}
      documentTitle="Privacy Notice"
    >
      <JsonLd id="ld-privacy-webpage" data={PRIVACY_WEBPAGE} />
      <JsonLd id="ld-privacy-breadcrumb" data={PRIVACY_BREADCRUMB} />
    </LegalPageView>
  );
}


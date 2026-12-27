import { m } from "#lib/paraglide/messages.js";
import { appConfig } from "#lib/shell/config.svelte.js";
import { isHostedInstance } from "#lib/shell/hosted.js";
import { legalDocumentUrls } from "#lib/shell/legal-documents.js";

/**
 * The legal pages this instance has, in the order they are listed. The legal
 * notice, accessibility and transparency pages are loomkeep.app's.
 */
export function legalLinks(): { href: string; label: string }[] {
  const documents = legalDocumentUrls();
  const hosted = isHostedInstance();
  return [
    {
      href: hosted ? "/legal/legal-notice" : "",
      label: m.common_legal_notice(),
    },
    { href: documents.privacy, label: m.common_privacy() },
    { href: documents.terms, label: m.common_terms() },
    {
      href: hosted ? "/legal/accessibility" : "",
      label: m.accessibility_page_title(),
    },
    {
      href: hosted && appConfig.socialEnabled ? "/legal/transparency" : "",
      label: m.common_transparency(),
    },
  ].filter((link) => link.href);
}

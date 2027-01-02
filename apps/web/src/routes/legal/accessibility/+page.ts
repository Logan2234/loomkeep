import { m } from "#lib/paraglide/messages.js";
import type { PageLoad } from "./$types";

export const load: PageLoad = () => ({
  meta: {
    title: `${m.accessibility_page_title()} - Loomkeep`,
    description: m.accessibility_page_description(),
  },
});

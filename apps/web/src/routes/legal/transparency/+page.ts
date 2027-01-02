import { m } from "#lib/paraglide/messages.js";
import type { PageLoad } from "./$types";

export const load: PageLoad = () => ({
  meta: {
    title: `${m.transparency_page_title()} - Loomkeep`,
    description: m.transparency_page_description(),
  },
});

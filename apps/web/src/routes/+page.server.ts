import { isUiV2Cookie, UI_VERSION_COOKIE } from "#lib/shell/ui-version.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ cookies }) => ({
  uiV2: isUiV2Cookie(cookies.get(UI_VERSION_COOKIE)),
});

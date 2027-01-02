import { defineEnvVars } from "@sveltejs/kit/env";

const optionalString = (value: string | undefined) => value;

export const variables = defineEnvVars({
  ANDROID_APP_LINKS: { schema: optionalString },
  // Where the server itself reaches the API, when not at PUBLIC_API_URL.
  API_INTERNAL_URL: { schema: optionalString },
  PUBLIC_API_URL: { public: true, schema: optionalString },
  PUBLIC_FORCE_HOSTED: { public: true, schema: optionalString },
  PUBLIC_GLITCHTIP_WEB_DSN: { public: true, schema: optionalString },
  PUBLIC_QUACKBACK_URL: { public: true, schema: optionalString },
  PUBLIC_SEARCH_INDEXING: { public: true, schema: optionalString },
  PUBLIC_SIMKL_CLIENT_ID: { public: true, schema: optionalString },
  PUBLIC_TURNSTILE_SITE_KEY: { public: true, schema: optionalString },
  PUBLIC_UMAMI_SCRIPT_URL: { public: true, schema: optionalString },
  PUBLIC_UMAMI_WEBSITE_ID: { public: true, schema: optionalString },
});

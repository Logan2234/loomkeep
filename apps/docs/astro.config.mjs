import starlight from "@astrojs/starlight";
import { defineConfig, passthroughImageService } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";
import starlightLlmsTxt from "starlight-llms-txt";
import starlightSidebarTopics from "starlight-sidebar-topics";
// By path: Node loads this file itself, before the `source` condition below
// applies, and the package's `dist/` isn't built here.
import {
  CHANGELOG_URL,
  DOCS_URL,
  FEEDBACK_URL,
  GITHUB_REPO_URL,
  ROADMAP_URL,
  STATUS_URL,
} from "../../packages/shared/src/catalog/project-links.ts";
import { umamiScript } from "./src/analytics.mjs";

// Repeated at the bottom of every topic's sidebar.
const MORE = {
  label: "More",
  collapsed: true,
  items: [
    { label: "Open Loomkeep", link: "https://loomkeep.app" },
    { label: "Status", link: STATUS_URL },
    { label: "Changelog", link: CHANGELOG_URL },
    { label: "Roadmap", link: ROADMAP_URL },
    { label: "Feedback", link: FEEDBACK_URL },
  ],
};

export default defineConfig({
  site: DOCS_URL,
  // @loomkeep/shared (the alert table) from its source, like the web: no
  // build of the package needed (docs/adr/0007). The rest is Vite's default
  // conditions, written out since vite isn't a direct dependency here.
  vite: {
    resolve: {
      conditions: ["source", "module", "browser", "development|production"],
    },
    environments: Object.fromEntries(
      ["ssr", "prerender"].map((name) => [
        name,
        {
          resolve: {
            conditions: ["source", "module", "node", "development|production"],
          },
        },
      ]),
    ),
  },
  // Only SVGs here: nothing to optimise, and no need for Sharp.
  image: { service: passthroughImageService() },
  integrations: [
    starlight({
      title: "Loomkeep Docs",
      description:
        "Using, self-hosting and scripting Loomkeep, the tracker for series, films, anime, games, books and music.",
      logo: { src: "./src/assets/logo.svg" },
      favicon: "/favicon.svg",
      head: [
        { tag: "meta", attrs: { name: "theme-color", content: "#0c0d10" } },
        {
          tag: "meta",
          attrs: { property: "og:image", content: `${DOCS_URL}/og.png` },
        },
        {
          tag: "meta",
          attrs: { name: "twitter:card", content: "summary_large_image" },
        },
        // Fetched before the stylesheet asks for them: see fonts.css.
        ...[
          "bricolage-grotesque-latin-wght-normal",
          "hanken-grotesk-latin-wght-normal",
          "space-mono-latin-400-normal",
        ].map((font) => ({
          tag: "link",
          attrs: {
            rel: "preload",
            href: `/fonts/${font}.woff2`,
            as: "font",
            type: "font/woff2",
            crossorigin: true,
          },
        })),
        ...(umamiScript ? [{ tag: "script", attrs: umamiScript }] : []),
      ],
      customCss: ["./src/styles/seance.css"],
      // English only for now; a `fr` entry is all another language needs.
      locales: { root: { label: "English", lang: "en" } },
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: GITHUB_REPO_URL,
        },
      ],
      components: {
        SocialIcons: "./src/components/SocialIcons.astro",
        Footer: "./src/components/Footer.astro",
      },
      editLink: {
        baseUrl: `${GITHUB_REPO_URL}/edit/main/apps/docs/`,
      },
      lastUpdated: true,
      disable404Route: false,
      defaultLocale: "en",
      pagination: true,
      expressiveCode: {
        // Vesper's amber-on-black is close to Séance's dark room.
        themes: ["vesper", "github-light"],
        styleOverrides: {
          borderRadius: "0.5rem",
          borderColor: ({ theme }) =>
            theme.type === "dark" ? "#2a2e38" : "#d3c7a8",
          codeBackground: ({ theme }) =>
            theme.type === "dark" ? "#15171c" : "#ffffff",
          codeFontFamily: "var(--sl-font-mono)",
          uiFontFamily: "var(--sl-font)",
          frames: {
            shadowColor: "transparent",
            editorTabBarBackground: ({ theme }) =>
              theme.type === "dark" ? "#0c0d10" : "#edeae3",
            editorActiveTabBackground: ({ theme }) =>
              theme.type === "dark" ? "#15171c" : "#ffffff",
            editorActiveTabIndicatorTopColor: ({ theme }) =>
              theme.type === "dark" ? "#f5b841" : "#8a5f0a",
            terminalTitlebarBackground: ({ theme }) =>
              theme.type === "dark" ? "#0c0d10" : "#edeae3",
            terminalTitlebarBorderBottomColor: ({ theme }) =>
              theme.type === "dark" ? "#2a2e38" : "#d3c7a8",
            terminalBackground: ({ theme }) =>
              theme.type === "dark" ? "#15171c" : "#ffffff",
          },
        },
      },
      plugins: [
        // The reference is an Astro page of its own, outside Starlight's.
        starlightLinksValidator({
          exclude: ({ link }) => link.startsWith("/api/reference/"),
        }),
        starlightLlmsTxt(),
        starlightSidebarTopics(
          [
            {
              label: "Guide",
              link: "/guide/",
              icon: "open-book",
              items: [
                {
                  label: "Using Loomkeep",
                  items: [
                    { label: "Key concepts", link: "/guide/" },
                    "guide/install",
                    "guide/android-app",
                    "guide/calendar-and-feeds",
                    "guide/notifications",
                    "guide/messages",
                    "guide/security",
                    "guide/your-data",
                    "guide/free-and-premium",
                    "guide/faq",
                  ],
                },
                {
                  label: "Importing",
                  items: [{ autogenerate: { directory: "guide/imports" } }],
                },
                MORE,
              ],
            },
            {
              label: "Self-hosting",
              link: "/self-hosting/",
              icon: "laptop",
              items: [
                {
                  label: "Getting started",
                  items: [
                    { label: "Overview", link: "/self-hosting/" },
                    "self-hosting/requirements",
                    "self-hosting/installation",
                    "self-hosting/catalogues",
                    "self-hosting/email-and-push",
                    "self-hosting/https",
                    "self-hosting/cloudflare",
                  ],
                },
                {
                  label: "Running it",
                  items: [
                    "self-hosting/configuration",
                    "self-hosting/instance-settings",
                    "self-hosting/opening-up",
                    "self-hosting/administration",
                    "self-hosting/scheduled-jobs",
                    "self-hosting/telemetry",
                    "self-hosting/upgrades-and-backups",
                    "self-hosting/premium",
                    "self-hosting/troubleshooting",
                  ],
                },
                {
                  label: "Optional services",
                  items: [
                    {
                      autogenerate: {
                        directory: "self-hosting/optional-services",
                      },
                    },
                  ],
                },
                MORE,
              ],
            },
            {
              label: "API",
              link: "/api/",
              icon: "puzzle",
              items: [
                {
                  label: "Get started",
                  items: [
                    { label: "Quick start", link: "/api/" },
                    "api/authentication",
                    "api/concepts",
                    "api/conventions",
                  ],
                },
                {
                  label: "Recipes",
                  items: [{ autogenerate: { directory: "api/recipes" } }],
                },
                {
                  label: "Going further",
                  items: [
                    "api/errors",
                    "api/rate-limits",
                    "api/security",
                    "api/feeds",
                    "api/typed-client",
                    "api/versioning",
                  ],
                },
                { label: "Reference", link: "/api/reference/" },
                MORE,
              ],
            },
            {
              label: "Project",
              link: "/project/",
              icon: "heart",
              items: [
                { label: "About", link: "/project/" },
                "project/contributing",
                "project/architecture",
                "project/security",
                "project/license",
                "project/translating",
                "project/credits",
                MORE,
              ],
            },
          ],
          // The home page is the way into every topic, not part of one.
          { exclude: ["/", "/404"] },
        ),
      ],
    }),
  ],
});

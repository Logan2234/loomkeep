import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { sveltekit } from "@sveltejs/kit/vite";
import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

// The sveltekit() plugin (not the full vite.config.ts stack — no PWA/
// Tailwind) is needed as soon as a test imports anything
// that touches SvelteKit's own virtual modules: #lib/* aliases, $app/env/*,
// $app/*. apps/lib/api/errors.spec.ts needs both (#lib/paraglide/messages
// and $app/env/public via core.ts's ApiError).
export default defineConfig({
  // @loomkeep/shared from its source, as in vite.config.ts.
  resolve: { conditions: ["source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  plugins: [
    // The dev server and the build leave messages.js pointing at the
    // plugin's virtual modules, so tests compile through the plugin too.
    paraglideVitePlugin({ project: "./project.inlang" }),
    sveltekit({
      files: { serviceWorker: "src/service-worker/service-worker" },
    }),
  ],
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.spec.ts"],
          exclude: ["src/**/*.svelte.spec.ts"],
        },
      },
      {
        extends: true,
        // Without the "browser" condition, `svelte` resolves to its server
        // build, where mount() — and so render() — is unavailable.
        resolve: { conditions: ["browser"] },
        test: {
          name: "component",
          // The real SDK imports virtual $app modules, which Node cannot resolve.
          server: { deps: { inline: ["@sentry/sveltekit"] } },
          environment: "happy-dom",
          include: ["src/**/*.svelte.spec.ts"],
          setupFiles: ["./src/lib/test/setup.ts"],
        },
      },
    ],
    // Happy DOM currently emits an unhandled AbortError when Svelte cancels
    // an animation. This is a known Web Animations API bug (happy-dom#2339).
    // Filter only that specific error; other unhandled errors still fail tests.
    onUnhandledError(error) {
      const stack = error.stack ?? "";
      if (
        error.name === "AbortError" &&
        error.message === "The animation was canceled." &&
        stack.includes("happy-dom/lib/animation/Animation.js") &&
        stack.includes("svelte/src/internal/client/dom/elements/transitions.js")
      ) {
        return false;
      }
      return true;
    },
    coverage: {
      provider: "v8",
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,svelte}"],
      // Codecov reads lcov, which Vitest's v8 defaults omit.
      reporter: ["lcov", "text", "html"],
      exclude: ["src/**/*.spec.ts", "src/lib/test/**"],
    },
  },
});

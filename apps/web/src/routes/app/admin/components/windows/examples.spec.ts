import { expect, it } from "vitest";
import { ON_THEIR_PAGE, WINDOWS } from "./examples";

const SOURCES = import.meta.glob<string>("/src/**/*.svelte", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** What the others are made of. */
const BRICKS = [
  "lib/ui/Dropdown.svelte",
  "lib/ui/Modal.svelte",
  "routes/app/admin/components/OverlayShowcase.svelte",
];

/** Gone with the V1. */
const V1_ONLY = [
  "lib/home/WidgetConfigModal.svelte",
  "lib/library/StatusCorrectionModal.svelte",
  "lib/lists/ListMembersModal.svelte",
  "lib/onboarding/OnboardingCard.svelte",
  "lib/profile/EditAvatarModal.svelte",
  "lib/profile/EditProfileModal.svelte",
  "lib/profile/ProfileConnectionsModal.svelte",
  "lib/reports/ReportModal.svelte",
  "lib/sessions/SessionDock.svelte",
  "routes/app/achievements/components/AchievementDrawer.svelte",
  "routes/app/admin/cache/CacheItemPanel.svelte",
  "routes/app/media/[type]/[id]/components/WhereToWatch.svelte",
];

// A window missing here is a window nobody looks at when the design changes.
// A new one takes an example in WINDOWS, or its page in ON_THEIR_PAGE.
it("shows every window of the app", () => {
  const opening = Object.entries(SOURCES)
    .filter(([, source]) =>
      /<(Modal|Drawer|SidePanel|LightboxFrame)\b/.test(source),
    )
    .map(([path]) => path.replace("/src/", ""));
  const shown = [
    ...Object.values(WINDOWS)
      .flat()
      .map((example) => example.path),
    ...Object.keys(ON_THEIR_PAGE),
    ...BRICKS,
    ...V1_ONLY,
  ];

  expect(shown.toSorted()).toEqual(opening.toSorted());
});

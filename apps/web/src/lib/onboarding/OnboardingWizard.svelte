<script lang="ts">
  import { STARTER_DOMAINS } from "@loomkeep/shared/catalog";
  import { isHostedInstance } from "#lib/shell/hosted.js";
  import {
    STORAGE_KEYS,
    LEGACY_STORAGE_KEYS,
  } from "#lib/constants/storage-keys.js";

  import {
    readSessionStorage,
    writeSessionStorage,
    removeSessionStorage,
  } from "#lib/ui/local-storage.js";

  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    checkUsernameAvailable,
    completeOnboarding,
    getShowcase,
    getWatchProviderCatalog,
    updateMe,
    updateUsername,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import {
    getGhostSwitchImpact,
    updatePrivacySettings,
  } from "#lib/api/social.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { appConfig } from "#lib/shell/config.svelte.js";
  import { DOMAINS } from "#lib/constants/domains.js";
  import { THEME_DEFINITIONS } from "#lib/constants/theme-definitions.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { createDomainToggle } from "#lib/work/domain-toggle.svelte.js";
  import { isDomainOffered } from "#lib/work/domain-availability.js";
  import { formatDate, formatRegion } from "#lib/ui/format.js";
  import { useOnboardingChecklist } from "#lib/gamification/onboarding-checklist.svelte.js";
  import { layout } from "#lib/shell/layout.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { languageName } from "#lib/shell/locales.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { isNativeApp } from "#lib/native/app-shell.js";
  import { successFeedback, tapFeedback } from "#lib/native/haptics.js";
  import { celebrateWelcome } from "#lib/onboarding/onboarding-celebration.svelte.js";
  import { onboardingReplay } from "#lib/onboarding/onboarding-replay.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { ACCESS } from "#lib/social/privacy-options.js";
  import StarterWall from "#lib/starter/StarterWall.svelte";
  import {
    disablePush,
    enablePush,
    isPushSupported,
  } from "#lib/notifications/push.js";
  import { createWatchProviderToggle } from "#lib/media/watch-provider-toggle.svelte.js";
  import type { IconName } from "#lib/types/icon-name.js";
  import {
    DigestCadence,
    Domain,
    PREMIUM_DOMAINS,
    ProfileAccess,
  } from "@loomkeep/shared/enums";
  import { USER_LIMITS } from "@loomkeep/shared/contracts";
  import { useQueryClient } from "@tanstack/svelte-query";
  import type { Snippet } from "svelte";
  import { backOut } from "svelte/easing";
  import { scale } from "svelte/transition";
  import Avatar from "../ui/Avatar.svelte";
  import BrandMark from "../ui/BrandMark.svelte";
  import EditAvatarModal from "../profile/EditAvatarModal.svelte";
  import ProfileEditor from "../profile/ProfileEditor.svelte";
  import GhostSwitchModal from "../profile/GhostSwitchModal.svelte";
  import EarlyAccessBadge from "../premium/EarlyAccessBadge.svelte";
  import Icon from "../ui/Icon.svelte";
  import SegmentedControl from "../ui/SegmentedControl.svelte";
  import Switch from "../ui/Switch.svelte";
  import ThemePreview from "../shell/ThemePreview.svelte";
  import Wizard from "../ui/Wizard.svelte";
  import AcquisitionSourcePrompt from "./AcquisitionSourcePrompt.svelte";
  import { deriveStepViews, stepLabel } from "./onboarding-checklist";
  import Wordmark from "#lib/ui/Wordmark.svelte";

  const PICKABLE_DOMAINS: { id: Domain; example: () => string }[] = [
    { id: Domain.MEDIA, example: m.onboarding_domain_media_example },
    { id: Domain.GAMES, example: m.onboarding_domain_games_example },
    { id: Domain.BOOKS, example: m.onboarding_domain_books_example },
    { id: Domain.MUSIC, example: m.common_albums },
    { id: Domain.PODCASTS, example: m.onboarding_domain_podcasts_example },
  ];

  // One the instance offers, and that this account's plan can open.
  const pickableDomains = $derived(
    PICKABLE_DOMAINS.filter(
      ({ id }) =>
        isDomainOffered(id) &&
        !(auth.isPremiumLocked && PREMIUM_DOMAINS.includes(id)),
    ),
  );

  // The starter deck only for a domain it can deal from (UX-09).
  const MAX_STEPS = 6;
  const STEPS = $derived([
    { id: "welcome", label: m.common_welcome() },
    { id: "domains", label: m.common_domains() },
    ...((auth.user?.enabledDomains ?? []).some((id) =>
      (STARTER_DOMAINS as readonly Domain[]).includes(id),
    )
      ? [{ id: "starter", label: m.onboarding_step_starter() }]
      : []),
    { id: "profile", label: m.onboarding_step_profile() },
    { id: "settings", label: m.common_settings() },
    { id: "done", label: m.onboarding_step_done() },
  ]);

  // Survives the full-page reload that a language change triggers (setLocale
  // navigates/reloads by design — see AppearanceSection) so switching FR/EN
  // mid-wizard doesn't bounce the user back to step 1.
  const STEP_STORAGE_KEY = STORAGE_KEYS.onboardingStep;

  function readStoredStep(): number {
    if (!browser) return 0;
    const n = Number(
      readSessionStorage(STEP_STORAGE_KEY, LEGACY_STORAGE_KEYS.onboardingStep),
    );
    return Number.isInteger(n) && n >= 0 && n < MAX_STEPS ? n : 0;
  }

  let activeIndex = $state(readStoredStep());

  $effect(() => {
    if (browser) writeSessionStorage(STEP_STORAGE_KEY, String(activeIndex));
  });

  const stepId = $derived(STEPS[Math.min(activeIndex, STEPS.length - 1)].id);
  const reduced = prefersReducedMotion();
  const v2 = isUiV2();
  const queryClient = useQueryClient();

  const hint = $derived.by((): string | Snippet | undefined => {
    switch (stepId) {
      case "welcome":
        return layout.compact ? m.onboarding_hint_swipe() : arrowKeysHint;
      case "domains":
        if (pickedCount === 0) return m.onboarding_domains_none();
        return pickedCount > 1
          ? m.onboarding_domains_count_many({ count: pickedCount })
          : m.onboarding_domains_count_one();
      case "profile":
        return m.common_optional();
      case "settings":
        return m.onboarding_settings_later();
      default:
        return undefined;
    }
  });

  const nextLabel = $derived(
    stepId === "welcome"
      ? m.onboarding_start()
      : stepId === "done"
        ? m.onboarding_done_open()
        : undefined,
  );

  // ── Welcome ─────────────────────────────────────────────────────────────

  // The sign-in wall's covers when the instance can name some, warm
  // projector hues until then.
  const showcase = createApiQuery(() => ({
    key: keys.showcase(),
    fetch: getShowcase,
    retry: 0,
  }));
  const HUES = [32, 200, 330, 150, 265, 12, 185, 48, 290, 110];
  const tileAt = (covers: string[], i: number) =>
    covers.length >= 8
      ? { src: covers[i % covers.length], bg: null }
      : {
          src: null,
          bg: `linear-gradient(165deg, hsl(${HUES[i % HUES.length]} 45% 40%), hsl(${(HUES[i % HUES.length] + 35) % 360} 50% 13%))`,
        };
  // Columns, every other one dropped by half a poster: the staggered shelf
  // the sign-in wall uses, never a hole in the middle of a row.
  function wallColumns(columns: number, perColumn: number) {
    const covers = showcase.data?.posters ?? [];
    return Array.from({ length: columns }, (_, c) =>
      Array.from({ length: perColumn }, (_, r) =>
        tileAt(covers, c * perColumn + r),
      ),
    );
  }

  const FEATURES = $derived(
    [
      {
        icon: "check" as IconName,
        title: m.onboarding_welcome_progress_title(),
        body: m.onboarding_welcome_progress_body(),
      },
      {
        icon: "calendar" as IconName,
        title: m.onboarding_welcome_releases_title(),
        body: m.onboarding_welcome_releases_body(),
      },
      {
        icon: "trophy" as IconName,
        title: m.onboarding_welcome_xp_title(),
        body: m.onboarding_welcome_xp_body(),
      },
      appConfig.socialEnabled && {
        icon: "message" as IconName,
        title: m.onboarding_welcome_friends_title(),
        body: m.onboarding_welcome_friends_body(),
      },
      {
        icon: "download" as IconName,
        title: m.onboarding_welcome_import_title(),
        body: m.onboarding_welcome_import_body(),
      },
      !layout.compact &&
        !isNativeApp() && {
          icon: "smartphone" as IconName,
          title: m.onboarding_welcome_android_title(),
          body: m.onboarding_welcome_android_body(),
        },
    ].filter((feature) => !!feature),
  );

  // ── Domains ─────────────────────────────────────────────────────────────

  // No error UI for the domains, timezone or theme: a hiccup just leaves the
  // still-current value showing, same call as AppearanceSection/
  // PrivacySection make for the same kind of low-stakes setting.
  const domainToggle = createDomainToggle();

  // The account always keeps one domain (the API refuses none), so unticking
  // the last one only clears the tiles here; picking again saves.
  let domainsCleared = $state(false);
  const picked = $derived(
    domainsCleared ? [] : (auth.user?.enabledDomains ?? []),
  );
  const pickedCount = $derived(picked.length);

  function toggleDomain(id: Domain) {
    tapFeedback();
    const saved = auth.user?.enabledDomains ?? [];
    if (domainsCleared) {
      domainsCleared = false;
      if (saved.length === 1 && saved[0] !== id) {
        domainToggle.toggle(id);
        domainToggle.toggle(saved[0]);
      }
    } else if (saved.length === 1 && saved[0] === id) {
      domainsCleared = true;
    } else {
      domainToggle.toggle(id);
    }
  }

  // ── Profile ─────────────────────────────────────────────────────────────

  let avatarModalOpen = $state(false);

  let username = $state(auth.user?.username ?? "");
  type UsernameCheck = "idle" | "checking" | "available" | "taken" | "error";
  let usernameCheck = $state<UsernameCheck>("idle");

  // Keyed on the value typed, so a slow answer never labels a newer one.
  const checkUsername = debounce(async (value: string) => {
    try {
      const { available } = await checkUsernameAvailable(value);
      if (username.trim() === value)
        usernameCheck = available ? "available" : "taken";
    } catch {
      if (username.trim() === value) usernameCheck = "error";
    }
  }, SEARCH_DEBOUNCE_MS);
  $effect(() => () => checkUsername.cancel());

  function onUsernameInput() {
    const value = username.trim();
    if (!value || value === auth.user?.username) {
      usernameCheck = "idle";
      checkUsername.cancel();
      return;
    }
    usernameCheck = "checking";
    checkUsername.call(value);
  }

  const saveUsernameMut = createApiMutation(() => ({
    mutate: (value: string) => updateUsername({ username: value }),
    onSuccess: () => {
      usernameCheck = "idle";
      activeIndex++;
    },
  }));

  const profileUrl = $derived(
    `${page.url.host}/app/u/${username.trim() || auth.user?.username || ""}`,
  );

  const profileAccess = $derived(auth.user?.profileAccess);

  const accessMut = createApiMutation(() => ({
    mutate: (profileAccess: ProfileAccess) =>
      updatePrivacySettings({ profileAccess }),
    onSuccess: (updated) => {
      queryClient.setQueryData(keys.privacy.settings(), updated);
      if (auth.user) auth.user.profileAccess = updated.profileAccess;
      confirmingGhost = false;
    },
    errorToast: true,
  }));

  // Figurant applies at once: same live counts and confirmation as
  // Settings › Privacy, even on a brand-new account.
  let confirmingGhost = $state(false);
  const ghostImpactMut = createApiMutation(() => ({
    mutate: () => getGhostSwitchImpact(),
    onSuccess: () => (confirmingGhost = true),
    errorToast: true,
  }));

  function setAccess(next: ProfileAccess) {
    if (next === profileAccess || accessMut.loading) return;
    if (next === ProfileAccess.GHOST) ghostImpactMut.mutate();
    else accessMut.mutate(next);
  }

  const canAdvance = $derived(
    stepId === "domains"
      ? pickedCount > 0
      : stepId === "profile"
        ? usernameCheck !== "taken" &&
          usernameCheck !== "checking" &&
          !saveUsernameMut.loading
        : true,
  );

  // ── Settings ────────────────────────────────────────────────────────────

  const setTimezoneMut = createApiMutation(() => ({
    mutate: (timezone: string) => updateMe({ timezone }),
  }));

  // Taken from the device once, silently; changed later in Settings.
  let timezoneDetected = false;
  $effect(() => {
    if (timezoneDetected || !auth.user) return;
    timezoneDetected = true;
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && detected !== auth.user.timezone) {
      setTimezoneMut.mutate(detected);
    }
  });

  const SERVICES_SHOWN = 8;
  const showServices = $derived(
    auth.user?.enabledDomains.includes(Domain.MEDIA) ?? false,
  );
  const watchRegion = $derived(auth.user?.watchRegion ?? null);
  const catalogQuery = createApiQuery(() => ({
    key: keys.catalog.watchProviders(watchRegion),
    fetch: () => getWatchProviderCatalog(watchRegion ?? undefined),
    enabled: showServices,
  }));
  const providerPicker = createWatchProviderToggle();
  const myProviders = $derived(new Set(auth.user?.watchProviderIds ?? []));
  const services = $derived(
    (catalogQuery.data?.providers ?? []).filter(
      (p, index) => index < SERVICES_SHOWN || myProviders.has(p.id),
    ),
  );

  function toggleService(id: number) {
    tapFeedback();
    providerPicker.toggle(id);
  }

  // One shared error line — starting any of the three notification
  // toggles resets the others', so a stale failure never lingers once
  // another succeeds (same pattern as CommunicationsSection).
  function resetOtherErrors(except: { reset(): void }) {
    for (const mut of [newsletterMut, emailDigestMut, pushMut]) {
      if (mut !== except) mut.reset();
    }
  }

  const newsletterMut = createApiMutation(() => ({
    mutate: (notifyNewsletter: boolean) => updateMe({ notifyNewsletter }),
  }));

  function toggleNewsletter() {
    if (!auth.user) return;
    resetOtherErrors(newsletterMut);
    newsletterMut.mutate(!auth.user.notifyNewsletter);
  }

  // No premium upsell at onboarding: a simple on/off, mapped onto the
  // (now cadence-based) preference. WEEKLY is the free default — see
  // Settings > Communications for the full daily/weekly/off picker.
  const emailDigestMut = createApiMutation(() => ({
    mutate: (notifyEmail: DigestCadence) => updateMe({ notifyEmail }),
  }));

  function toggleEmailDigest() {
    if (!auth.user) return;
    resetOtherErrors(emailDigestMut);
    emailDigestMut.mutate(
      auth.user.notifyEmail === DigestCadence.DISABLED
        ? DigestCadence.WEEKLY
        : DigestCadence.DISABLED,
    );
  }

  const pushSupported = isPushSupported();
  const isIphone =
    typeof navigator !== "undefined" && /iPhone|iPad/.test(navigator.userAgent);
  const onPhone = isNativeApp();

  // Turning push on is what asks the device for its permission; the row then
  // says how that went.
  let pushOutcome = $state<"granted" | "denied" | null>(null);

  const pushMut = createApiMutation(() => ({
    mutate: async (cadence: DigestCadence): Promise<"ok" | "denied"> => {
      if (cadence === DigestCadence.DISABLED) {
        await disablePush();
      } else {
        const ok = await enablePush();
        if (!ok) return "denied";
      }
      await updateMe({ notifyPush: cadence });
      return "ok";
    },
    onSuccess: (result, cadence) => {
      if (result === "denied") pushOutcome = "denied";
      else if (cadence !== DigestCadence.DISABLED) pushOutcome = "granted";
    },
  }));

  // A new account's push preference defaults to on, but a browser that was
  // never asked can't deliver anything: the switch starts off there.
  const browserAllows =
    onPhone ||
    (typeof Notification !== "undefined" &&
      Notification.permission === "granted");
  const pushOn = $derived(
    (auth.user?.notifyPush ?? DigestCadence.DISABLED) !==
      DigestCadence.DISABLED &&
      pushOutcome !== "denied" &&
      (pushOutcome === "granted" || browserAllows),
  );

  function togglePush() {
    resetOtherErrors(pushMut);
    pushOutcome = null;
    pushMut.mutate(pushOn ? DigestCadence.DISABLED : DigestCadence.WEEKLY);
  }

  const pushDescription = $derived.by(() => {
    if (!pushSupported) return m.notifications_push_unsupported();
    if (isIphone && !onPhone) return m.onboarding_settings_push_desc_iphone();
    if (pushOutcome === "denied")
      return onPhone
        ? m.onboarding_settings_push_denied_phone()
        : m.onboarding_settings_push_denied_browser();
    if (pushOn) return m.onboarding_settings_push_granted();
    return onPhone
      ? m.onboarding_settings_push_ask_phone()
      : m.onboarding_settings_push_ask_browser();
  });

  const notifyError = $derived(
    newsletterMut.error ?? emailDigestMut.error ?? pushMut.error,
  );

  // ── Done ────────────────────────────────────────────────────────────────

  const checklistQuery = useOnboardingChecklist();
  const firstSteps = $derived(
    checklistQuery.data
      ? deriveStepViews(checklistQuery.data.steps).slice(0, 3)
      : [],
  );

  const pickedDomains = $derived(
    PICKABLE_DOMAINS.filter(({ id }) => picked.includes(id)),
  );

  // A card number that means nothing, only stable for the account.
  const memberNumber = $derived.by(() => {
    let h = 5381;
    for (const ch of auth.user?.id ?? "") h = ((h << 5) + h) ^ ch.charCodeAt(0);
    return 1000 + ((h >>> 0) % 9000);
  });
  const memberSince = $derived(
    formatDate(auth.user?.createdAt ?? new Date(), {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).replace(/\D+/g, "."),
  );

  const facts = $derived.by(() => {
    const list: string[] = [];
    const serviceCount = auth.user?.watchProviderIds.length ?? 0;
    if (showServices && serviceCount > 0)
      list.push(
        serviceCount > 1
          ? m.onboarding_done_services_many({ count: serviceCount })
          : m.onboarding_done_services_one(),
      );
    list.push(
      pushOn
        ? m.onboarding_done_alerts_push()
        : auth.user?.notifyEmail !== DigestCadence.DISABLED
          ? m.onboarding_done_alerts_email()
          : m.onboarding_done_alerts_none(),
    );
    if (appConfig.socialEnabled && profileAccess)
      list.push(
        profileAccess === ProfileAccess.PUBLIC
          ? m.onboarding_done_profile_public()
          : profileAccess === ProfileAccess.GHOST
            ? m.onboarding_done_profile_ghost()
            : m.onboarding_done_profile_private(),
      );
    return list;
  });

  // Read once: the prompt stays up to show its thanks after answering.
  const answeredAcquisition = !!auth.user?.acquisitionSource;
  const askAcquisition = $derived(
    appConfig.askAcquisitionSource &&
      !onboardingReplay.active &&
      !answeredAcquisition,
  );

  const additionalAction = $derived(
    stepId === "done"
      ? {
          label: m.onboarding_done_import_cta(),
          onClick: async () => {
            await finish();
            await goto("/app/settings/import");
          },
        }
      : undefined,
  );

  function next() {
    const value = username.trim();
    if (stepId === "profile" && value && value !== auth.user?.username) {
      saveUsernameMut.mutate(value);
      return;
    }
    activeIndex++;
  }

  let memberCard = $state<HTMLElement>();
  let leaving = false;

  async function openHome() {
    if (leaving) return;
    leaving = true;
    successFeedback();
    if (memberCard) await celebrateWelcome(memberCard);
    await finish();
  }

  async function finish() {
    if (onboardingReplay.active) onboardingReplay.active = false;
    else await completeOnboarding();
    if (browser) removeSessionStorage(STEP_STORAGE_KEY);
  }
</script>

{#snippet brand()}
  <p
    class="font-display mb-10 ml-2.5 flex items-center gap-2 text-xl font-extrabold tracking-tight">
    <BrandMark class="h-6 w-6" />
    <Wordmark />
  </p>
{/snippet}

{#snippet arrowKeysHint()}
  <span class="inline-flex items-center gap-1.5">
    {#each ["chevron-left", "chevron-right"] as const as key (key)}
      <kbd
        class="border-border bg-surface-2 text-fg inline-grid h-6 w-6 place-items-center rounded-md border shadow-[inset_0_-2px_0_var(--color-border)]">
        <Icon name={key} class="h-3.5 w-3.5" />
      </kbd>
    {/each}
    <span class="ml-1">{m.onboarding_hint_keys()}</span>
  </span>
{/snippet}

{#snippet youngProject()}
  <p
    class="border-border text-dim v2:bg-surface v2:border-0 v2:md:bg-transparent rounded-xl border border-dashed px-3.5 py-3 text-sm leading-relaxed md:border-0 md:px-2.5 md:py-0">
    {m.onboarding_welcome_young()}
  </p>
{/snippet}

{#snippet closeReplay()}
  {#if onboardingReplay.active}
    <button
      type="button"
      class="btn-icon h-11 w-11 rounded-full"
      aria-label={m.common_close()}
      onclick={() => {
        onboardingReplay.active = false;
        if (browser) removeSessionStorage(STEP_STORAGE_KEY);
      }}>
      <Icon name="x" class="h-5 w-5" />
    </button>
  {/if}
{/snippet}

{#snippet title(text: string, lead: string)}
  <h2
    class="font-display mb-2.5 text-[1.875rem] leading-[1.05] font-extrabold tracking-tight md:mb-3 md:text-5xl">
    {text}
  </h2>
  <p
    class="text-dim mb-6 max-w-xl text-[0.95rem] leading-relaxed md:mb-8 md:text-lg">
    {lead}
  </p>
{/snippet}

<Wizard
  steps={STEPS}
  {activeIndex}
  {canAdvance}
  {additionalAction}
  {hint}
  {nextLabel}
  fullscreen
  asideHeader={brand}
  aside={youngProject}
  topAction={closeReplay}
  onBack={() => activeIndex--}
  onNext={next}
  onJump={(i) => (activeIndex = i)}
  onFinish={openHome}>
  {#if stepId === "welcome"}
    <div class="lg:grid lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:gap-12">
      <div>
        <div
          class="relative -mx-5 -mt-3 mb-5 h-44 lg:hidden"
          aria-hidden="true">
          <div
            class="absolute inset-0 overflow-hidden mask-[linear-gradient(to_bottom,black_40%,transparent)]">
            {@render posterWall(7, 3, "w-16 h-24", "mt-12")}
          </div>
          <p
            class="font-display absolute bottom-1.5 left-5 z-10 flex items-center gap-2 text-lg font-extrabold">
            <BrandMark class="h-5 w-5" />
            <Wordmark />
          </p>
        </div>
        {@render title(
          m.onboarding_welcome_title({ name: auth.user?.displayName ?? "" }),
          m.onboarding_welcome_intro(),
        )}
        <ul
          class="mb-5 flex flex-col md:grid md:grid-cols-2 md:gap-x-7 md:gap-y-6">
          {#each FEATURES as feature (feature.title)}
            <li class="flex gap-3.5 py-2.5 md:flex-col md:gap-2 md:py-0">
              <span
                class="bg-accent/13 text-accent grid h-9.5 w-9.5 shrink-0 place-items-center rounded-[11px]">
                <Icon name={feature.icon} class="h-5 w-5" />
              </span>
              <div>
                <p class="mt-0.5 mb-0.5 font-bold">{feature.title}</p>
                <p class="text-dim text-sm leading-snug">{feature.body}</p>
              </div>
            </li>
          {/each}
        </ul>
        <div class="md:hidden">{@render youngProject()}</div>
      </div>
      <div
        class="relative -mt-14 -mr-16 -mb-8 hidden overflow-hidden mask-[linear-gradient(to_right,transparent,black_25%,black_80%,transparent),linear-gradient(to_bottom,transparent,black_12%,black_75%,transparent)] mask-intersect lg:block"
        aria-hidden="true">
        {@render posterWall(5, 5, "w-26 h-40", "mt-20")}
      </div>
    </div>
  {:else if stepId === "domains"}
    {@render title(m.onboarding_domains_title(), m.onboarding_domains_intro())}
    <div class="grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      {#each pickableDomains as { id, example } (id)}
        {@const on = picked.includes(id)}
        {@const accent = DOMAINS[id].accent}
        <button
          type="button"
          aria-pressed={on}
          class="bg-surface v2:border-transparent relative flex h-39 flex-col justify-end gap-1 rounded-[18px] border-[1.5px] p-4 text-left transition-[border-color,background-color,translate,scale] duration-150 ease-out active:scale-[0.97] md:h-56 md:p-5 md:hover:-translate-y-0.5 {on
            ? ''
            : 'border-border'}"
          style:border-color={on && !v2 ? accent : undefined}
          style:background-color={on
            ? `color-mix(in srgb, ${accent} ${v2 ? 22 : 12}%, var(--color-surface))`
            : undefined}
          onclick={() => toggleDomain(id)}>
          <span
            class="v2:h-7 v2:w-7 absolute top-4 left-4 grid h-11 w-11 place-items-center rounded-xl md:top-5 md:left-5 {v2
              ? ''
              : 'md:h-13 md:w-13'}"
            style:color={accent}
            style:background-color={v2
              ? undefined
              : `color-mix(in srgb, ${accent} 16%, transparent)`}>
            <Icon name={DOMAINS[id].icon} class="v2:h-7 v2:w-7 h-6 w-6" />
          </span>
          <span
            class="border-border absolute top-3.5 right-3.5 grid h-6 w-6 place-items-center rounded-full border-[1.5px] transition-colors duration-150 md:top-5 md:right-5"
            style:background-color={on ? accent : undefined}
            style:border-color={on ? accent : undefined}>
            {#if on}
              <span
                in:scale={{
                  start: 0.4,
                  duration: reduced ? 0 : 200,
                  easing: backOut,
                }}>
                <Icon name="check" class="h-3.5 w-3.5 text-white" />
              </span>
            {/if}
          </span>
          <span class="font-display text-xl font-extrabold md:text-2xl">
            {DOMAINS[id].label}
          </span>
          {#if DOMAINS[id].earlyAccess}
            <EarlyAccessBadge class="self-start" />
          {/if}
          <span class="text-dim text-xs md:text-sm">{example()}</span>
        </button>
      {/each}
    </div>
  {:else if stepId === "starter"}
    {@render title(m.starter_entry_title(), m.starter_lead())}
    <div
      class="h-[min(62dvh,36rem)] w-full max-w-sm md:h-[min(64dvh,40rem)] md:max-w-3xl">
      <StarterWall aside onfinish={() => activeIndex++} />
    </div>
  {:else if stepId === "profile"}
    {@render title(m.onboarding_profile_title(), m.onboarding_profile_intro())}
    <div
      class="flex flex-col md:grid md:max-w-3xl md:grid-cols-[10.5rem_minmax(0,1fr)] md:items-start md:gap-12">
      <button
        type="button"
        class="group mb-6 flex flex-col items-center gap-2.5 md:mb-0"
        onclick={() => (avatarModalOpen = true)}>
        <span
          class="relative rounded-full transition-transform duration-150 group-active:scale-95">
          <Avatar
            seed={auth.user?.username ?? ""}
            url={auth.user?.avatarUrl ?? null}
            size={layout.compact ? 112 : 168}
            class="block rounded-full!" />
          <span
            class="bg-btn text-btn-fg border-bg absolute right-1 bottom-1 grid h-9 w-9 place-items-center rounded-full border-[3px]"
            aria-hidden="true">
            <Icon name="camera" class="h-4 w-4" />
          </span>
        </span>
        <span
          class="text-accent text-sm font-semibold underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-current">
          {auth.user?.avatarUrl
            ? m.onboarding_profile_photo_change()
            : m.onboarding_profile_photo_add()}
        </span>
      </button>
      <div class="max-w-md">
        <label class="mb-6 block">
          <span class="mb-1.5 block text-sm font-semibold">
            {m.common_username()}
          </span>
          <span
            class="border-border bg-surface v2:border-transparent focus-within:border-accent flex h-12 items-center rounded-xl border-[1.5px] px-3.5 transition-colors">
            <span class="text-dim" aria-hidden="true">@</span>
            <input
              type="text"
              name="username"
              class="h-full min-w-0 flex-1 bg-transparent pl-0.5 text-base shadow-none! ring-0! outline-none!"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              minlength="1"
              maxlength={USER_LIMITS.username}
              bind:value={username}
              oninput={onUsernameInput} />
            {#if usernameCheck === "available"}
              <Icon name="check" class="text-success h-4 w-4 shrink-0" />
            {/if}
          </span>
          <span class="timecode text-dim mt-1.5 block text-xs">
            {m.onboarding_profile_url({ url: profileUrl })}
          </span>
          <span class="mt-1 block min-h-5 text-sm" aria-live="polite">
            {#if usernameCheck === "checking"}
              <span class="text-dim">{m.common_verifying()}</span>
            {:else if usernameCheck === "available"}
              <span class="text-success">
                {m.settings_username_available()}
              </span>
            {:else if usernameCheck === "taken"}
              <span class="text-danger">{m.settings_username_taken()}</span>
            {:else if usernameCheck === "error"}
              <span class="text-danger">
                {m.settings_username_check_error()}
              </span>
            {:else if saveUsernameMut.error}
              <span class="text-danger">{saveUsernameMut.error}</span>
            {/if}
          </span>
        </label>
        {#if appConfig.socialEnabled && profileAccess}
          <p class="font-display mb-2.5 text-lg font-extrabold">
            {m.onboarding_profile_access_title()}
          </p>
          <SegmentedControl
            label={m.onboarding_profile_access_title()}
            options={ACCESS.map((a) => ({ label: a.label, value: a.id }))}
            value={profileAccess}
            onChange={(v) => setAccess(v as ProfileAccess)} />
          <p class="text-dim mt-2 min-h-10 text-sm leading-snug">
            {ACCESS.find((a) => a.id === profileAccess)?.desc}
          </p>
        {/if}
      </div>
    </div>
  {:else if stepId === "settings"}
    {@render title(
      m.onboarding_settings_title(),
      m.onboarding_settings_intro(),
    )}
    <div class="md:grid md:max-w-4xl md:grid-cols-2 md:gap-x-12">
      <div>
        <section class="mb-6">
          <h3 class="font-display mb-0.5 text-lg font-extrabold">
            {m.common_theme()}
          </h3>
          <p class="text-dim mb-3 text-sm">
            {m.onboarding_settings_theme_desc()}
          </p>
          <div class="grid grid-cols-3 gap-2.5">
            {#each THEME_DEFINITIONS as theme (theme.mode)}
              <ThemePreview {theme} class="w-full" />
            {/each}
          </div>
        </section>
        <p class="text-dim mb-6 hidden text-sm md:block">
          {m.onboarding_settings_device({
            language: languageName(getLocale()),
            timezone: (auth.user?.timezone ?? "").replaceAll("_", " "),
          })}
        </p>
      </div>
      <div>
        {#if showServices && services.length > 0}
          <section class="mb-6">
            <h3 class="font-display mb-0.5 text-lg font-extrabold">
              {m.onboarding_settings_services_title()}
            </h3>
            <p class="text-dim mb-3 text-sm">
              {m.onboarding_settings_services_desc({
                region: formatRegion(catalogQuery.data?.region ?? "US"),
              })}
            </p>
            <div class="grid grid-cols-4 gap-2">
              {#each services as provider (provider.id)}
                {@const mine = myProviders.has(provider.id)}
                <button
                  type="button"
                  aria-pressed={mine}
                  class="v2:border-transparent v2:text-xs relative grid justify-items-center gap-1.5 rounded-xl border-[1.5px] px-1 pt-2.5 pb-2 text-center text-[0.7rem] leading-tight font-semibold transition-colors duration-150 {mine
                    ? 'border-accent text-fg v2:bg-surface-2'
                    : 'border-border text-dim v2:bg-surface hover:text-fg'}"
                  onclick={() => toggleService(provider.id)}>
                  <span
                    class="bg-surface-2 block h-9 w-9 overflow-hidden rounded-[10px] transition-[filter,opacity] duration-200 {mine
                      ? ''
                      : 'opacity-60 grayscale'}">
                    {#if provider.logoUrl}
                      <img
                        src={provider.logoUrl}
                        alt=""
                        loading="lazy"
                        class="h-full w-full object-cover"
                        decoding="async" />
                    {/if}
                  </span>
                  <span class="w-full truncate">{provider.name}</span>
                  {#if mine}
                    <span
                      class="bg-accent text-accent-fg absolute top-1 right-1 grid h-4 w-4 place-items-center rounded-full"
                      in:scale={{
                        start: 0.3,
                        duration: reduced ? 0 : 180,
                        easing: backOut,
                      }}>
                      <Icon name="check" class="h-2.5 w-2.5" />
                    </span>
                  {/if}
                </button>
              {/each}
            </div>
            {#if providerPicker.error}
              <p class="text-danger mt-2 text-sm">{providerPicker.error}</p>
            {/if}
          </section>
        {/if}
        <section class="mb-4">
          <h3 class="font-display mb-0.5 text-lg font-extrabold">
            {m.common_notifications()}
          </h3>
          <p class="text-dim mb-1 text-sm">
            {m.onboarding_settings_notify_desc()}
          </p>
          <div class="divide-border divide-y">
            <div
              class="flex min-h-16 items-center justify-between gap-4 py-2.5">
              <div>
                <p class="font-semibold">
                  {onPhone
                    ? m.onboarding_settings_push_label_phone()
                    : m.onboarding_settings_push_label_browser()}
                </p>
                <p class="text-dim text-sm leading-snug">{pushDescription}</p>
              </div>
              <Switch
                label={onPhone
                  ? m.onboarding_settings_push_label_phone()
                  : m.onboarding_settings_push_label_browser()}
                checked={pushOn}
                disabled={!pushSupported || pushMut.loading}
                onChange={togglePush} />
            </div>
            <div
              class="flex min-h-16 items-center justify-between gap-4 py-2.5">
              <div>
                <p class="font-semibold">
                  {m.onboarding_settings_email_label()}
                </p>
                <p class="text-dim text-sm leading-snug">
                  {m.onboarding_settings_email_desc()}
                </p>
              </div>
              <Switch
                label={m.onboarding_settings_email_label()}
                checked={(auth.user?.notifyEmail ?? DigestCadence.DISABLED) !==
                  DigestCadence.DISABLED}
                onChange={toggleEmailDigest} />
            </div>
            {#if isHostedInstance()}
              <div
                class="flex min-h-16 items-center justify-between gap-4 py-2.5">
                <div>
                  <p class="font-semibold">{m.common_newsletter()}</p>
                  <p class="text-dim text-sm leading-snug">
                    {m.onboarding_settings_newsletter_desc()}
                  </p>
                </div>
                <Switch
                  label={m.common_newsletter()}
                  checked={auth.user?.notifyNewsletter ?? false}
                  onChange={toggleNewsletter} />
              </div>
            {/if}
          </div>
          {#if notifyError}
            <p class="text-danger mt-2 text-sm">{notifyError}</p>
          {/if}
        </section>
        <p class="text-dim text-sm md:hidden">
          {m.onboarding_settings_device({
            language: languageName(getLocale()),
            timezone: (auth.user?.timezone ?? "").replaceAll("_", " "),
          })}
        </p>
      </div>
    </div>
  {:else}
    {@render title(m.onboarding_done_title(), m.onboarding_done_intro())}
    <div
      class="lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
      <div
        bind:this={memberCard}
        class="member-card bg-surface border-border v2:border-transparent relative mb-6 flex max-w-xl overflow-hidden rounded-[18px] border shadow-[0_18px_40px_-18px_rgba(0,0,0,0.6)] md:rounded-[22px]">
        <div class="min-w-0 flex-1 py-4.5 pr-4 pl-4.5 md:px-7 md:py-6.5">
          <p
            class="timecode v2:text-[0.8125rem] v2:tracking-normal v2:normal-case text-[0.7rem] tracking-[0.06em] uppercase md:text-xs">
            {m.onboarding_done_member_since({ date: memberSince })}
          </p>
          <p
            class="font-display mt-1.5 truncate text-[1.75rem] leading-none font-extrabold tracking-tight md:mt-2 md:text-[2.75rem]">
            {auth.user?.displayName}
          </p>
          <p class="timecode mt-1.5 mb-3 text-xs md:mb-4">
            @{auth.user?.username}
          </p>
          <div class="mb-3 flex flex-wrap gap-1.5 md:mb-4 md:gap-2">
            {#each pickedDomains as { id } (id)}
              {@const accent = DOMAINS[id].accent}
              <span
                class="v2:rounded-[9px] v2:font-semibold v2:max-md:gap-1 v2:max-md:px-2 inline-flex h-6.5 items-center gap-1.5 rounded-full px-2.5 text-xs font-bold md:h-7.5 md:text-sm"
                style:color={v2 ? undefined : accent}
                style:background-color={`color-mix(in srgb, ${accent} 16%, transparent)`}>
                {#if v2}
                  <span class="contents" style:color={accent}>
                    <Icon name={DOMAINS[id].icon} class="h-3.5 w-3.5" />
                  </span>
                {:else}
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    style:background-color={accent}></span>
                {/if}
                {DOMAINS[id].label}
              </span>
            {/each}
          </div>
          <ul class="text-dim flex flex-col gap-1 text-[0.8rem] md:text-sm">
            {#each facts as fact (fact)}
              <li class="flex items-center gap-2">
                <Icon name="check" class="text-accent h-3.5 w-3.5 shrink-0" />
                {fact}
              </li>
            {/each}
          </ul>
        </div>
        <!-- The stub: a dashed tear line with a half-punched notch at each
             end, the stamp, and a number that means nothing. -->
        <div
          class="border-border relative flex w-22 shrink-0 flex-col items-center justify-center gap-3 border-l-2 border-dashed md:w-28">
          <span
            class="bg-bg border-border absolute -top-3 -left-3 h-6 w-6 rounded-full border"
            aria-hidden="true"></span>
          <span
            class="bg-bg border-border absolute -bottom-3 -left-3 h-6 w-6 rounded-full border"
            aria-hidden="true"></span>
          <span
            class="member-stamp timecode text-accent border-accent rounded-md border-2 px-1.5 py-1.5 text-center text-[0.62rem] leading-tight font-bold tracking-[0.06em] uppercase md:text-xs">
            {m.common_welcome()}
          </span>
          <span class="timecode text-xs">
            {m.onboarding_done_number({ number: memberNumber })}
          </span>
        </div>
      </div>
      {#if firstSteps.length > 0}
        <section>
          <h3 class="font-display mb-0.5 text-lg font-extrabold">
            {m.onboarding_done_first_steps_title()}
          </h3>
          <p class="text-dim mb-2 text-sm">
            {m.onboarding_done_first_steps_desc({
              achievement: m.gamification_premiere_seance_name(),
            })}
          </p>
          <ul class="divide-border divide-y">
            {#each firstSteps as step (step.key)}
              <li class="flex min-h-13 items-center gap-3">
                {#if step.state === "done"}
                  <span
                    class="bg-accent text-accent-fg grid h-5 w-5 place-items-center rounded-full">
                    <Icon name="check" class="h-3 w-3" />
                  </span>
                {:else}
                  <span
                    class="border-dim h-5 w-5 rounded-full border-[1.5px] border-dashed"
                  ></span>
                {/if}
                <span class="font-semibold">{stepLabel(step.key)}</span>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    </div>
    {#if askAcquisition}
      <AcquisitionSourcePrompt />
    {/if}
  {/if}
</Wizard>

{#snippet posterWall(
  columns: number,
  perColumn: number,
  tile: string,
  drop: string,
)}
  <div
    class="absolute -top-14 -left-8 flex -rotate-8 gap-2 select-none lg:-top-24 lg:gap-3">
    {#each wallColumns(columns, perColumn) as column, c (c)}
      <div class="flex flex-col gap-2 lg:gap-3 {c % 2 ? drop : ''}">
        {#each column as cover, r (r)}
          <span
            class="block overflow-hidden rounded-md {tile}"
            style:background={cover.bg ?? undefined}>
            {#if cover.src}
              <img
                src={cover.src}
                alt=""
                class="h-full w-full object-cover"
                draggable="false"
                loading="lazy"
                decoding="async" />
            {/if}
          </span>
        {/each}
      </div>
    {/each}
  </div>
{/snippet}

{#if avatarModalOpen && auth.user && isUiV2()}
  <ProfileEditor
    user={auth.user}
    view="photo"
    photoOnly
    onSaved={({ avatarUrl }) => {
      if (auth.user) auth.user.avatarUrl = avatarUrl;
    }}
    onclose={() => (avatarModalOpen = false)} />
{:else if avatarModalOpen && auth.user}
  <EditAvatarModal
    seed={auth.user.username}
    avatarUrl={auth.user.avatarUrl}
    onSaved={(url) => {
      if (auth.user) auth.user.avatarUrl = url;
    }}
    onclose={() => (avatarModalOpen = false)} />
{/if}

{#if confirmingGhost && ghostImpactMut.data}
  <GhostSwitchModal
    impact={ghostImpactMut.data}
    loading={accessMut.loading}
    onconfirm={() => accessMut.mutate(ProfileAccess.GHOST)}
    onclose={() => (confirmingGhost = false)} />
{/if}

<style>
  /* The card slides up tilted and settles, then the stamp lands on it. */
  .member-card {
    animation: card-in 650ms cubic-bezier(0.2, 0.9, 0.3, 1.15) 120ms both;
  }
  .member-stamp {
    animation: stamp-in 380ms cubic-bezier(0.3, 1.6, 0.5, 1) 700ms both;
  }
  @keyframes card-in {
    from {
      opacity: 0;
      transform: translateY(46px) rotate(-5deg);
    }
  }
  @keyframes stamp-in {
    from {
      opacity: 0;
      transform: rotate(-30deg) scale(1.8);
    }
    to {
      transform: rotate(-14deg);
    }
  }
  .member-stamp {
    transform: rotate(-14deg);
  }
  @media (prefers-reduced-motion: reduce) {
    .member-card,
    .member-stamp {
      animation: none;
    }
  }
</style>

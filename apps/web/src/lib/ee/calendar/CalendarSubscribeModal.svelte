<script lang="ts">
  import { API_URL } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { getCalendarToken, regenerateCalendarToken } from "../api";
  import CopyLinkButton from "../feeds/CopyLinkButton.svelte";
  import FeedLink from "../feeds/FeedLink.svelte";
  import FeedLinksModal from "../feeds/FeedLinksModal.svelte";
  import FeedStep from "../feeds/FeedStep.svelte";

  let { onclose }: { onclose: () => void } = $props();

  // One token feeds the calendar, the premieres and the release feed alike:
  // all three are the same calendar, read by different apps.
  const linkUrl = (path: string, token: string): string =>
    `${API_URL}/library/${path}?token=${token}`;

  const v2 = isUiV2();

  type App = "google" | "apple" | "other" | "feed";
  let app = $state<App>("google");
  let calendar = $state("calendar.ics");

  /** The address a calendar app opens by itself, offering to subscribe. */
  const webcal = (token: string): string =>
    linkUrl(calendar, token).replace(/^https?:/, "webcal:");
  const googleUrl = (token: string): string =>
    `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal(token))}`;
</script>

{#snippet choice(value: string, title: string, description: string)}
  <label
    class="hover:bg-hover has-checked:bg-surface-2 flex cursor-pointer gap-3 rounded-xl px-3 py-2.5 transition-colors duration-150">
    <input
      type="radio"
      name="calendar"
      {value}
      class="accent-btn mt-1 h-4.5 w-4.5 shrink-0"
      bind:group={calendar} />
    <span>
      <span class="block font-semibold">{title}</span>
      <span class="text-soft block text-sm">{description}</span>
    </span>
  </label>
{/snippet}

{#snippet open(href: string, label: string)}
  <a
    {href}
    target="_blank"
    rel="noopener noreferrer"
    class="btn btn-primary mt-2.5 px-4">
    <Icon name="external" class="h-4 w-4" />
    {label}
  </a>
{/snippet}

<FeedLinksModal
  title={m.calendar_subscribe_button()}
  tokenKey={keys.calendarSubscribe.token()}
  getToken={getCalendarToken}
  regenerateToken={regenerateCalendarToken}
  confirm={m.calendar_link_regenerate_confirm()}
  privacy={v2 ? m.calendar_links_private() : m.calendar_subscription_private()}
  {onclose}>
  {#snippet children(token)}
    {#if v2}
      <SegmentedControl
        class="flex w-full [&>*]:flex-1 [&>*]:justify-center max-sm:[&>*]:px-2"
        label={m.calendar_app_label()}
        options={[
          { value: "google", label: "Google" },
          { value: "apple", label: "Apple" },
          { value: "other", label: m.calendar_app_other() },
          { value: "feed", label: m.calendar_app_feed() },
        ]}
        value={app}
        onChange={(next) => (app = next)} />
      {#key app}
        <ol class="mt-5 flex flex-col gap-5">
          {#if app === "feed"}
            <FeedStep n={1} title={m.calendar_step_copy_releases()}>
              <div class="mt-2.5 flex flex-wrap gap-2">
                <CopyLinkButton
                  url={linkUrl("releases.rss", token)}
                  label={m.feed_copy_rss()}
                  primary />
                <CopyLinkButton
                  url={linkUrl("releases.atom", token)}
                  label={m.feed_copy_atom()} />
              </div>
            </FeedStep>
            <FeedStep n={2} title={m.feed_step_paste_reader()}>
              <p class="text-soft text-sm">{m.calendar_feed_readers()}</p>
            </FeedStep>
          {:else}
            <FeedStep n={1} title={m.calendar_step_choose()}>
              <div
                role="radiogroup"
                aria-label={m.calendar_step_choose()}
                class="mt-2 -ml-3">
                {@render choice(
                  "calendar.ics",
                  m.calendar_subscription_title(),
                  m.calendar_upcoming_short(),
                )}
                {@render choice(
                  "premieres.ics",
                  m.calendar_premieres_feed_title(),
                  m.calendar_premieres_short(),
                )}
              </div>
            </FeedStep>
            {#if app === "google"}
              <FeedStep n={2} title={m.calendar_step_google()}>
                {@render open(googleUrl(token), m.calendar_open_google())}
              </FeedStep>
            {:else if app === "apple"}
              <FeedStep n={2} title={m.calendar_step_apple()}>
                {@render open(webcal(token), m.calendar_open_apple())}
              </FeedStep>
            {:else}
              <FeedStep n={2} title={m.feed_step_copy()}>
                <div class="mt-2.5 flex flex-wrap gap-2">
                  {#key calendar}
                    <CopyLinkButton url={linkUrl(calendar, token)} primary />
                  {/key}
                </div>
              </FeedStep>
              <FeedStep n={3} title={m.calendar_step_paste()}>
                <p class="text-soft text-sm">{m.calendar_step_paste_hint()}</p>
              </FeedStep>
            {/if}
          {/if}
        </ol>
      {/key}
      {#if app !== "feed"}
        <p class="text-dim mt-5 text-sm">{m.calendar_dates_follow()}</p>
      {/if}
    {:else}
      <div class="flex flex-col gap-6">
        <section class="flex flex-col gap-3">
          <div>
            <h3 class="font-semibold">{m.calendar_subscription_title()}</h3>
            <p class="text-dim mt-1 text-sm">
              {m.calendar_subscription_description()}
            </p>
          </div>
          <FeedLink url={linkUrl("calendar.ics", token)} />
        </section>
        <section class="flex flex-col gap-3">
          <div>
            <h3 class="flex items-center gap-2 font-semibold">
              {m.calendar_premieres_feed_title()}
            </h3>
            <p class="text-dim mt-1 text-sm">
              {m.calendar_premieres_feed_description()}
            </p>
          </div>
          <FeedLink url={linkUrl("premieres.ics", token)} />
        </section>
        <section class="flex flex-col gap-3">
          <div>
            <h3 class="font-semibold">{m.calendar_feed_title()}</h3>
            <p class="text-dim mt-1 text-sm">{m.calendar_feed_description()}</p>
          </div>
          <FeedLink
            url={linkUrl("releases.rss", token)}
            label={m.calendar_feed_rss_label()} />
          <FeedLink
            url={linkUrl("releases.atom", token)}
            label={m.calendar_feed_atom_label()} />
        </section>
      </div>
    {/if}
  {/snippet}
</FeedLinksModal>

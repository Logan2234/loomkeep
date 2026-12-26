<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { toneClasses } from "#lib/ui/tone.js";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { CopyFeedback } from "#lib/ui/clipboard.svelte.js";

  import { auth } from "#lib/auth/auth.svelte.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import Icon from "#lib/ui/Icon.svelte";
  import SegmentedControl from "#lib/ui/SegmentedControl.svelte";
  import { slide } from "svelte/transition";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { withSearchParams } from "#lib/shell/url-params.js";
  import { foldAdminSearch } from "#lib/admin/admin-search.js";
  import FieldError from "#lib/ui/FieldError.svelte";
  import { Locale } from "@loomkeep/shared/catalog";
  import {
    getAdminEmailPreview,
    getAdminEmailTemplates,
    sendAdminTestEmail,
  } from "#lib/api/client.js";
  import { keys } from "#lib/api/keys.js";
  import { resolveApiError } from "#lib/api/errors.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import Combobox from "#lib/ui/Combobox.svelte";
  import {
    adminTemplateLabel,
    adminTemplateFieldLabel,
    groupAdminEmailTemplates,
  } from "#lib/constants/admin-presentation.js";
  import { debounce, SEARCH_DEBOUNCE_MS } from "#lib/ui/debounce.js";
  import { languageName } from "#lib/shell/locales.js";
  import { m } from "#lib/paraglide/messages.js";
  import { getLocale } from "#lib/paraglide/runtime.js";
  import { createLatestEmailPreviewRequest } from "./email-preview";

  const templatesQuery = createApiQuery(() => ({
    key: keys.admin.emailTemplates(),
    fetch: getAdminEmailTemplates,
  }));
  const templates = $derived(templatesQuery.data?.templates ?? null);
  const templateGroups = $derived(groupAdminEmailTemplates(templates ?? []));
  const smtpConfigured = $derived(templatesQuery.data?.smtpConfigured ?? false);
  const emailLoading = $derived(templatesQuery.loading);
  const emailLoadError = $derived(templatesQuery.error);

  let selectedKey = $state<string | null>(null);
  let templateSearch = $state("");
  let previewWidth = $state<"phone" | "desktop">("desktop");
  const filteredGroups = $derived(
    templateGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          foldAdminSearch(
            `${adminTemplateLabel(item.key)} ${item.key}`,
          ).includes(foldAdminSearch(templateSearch).trim()),
        ),
      }))
      .filter((group) => group.items.length > 0),
  );
  $effect(() => {
    if (!templates?.length) return;
    const requested = page.url.searchParams.get("template");
    const key =
      templates.find((template) => template.key === requested)?.key ??
      templates[0].key;
    const requestedLocale = page.url.searchParams.get("locale");
    const locale =
      Locale.find((locale) => locale === requestedLocale) ?? getLocale();
    untrack(() => {
      if (locale !== emailLocale) {
        emailLocale = locale;
        if (selectedKey === key) void loadPreview();
      }
      if (selectedKey !== key) selectTemplate(key, false);
    });
  });
  const selectedTemplate = $derived(
    templates?.find((t) => t.key === selectedKey) ?? null,
  );

  /** Editable sample-data values for the selected template, keyed by field key. */
  let fieldValues = $state<Record<string, string>>({});

  let previewSubject = $state<string | null>(null);
  let previewHtml = $state<string | null>(null);
  let previewText = $state<string | null>(null);
  let previewLoading = $state(false);
  let previewError = $state<string | null>(null);
  let previewTab = $state<"html" | "text">("html");

  const v2 = isUiV2();
  /** What the V2's toolbar has open under it. */
  let panel = $state<"sample" | "send" | null>(null);

  function togglePanel(value: "sample" | "send") {
    panel = panel === value ? null : value;
  }

  function changeView(view: "desktop" | "phone" | "text") {
    previewTab = view === "text" ? "text" : "html";
    if (view !== "text") previewWidth = view;
  }

  const copyFeedback = new CopyFeedback();
  const copied = $derived(copyFeedback.value === true);
  $effect(() => () => copyFeedback.reset());

  let testTo = $state(isUiV2() ? (auth.user?.email ?? "") : "");
  let emailLocale = $state<Locale>(getLocale());

  function selectTemplate(key: string, updateUrl = true) {
    selectedKey = key;
    sendTestEmailMut.reset();
    const template = templates?.find((t) => t.key === key);
    fieldValues = Object.fromEntries(
      (template?.fields ?? []).map((f) => [f.key, f.default]),
    );
    void loadPreview();
    if (updateUrl)
      void goto(
        withSearchParams(page.url, { template: key, locale: emailLocale }),
        { replace: true, reset: false },
      );
  }

  const debouncedLoadPreview = debounce(
    () => void loadPreview(),
    SEARCH_DEBOUNCE_MS,
  );

  function onFieldInput(key: string, value: string) {
    fieldValues = { ...fieldValues, [key]: value };
    debouncedLoadPreview.call();
  }

  const requestPreview = createLatestEmailPreviewRequest(getAdminEmailPreview, {
    onStart: () => {
      previewLoading = true;
      previewError = null;
    },
    onSuccess: (preview) => {
      previewSubject = preview.subject;
      previewHtml = preview.html;
      previewText = preview.text;
    },
    onError: (error) => {
      previewError = resolveApiError(error);
    },
    onSettled: () => {
      previewLoading = false;
    },
  });

  async function loadPreview() {
    if (!selectedKey) return;
    await requestPreview(selectedKey, emailLocale, fieldValues);
  }

  async function copyPreview() {
    const content = previewTab === "html" ? previewHtml : previewText;
    if (!content) return;
    await copyFeedback.copy(content, true, 1500);
  }

  const sendTestEmailMut = createApiMutation(() => ({
    mutate: () =>
      sendAdminTestEmail(selectedKey!, {
        to: testTo,
        locale: emailLocale,
        values: fieldValues,
      }),
    coveredFields: ["to"],
    successToast: () => m.admin_communications_email_sent_to({ email: testTo }),
  }));

  function sendTestEmail() {
    if (!selectedKey || !testTo) return;
    sendTestEmailMut.mutate();
  }

  const sendResult = $derived(
    sendTestEmailMut.error
      ? { ok: false, message: sendTestEmailMut.error }
      : sendTestEmailMut.data
        ? {
            ok: true,
            message: m.admin_communications_sent_to({ email: testTo }),
          }
        : null,
  );
</script>

{#if emailLoadError}
  <QueryErrorBanner
    message={emailLoadError}
    queryKey={keys.admin.emailTemplates()} />
{:else if emailLoading}
  <div class="card h-96 animate-pulse"></div>
{:else if templates && templates.length === 0}
  <p class="card text-dim p-8 text-center">{m.admin_no_data()}</p>
{:else if templates}
  {#if !smtpConfigured}
    <Banner variant="warning" class="mb-6">
      {m.admin_communications_smtp_unavailable()}
    </Banner>
  {/if}

  <div class="grid gap-6 md:grid-cols-[220px_1fr]">
    <div>
      <!-- Mobile: a dropdown instead of an ugly horizontal scroll strip. -->
      <div class="md:hidden">
        <Combobox
          label={m.admin_communications_template()}
          searchable
          options={templateGroups.flatMap((group) =>
            group.items.map((t) => ({
              label: adminTemplateLabel(t.key),
              value: t.key,
              group: group.label,
            })),
          )}
          values={selectedKey ? [selectedKey] : []}
          onChange={(v) => v[0] && selectTemplate(v[0])} />
      </div>

      <input
        type="search"
        class="input mb-3 hidden md:block"
        enterkeyhint="search"
        aria-label={m.admin_communications_template()}
        placeholder={m.common_search()}
        bind:value={templateSearch} />
      <!-- Desktop: the full vertical list. -->
      <nav
        aria-label={m.admin_communications_template()}
        class="hidden space-y-5 md:block">
        {#each filteredGroups as group (group.label)}
          <section>
            <h3 class="text-dim mb-2 px-3 text-xs font-semibold">
              {group.label}
            </h3>
            <div class="flex flex-col gap-1">
              {#each group.items as t (t.key)}
                <button
                  onclick={() => selectTemplate(t.key)}
                  aria-current={selectedKey === t.key ? "true" : undefined}
                  class="rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors {selectedKey ===
                  t.key
                    ? 'bg-accent/15 text-accent v2:bg-surface-2 v2:text-fg'
                    : 'text-dim hover:bg-surface-2 hover:text-fg v2:text-soft'}">
                  {adminTemplateLabel(t.key)}
                </button>
              {/each}
            </div>
          </section>
        {:else}<p class="text-dim p-3 text-sm">{m.admin_no_matches()}</p>{/each}
      </nav>
    </div>

    <div class="min-w-0 space-y-4">
      {#if v2}
        <div class="flex flex-wrap items-center gap-2.5">
          {@render languagePicker()}
          <SegmentedControl
            label={m.admin_communications_email_preview()}
            options={[
              { value: "desktop", label: m.admin_preview_desktop() },
              { value: "phone", label: m.admin_preview_phone() },
              { value: "text", label: m.admin_communications_text_short() },
            ]}
            value={previewTab === "text" ? "text" : previewWidth}
            onChange={changeView} />
          <div class="flex flex-wrap gap-2.5 md:ml-auto">
            {#if selectedTemplate?.fields.length}
              <button
                type="button"
                class="btn btn-ghost"
                aria-expanded={panel === "sample"}
                onclick={() => togglePanel("sample")}>
                <Icon name="edit" class="h-4 w-4 max-md:hidden" />
                <span class="md:max-[1360px]:sr-only">
                  {m.admin_communications_edit_sample()}
                </span>
              </button>
            {/if}
            <button
              type="button"
              class="btn btn-primary"
              disabled={!smtpConfigured}
              aria-expanded={panel === "send"}
              onclick={() => togglePanel("send")}>
              {m.admin_communications_send_sample()}
            </button>
          </div>
        </div>
        {#if panel}
          <div
            transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}>
            <div class="bg-surface rounded-2xl p-4.5">
              {#if panel === "sample"}
                {@render sampleFields()}
              {:else}
                {@render testSend()}
              {/if}
            </div>
          </div>
        {/if}
        {@render sendOutcome()}
        <div class="flex items-center justify-between gap-3">
          <p class="text-soft min-w-0 wrap-anywhere">
            {#if previewSubject}
              {m.admin_communications_subject({ subject: previewSubject })}
            {/if}
          </p>
          {@render copyButton()}
        </div>
      {:else}
        <div class="card space-y-4 p-4">
          {@render languagePicker()}
          {#if selectedTemplate && selectedTemplate.fields.length > 0}
            <div class="border-border border-t pt-4">
              {@render sampleFields()}
            </div>
          {/if}
        </div>

        <div class="card p-4">{@render testSend()}</div>

        {@render sendOutcome()}

        {#if previewSubject}<p class="text-sm font-semibold break-words">
            {m.admin_communications_subject({ subject: previewSubject })}
          </p>{/if}
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex gap-1">
            <button
              onclick={() => (previewTab = "html")}
              class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors {previewTab ===
              'html'
                ? 'bg-accent/15 text-accent'
                : 'text-dim hover:bg-surface-2 hover:text-fg'}">
              HTML
            </button>
            <button
              onclick={() => (previewTab = "text")}
              class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors {previewTab ===
              'text'
                ? 'bg-accent/15 text-accent'
                : 'text-dim hover:bg-surface-2 hover:text-fg'}">
              {m.admin_communications_plain_text()}
            </button>
          </div>
          {@render copyButton()}
        </div>

        {#if previewTab === "html"}<div
            class="flex gap-2"
            role="group"
            aria-label={m.admin_communications_email_preview()}>
            <button
              class="btn btn-ghost btn-sm"
              aria-pressed={previewWidth === "phone"}
              onclick={() => (previewWidth = "phone")}>
              {m.admin_preview_phone()}
            </button><button
              class="btn btn-ghost btn-sm"
              aria-pressed={previewWidth === "desktop"}
              onclick={() => (previewWidth = "desktop")}>
              {m.admin_preview_desktop()}
            </button>
          </div>{/if}
      {/if}
      {#if previewError}
        <QueryErrorBanner
          class=""
          message={previewError}
          onRetry={() => loadPreview()} />
      {/if}

      <div
        class="border-border bg-surface-2 relative overflow-hidden rounded-xl border">
        {#if previewTab === "html" && previewHtml}
          <iframe
            title={m.admin_communications_email_preview()}
            sandbox=""
            srcdoc={previewHtml}
            style:width={previewWidth === "phone" ? "375px" : "100%"}
            style:max-width="100%"
            class="v2:h-[72dvh] v2:min-h-130 mx-auto block h-130 border-0 bg-white"
          ></iframe>
        {:else if previewTab === "text" && previewText}
          <pre
            class="bg-surface text-fg v2:h-[72dvh] v2:min-h-130 v2:text-sm h-130 overflow-auto p-4 text-xs whitespace-pre-wrap">{previewText}</pre>
        {:else if previewLoading}
          <div class="h-96 animate-pulse"></div>
        {:else}
          <div class="text-dim grid h-96 place-items-center text-sm">
            {m.admin_communications_preview_unavailable()}
          </div>
        {/if}
        {#if previewLoading && (previewHtml || previewText)}
          <div
            class="border-border bg-surface/95 text-dim absolute top-3 right-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs shadow-sm"
            aria-live="polite">
            <span
              class="border-accent h-3.5 w-3.5 animate-spin rounded-full border-2 border-t-transparent"
              aria-hidden="true"></span>
            {m.common_loading()}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

{#snippet languagePicker()}
  <Combobox
    label={m.common_language()}
    options={Locale.map((locale) => ({
      label: languageName(locale),
      value: locale,
    }))}
    values={[emailLocale]}
    onChange={(values) => {
      const locale = Locale.find((locale) => locale === values[0]);
      if (!locale) return;
      emailLocale = locale;
      sendTestEmailMut.reset();
      void loadPreview();
      void goto(withSearchParams(page.url, { template: selectedKey, locale }), {
        replace: true,
        reset: false,
      });
    }} />
{/snippet}

{#snippet sampleFields()}
  <div class="grid gap-3 sm:grid-cols-2">
    {#each selectedTemplate?.fields ?? [] as f (f.key)}
      <div class={f.multiline ? "sm:col-span-2" : ""}>
        <label
          for="field-{f.key}"
          class="text-dim mb-1 block text-xs font-semibold">
          {adminTemplateFieldLabel(f.key)}
        </label>
        {#if f.multiline}
          <textarea
            id="field-{f.key}"
            name={f.key}
            value={fieldValues[f.key] ?? f.default}
            oninput={(e) => onFieldInput(f.key, e.currentTarget.value)}
            rows="4"
            class="border-border bg-surface w-full rounded-lg border px-3 py-2 text-sm"
          ></textarea>
        {:else}
          <input
            id="field-{f.key}"
            type="text"
            name={f.key}
            value={fieldValues[f.key] ?? f.default}
            oninput={(e) => onFieldInput(f.key, e.currentTarget.value)}
            class="border-border bg-surface w-full rounded-lg border px-3 py-2 text-sm" />
        {/if}
      </div>
    {/each}
  </div>
{/snippet}

{#snippet testSend()}
  <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
    <div class="min-w-0 flex-1 space-y-3">
      <input
        type="email"
        name="testTo"
        autocomplete="email"
        enterkeyhint="send"
        bind:value={testTo}
        placeholder={m.admin_communications_recipient_placeholder()}
        aria-label={m.admin_communications_recipient_placeholder()}
        disabled={!smtpConfigured}
        aria-invalid={sendTestEmailMut.fieldErrors.to ? "true" : undefined}
        aria-describedby={sendTestEmailMut.fieldErrors.to
          ? "test-recipient-error"
          : undefined}
        oninput={() => sendTestEmailMut.reset()}
        class="border-border bg-surface w-full min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm disabled:opacity-50" />
      <FieldError
        id="test-recipient-error"
        message={sendTestEmailMut.fieldErrors.to} />
    </div>
    <button
      onclick={sendTestEmail}
      disabled={!smtpConfigured || !testTo || sendTestEmailMut.loading}
      class="btn btn-primary shrink-0">
      <BusyLabel
        busy={sendTestEmailMut.loading}
        done={!sendTestEmailMut.error}
        busyLabel={m.common_sending()}>
        {v2 ? m.common_send() : m.admin_communications_send_test()}
      </BusyLabel>
    </button>
  </div>
{/snippet}

{#snippet sendOutcome()}
  {#if sendResult}
    <p
      class="rounded-lg border px-4 py-3 text-sm {toneClasses(
        sendResult.ok ? 'success' : 'danger',
      )}">
      {sendResult.message}
    </p>
  {/if}
{/snippet}

{#snippet copyButton()}
  <button
    onclick={copyPreview}
    disabled={previewLoading ||
      !(previewTab === "html" ? previewHtml : previewText)}
    class="text-dim hover:bg-surface-2 hover:text-fg rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50">
    {copied
      ? `${m.common_copied()} !`
      : previewTab === "html"
        ? m.admin_communications_copy_html()
        : m.admin_copy_text()}
  </button>
{/snippet}

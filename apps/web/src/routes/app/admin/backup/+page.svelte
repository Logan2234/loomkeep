<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import QueryErrorBanner from "#lib/ui/QueryErrorBanner.svelte";
  import { BACKUP_JOB_KEY } from "#lib/constants/admin-presentation.js";
  import type {
    AdminBackupFileDto,
    AdminOrphanBackupFileDto,
  } from "#lib/api/generated/contracts.js";
  import {
    deleteAdminBackupFile,
    deleteAdminOrphanBackupFile,
    getAdminBackupFile,
    getAdminBackupFiles,
    restoreAdminBackup,
    runAdminJob,
  } from "#lib/api/client.js";
  import { invalidate } from "#lib/api/invalidations.js";
  import { keys } from "#lib/api/keys.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { createApiQuery } from "#lib/api/query.svelte.js";
  import Banner from "#lib/ui/Banner.svelte";
  import ConfirmationModal from "#lib/ui/ConfirmationModal.svelte";
  import Icon from "#lib/ui/Icon.svelte";
  import Modal from "#lib/ui/Modal.svelte";
  import PageHeader from "#lib/ui/PageHeader.svelte";
  import { downloadBlob } from "#lib/ui/download.js";
  import {
    DATETIME_NUMERIC_OPTIONS,
    formatBytes,
    formatDateTime,
  } from "#lib/ui/format.js";
  import { m } from "#lib/paraglide/messages.js";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { prefersReducedMotion } from "#lib/ui/motion.js";
  import { toast } from "#lib/ui/toast-store.svelte.js";
  import { deferUndoable } from "#lib/ui/deferred-action.js";
  import { SvelteSet } from "svelte/reactivity";
  import { flip } from "svelte/animate";
  import { fade, slide } from "svelte/transition";

  // Mirrors JOB_KEYS.BACKUP in apps/api/src/jobs/job-keys.ts — the daily
  // 3h cron this button also triggers on demand (same code path either way,
  // see BackupService.runScheduled).
  const confirmPhrase = m.admin_backup_confirm_phrase();
  const reduced = prefersReducedMotion();

  const filesQuery = createApiQuery(() => ({
    key: keys.admin.backups(),
    fetch: getAdminBackupFiles,
  }));
  // Deleted files are hidden, not yet deleted, while their undo toast shows.
  const removedFiles = new SvelteSet<string>();
  const files = $derived(
    filesQuery.data?.files.filter((file) => !removedFiles.has(file.id)),
  );
  const orphans = $derived(
    filesQuery.data?.orphans.filter((file) => !removedFiles.has(file.filename)),
  );
  const loading = $derived(filesQuery.loading);
  const loadError = $derived(filesQuery.error);

  let pendingDelete = $state<AdminBackupFileDto | null>(null);
  let pendingOrphanDelete = $state<AdminOrphanBackupFileDto | null>(null);

  let fileInput = $state<HTMLInputElement | null>(null);
  let pendingFile = $state<File | null>(null);
  let showRestoreModal = $state(false);
  let confirmText = $state("");
  let restoreDone = $state(false);

  const runNowMut = createApiMutation(() => ({
    mutate: () => runAdminJob(BACKUP_JOB_KEY),
    invalidates: invalidate.adminBackups(),
    successToast: m.admin_backup_created(),
    errorToast: true,
  }));

  function runNow() {
    runNowMut.mutate();
  }

  const downloadMut = createApiMutation(() => ({
    mutate: (file: AdminBackupFileDto) => getAdminBackupFile(file.id),
    errorToast: true,
    onSuccess: (dump, file) => {
      downloadBlob(dump, "text/plain", file.filename);
    },
  }));

  function downloadFile(file: AdminBackupFileDto) {
    downloadMut.mutate(file);
  }

  const deleteMut = createApiMutation(() => ({
    mutate: (file: AdminBackupFileDto) => deleteAdminBackupFile(file.id),
    onError: (_err: unknown, file: AdminBackupFileDto) =>
      removedFiles.delete(file.id),
    invalidates: invalidate.adminBackups(),
    errorToast: true,
  }));

  // After the confirmation, an undo: a deleted dump is gone for good.
  function confirmDeleteFile() {
    const file = pendingDelete;
    if (!file) return;
    pendingDelete = null;
    deferUndoable({
      message: m.admin_backup_deleted(),
      hide: () => removedFiles.add(file.id),
      restore: () => removedFiles.delete(file.id),
      commit: () => deleteMut.mutate(file),
    });
  }

  const deleteOrphanMut = createApiMutation(() => ({
    mutate: (file: AdminOrphanBackupFileDto) =>
      deleteAdminOrphanBackupFile(file.filename),
    onError: (_err: unknown, file: AdminOrphanBackupFileDto) =>
      removedFiles.delete(file.filename),
    invalidates: invalidate.adminBackups(),
    errorToast: true,
  }));

  function confirmDeleteOrphan() {
    const file = pendingOrphanDelete;
    if (!file) return;
    pendingOrphanDelete = null;
    deferUndoable({
      message: m.admin_backup_orphan_deleted(),
      hide: () => removedFiles.add(file.filename),
      restore: () => removedFiles.delete(file.filename),
      commit: () => deleteOrphanMut.mutate(file),
    });
  }

  function pickFile() {
    fileInput?.click();
  }

  function onFileSelected(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) return;
    pendingFile = file;
    confirmText = "";
    restoreMut.reset();
    restoreDone = false;
    showRestoreModal = true;
  }

  function closeRestoreModal() {
    if (restoreMut.loading) return;
    showRestoreModal = false;
    pendingFile = null;
    if (fileInput) fileInput.value = "";
  }

  const restoreMut = createApiMutation(() => ({
    mutate: (file: File) => restoreAdminBackup(file),
    onSuccess: () => {
      restoreDone = true;
      toast.success(m.admin_backup_restored());
    },
  }));

  function confirmRestore() {
    if (!pendingFile || confirmText !== confirmPhrase) return;
    restoreMut.mutate(pendingFile);
  }
</script>

<div>
  <PageHeader
    icon="archive"
    title={m.admin_backup_title()}
    subtitle={m.admin_backup_subtitle()}
    back="/app/admin">
    {#snippet actions()}
      <button
        class="btn btn-primary shrink-0"
        disabled={runNowMut.loading}
        onclick={runNow}>
        <Icon name="archive" class="mr-1.5 inline h-4 w-4" />
        <BusyLabel
          busy={runNowMut.loading}
          done={!runNowMut.error}
          busyLabel={m.admin_backup_generating()}>
          {m.admin_backup_create()}
        </BusyLabel>
      </button>
    {/snippet}
  </PageHeader>

  <section
    class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:mb-12 mb-5 p-5 md:p-6">
    <h2 class="font-display v2:text-xl mb-3 text-lg font-bold">
      {m.admin_backups()}
    </h2>

    {#if loadError}
      <QueryErrorBanner message={loadError} queryKey={keys.admin.backups()} />
    {:else if loading}
      <div transition:fade={{ duration: reduced ? 0 : 120 }} class="space-y-2">
        {#each { length: 3 } as _, i (i)}
          <div class="skeleton h-12 rounded-lg"></div>
        {/each}
      </div>
    {:else if files && files.length > 0}
      <ul
        class={isUiV2()
          ? "setting-list"
          : "border-border divide-border divide-y overflow-hidden rounded-lg border"}>
        {#each files as f (f.id)}
          <li
            animate:flip={{ duration: reduced ? 0 : 160 }}
            in:fade|global={{ duration: reduced ? 0 : 140 }}
            out:fade={{ duration: reduced ? 0 : 100 }}
            class="flex items-center gap-3 px-3 py-2.5">
            <div class="min-w-0 flex-1">
              <p class="text-fg v2:text-base truncate text-sm font-semibold">
                {f.filename}
              </p>
              <p class="timecode v2:text-sm text-xs">
                {formatDateTime(f.createdAt, DATETIME_NUMERIC_OPTIONS)} ·
                {formatBytes(f.sizeBytes)}
              </p>
              {#if f.preRestore}
                <p class="text-dim text-xs">{m.admin_backup_pre_restore()}</p>
              {/if}
              {#if f.status === "MISSING"}
                <p class="text-danger text-xs">{m.admin_backup_missing()}</p>
              {/if}
            </div>
            <button
              type="button"
              aria-label={m.admin_backup_download()}
              disabled={f.status === "MISSING" ||
                (downloadMut.loading && downloadMut.variables?.id === f.id)}
              onclick={() => downloadFile(f)}
              class="text-dim hover:bg-surface-2 hover:text-fg shrink-0 rounded-lg p-1.5 transition-colors disabled:opacity-50">
              <Icon name="download" class="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={m.admin_backup_delete()}
              disabled={deleteMut.loading && deleteMut.variables?.id === f.id}
              onclick={() => (pendingDelete = f)}
              class="text-dim hover:bg-danger/10 hover:text-danger shrink-0 rounded-lg p-1.5 transition-colors disabled:opacity-50">
              <Icon name="trash" class="h-4 w-4" />
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p
        transition:fade={{ duration: reduced ? 0 : 120 }}
        class="text-dim py-6 text-center text-sm">
        {m.admin_backup_empty()}
      </p>
    {/if}
  </section>

  {#if orphans && orphans.length > 0}
    <section
      transition:slide={{ duration: reduced ? 0 : 180 }}
      class="card v2:overflow-visible v2:rounded-none v2:border-0 v2:bg-transparent v2:p-0 v2:mb-12 mb-5 p-5 md:p-6">
      <h2 class="font-display v2:text-xl mb-1 text-lg font-bold">
        {m.admin_backup_orphans()}
      </h2>
      <p class="text-dim mb-3 text-sm">{m.admin_backup_orphans_hint()}</p>
      <ul
        class={isUiV2()
          ? "setting-list"
          : "border-border divide-border divide-y rounded-lg border"}>
        {#each orphans as file (file.filename)}
          <li
            animate:flip={{ duration: reduced ? 0 : 160 }}
            in:fade|global={{ duration: reduced ? 0 : 140 }}
            out:fade={{ duration: reduced ? 0 : 100 }}
            class="flex items-center gap-3 px-3 py-2.5">
            <div class="min-w-0 flex-1">
              <p class="text-fg v2:text-base truncate text-sm font-semibold">
                {file.filename}
              </p>
              <p class="timecode v2:text-sm text-xs">
                {formatDateTime(file.createdAt, DATETIME_NUMERIC_OPTIONS)} ·
                {formatBytes(file.sizeBytes)}
              </p>
            </div>
            <button
              type="button"
              class="text-dim hover:bg-danger/10 hover:text-danger shrink-0 rounded-lg p-1.5 transition-colors"
              aria-label={m.admin_backup_delete_orphan()}
              onclick={() => (pendingOrphanDelete = file)}>
              <Icon name="trash" class="h-4 w-4" />
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section
    class="card border-danger/40 v2:border-transparent v2:rounded-[18px] p-5 md:p-6">
    <h2
      class="font-display text-danger v2:text-fg v2:text-xl mb-1 text-lg font-bold">
      {m.admin_restore()}
    </h2>
    <p class="text-dim mb-4 text-sm">
      {m.admin_backup_restore_intro()}
      <strong>{m.admin_backup_restore_entire()}</strong>
      {m.admin_backup_restore_encrypted()}<code
        class="bg-surface-2 rounded px-1 py-0.5 text-xs">
        .sql.age
      </code>{m.admin_backup_restore_decrypt()}<code
        class="bg-surface-2 rounded px-1 py-0.5 text-xs">
        age -d -o dump.sql fichier.sql.age
      </code>{m.admin_backup_restore_select()}
      <code class="bg-surface-2 rounded px-1 py-0.5 text-xs">.sql</code>
      {m.admin_backup_restore_warning()}
    </p>
    <input
      bind:this={fileInput}
      type="file"
      name="backup"
      aria-label={m.admin_backup_choose_file()}
      accept=".sql"
      class="hidden"
      onchange={onFileSelected} />
    <button class="btn btn-danger" onclick={pickFile}>
      {m.admin_backup_choose_file()}
    </button>
  </section>
</div>

{#if pendingDelete}
  <ConfirmationModal
    title={m.admin_backup_delete_title()}
    message={pendingDelete.status === "MISSING"
      ? m.admin_backup_delete_missing_message({
          filename: pendingDelete.filename,
        })
      : m.admin_backup_delete_message({
          filename: pendingDelete.filename,
        })}
    confirmLabel={m.common_delete()}
    danger
    onConfirm={confirmDeleteFile}
    onCancel={() => (pendingDelete = null)} />
{/if}

{#if pendingOrphanDelete}
  <ConfirmationModal
    title={m.admin_backup_delete_orphan_title()}
    message={m.admin_backup_delete_orphan_message({
      filename: pendingOrphanDelete.filename,
    })}
    confirmLabel={m.common_delete()}
    danger
    onConfirm={confirmDeleteOrphan}
    onCancel={() => (pendingOrphanDelete = null)} />
{/if}

{#if showRestoreModal && pendingFile}
  <Modal
    title={m.admin_backup_restore_title()}
    onclose={closeRestoreModal}
    dismissable={!restoreMut.loading}>
    {#if restoreDone}
      <Banner variant="info">
        {m.admin_backup_restored_hint()}
      </Banner>
    {:else}
      <p class="text-dim text-sm">
        {m.admin_backup_selected_file()}
        <strong class="text-fg">{pendingFile.name}</strong>
        ({formatBytes(pendingFile.size)})
      </p>
      <p id="restore-confirmation" class="text-dim mt-3 text-sm">
        {m.admin_backup_overwrite_intro()}
        <strong>{m.admin_backup_overwrite_all()}</strong>
        {m.admin_backup_overwrite_warning()}
        <code class="bg-surface-2 rounded px-1.5 py-0.5 text-xs font-bold">
          {confirmPhrase}
        </code>
        {m.admin_confirmation_below()}
      </p>
      <input
        type="text"
        name="confirmation"
        aria-labelledby="restore-confirmation"
        bind:value={confirmText}
        disabled={restoreMut.loading}
        placeholder={confirmPhrase}
        class="input mt-3 text-sm" />
      {#if restoreMut.error}
        <Banner variant="error" class="mt-3">{restoreMut.error}</Banner>
      {/if}
    {/if}
    {#snippet actions()}
      {#if restoreDone}
        <div class="flex justify-end">
          <button class="btn btn-primary" onclick={() => location.reload()}>
            {m.common_reload()}
          </button>
        </div>
      {:else}
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="btn btn-ghost"
            disabled={restoreMut.loading}
            onclick={closeRestoreModal}>
            {m.common_cancel()}
          </button>
          <button
            type="button"
            class="btn btn-danger"
            disabled={restoreMut.loading || confirmText !== confirmPhrase}
            onclick={confirmRestore}>
            <BusyLabel
              busy={restoreMut.loading}
              busyLabel={m.admin_backup_restoring()}>
              {m.admin_backup_restore_confirm()}
            </BusyLabel>
          </button>
        </div>
      {/if}
    {/snippet}
  </Modal>
{/if}

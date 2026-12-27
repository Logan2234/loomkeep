<script lang="ts">
  import BusyLabel from "#lib/ui/BusyLabel.svelte";
  import { acceptTerms } from "#lib/api/client.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { m } from "#lib/paraglide/messages.js";
  import Banner from "../ui/Banner.svelte";
  import { formatDate } from "#lib/ui/format.js";
  import { LEGAL_VERSION } from "@loomkeep/shared/catalog";
  import Icon from "../ui/Icon.svelte";
  import Modal from "../ui/Modal.svelte";

  const acceptMut = createApiMutation(() => ({
    mutate: acceptTerms,
  }));
</script>

<Modal
  dismissable={false}
  title={m.terms_reacceptance_v2_title()}
  description={m.terms_reacceptance_version({
    date: formatDate(LEGAL_VERSION, { dateStyle: "long" }),
  })}
  onclose={() => {}}
  blur>
  <div class="flex flex-col gap-4">
    <p class="text-soft">{m.terms_reacceptance_v2_body()}</p>
    <a
      href="/legal/terms-of-service"
      target="_blank"
      rel="noopener noreferrer"
      class="bg-surface-2 flex min-h-13 items-center justify-between gap-3 rounded-[14px] px-4 font-semibold transition-colors hover:bg-(--surface-2-hover)">
      {m.common_terms()}
      <Icon name="external" class="text-dim h-4.5 w-4.5" />
    </a>
    {#if acceptMut.error}
      <Banner variant="error">{acceptMut.error}</Banner>
    {/if}
  </div>
  {#snippet actions()}
    <button
      type="button"
      class="btn btn-primary w-full"
      disabled={acceptMut.loading}
      onclick={() => acceptMut.mutate()}>
      <BusyLabel busy={acceptMut.loading} busyLabel={m.common_save_loading()}>
        {m.terms_reacceptance_accept()}
      </BusyLabel>
    </button>
  {/snippet}
</Modal>

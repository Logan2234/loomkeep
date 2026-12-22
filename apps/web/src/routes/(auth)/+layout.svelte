<script lang="ts">
  import { type LayoutProps } from "./$types";

  import { goto } from "$app/navigation";
  import { auth } from "#lib/auth/auth.svelte.js";
  import { bootstrap } from "#lib/shell/bootstrap.svelte.js";
  import AuthShell from "#lib/auth/AuthShell.svelte";
  import BootSplash from "#lib/shell/BootSplash.svelte";
  import { isUiV2 } from "#lib/shell/ui-version.js";
  import { m } from "#lib/paraglide/messages.js";
  import { page } from "$app/state";
  import { untrack } from "svelte";

  let { children }: LayoutProps = $props();

  // Bounce visitors who are *already* signed in when they land on an auth
  // form — the mirror of the /app guard. The post-registration "check your
  // email" screen deliberately sits outside this group (see (verification)/):
  // the user *is* logged in there.
  //
  // Read `isLoggedIn` untracked, once bootstrap resolves, rather than reacting
  // to it: signing in from one of these very forms flips it, and a reactive
  // redirect would then race the page's own post-submit navigation — register
  // goes to the email-verification screen, not to /app. `allowed` latches for
  // the same reason, so the form stays mounted until its navigation lands
  // instead of blanking out mid-flight.
  let allowed = $state(false);

  $effect(() => {
    if (!bootstrap.ready) return;
    if (untrack(() => auth.isLoggedIn)) void goto("/app", { replace: true });
    else allowed = true;
  });
</script>

{#if allowed}
  <AuthShell
    page={page.url.pathname}
    tagline={page.url.pathname.startsWith("/register")
      ? m.auth_register_tagline()
      : isUiV2()
        ? m.auth_login_v2_tagline()
        : m.auth_login_tagline()}>
    {@render children()}
  </AuthShell>
{:else}
  <BootSplash />
{/if}

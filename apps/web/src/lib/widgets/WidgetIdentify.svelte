<script lang="ts">
  // Loads and shows the Quackback feedback widget, on an instance that set
  // PUBLIC_QUACKBACK_URL and for an account that didn't hide it — mounted only on
  // authenticated, non-public routes (see app/+layout.svelte), so its own
  // mount/unmount lifecycle is what keeps the widget off the landing page and
  // login/register/legal pages: loaded on mount, hidden on unmount
  // (navigating to a public route, or logging out). The SDK is loaded here
  // rather than unconditionally in app.html so an anonymous visitor to the
  // landing page never pulls in a third-party iframe.
  //
  // "identify" tells Quackback who is writing, through a token the API signs.
  // Only tried on loomkeep.app's own administrator for now: Quackback mails a
  // "new sign-in from a new device" alert that each identify seemed to trigger,
  // so the count has to be checked before doing it for everyone.
  import { browser } from "$app/env";
  import { untrack } from "svelte";
  import { getWidgetToken } from "#lib/api/auth.js";
  import { createApiMutation } from "#lib/api/mutation.svelte.js";
  import { auth } from "#lib/auth/auth.svelte.js";
  import {
    cornerLaunchersHidden,
    feedbackBoardUrl,
    feedbackLauncherWanted,
  } from "#lib/shell/corner-launchers.svelte.js";
  import { isHostedInstance } from "#lib/shell/hosted.js";

  const wanted = $derived(feedbackLauncherWanted());
  const identified = $derived(auth.isAdmin && isHostedInstance());

  // Silent on failure: the widget then stays anonymous, as for everyone else.
  const identifyMut = createApiMutation(() => ({
    mutate: getWidgetToken,
    onSuccess: ({ ssoToken }) => window.Quackback?.("identify", { ssoToken }),
  }));

  // Defines window.Quackback (a queue-based stub the real SDK replaces once
  // it loads) and injects the script tag, exactly once per page load.
  function loadSdk(): void {
    if (window.Quackback) return;
    window.Quackback = (...args: unknown[]) => {
      (window.Quackback!.q ??= []).push(args);
    };
    const script = document.createElement("script");
    script.async = true;
    script.src = `${feedbackBoardUrl}/api/widget/sdk.js`;
    document.head.appendChild(script);
  }

  $effect(() => {
    if (!browser || !wanted) return;

    loadSdk();
    window.Quackback!("init");
    if (identified) untrack(() => identifyMut.mutate());

    return () => {
      window.Quackback?.("hideLauncher");
    };
  });

  // The launcher button (bottom-right, fixed) has no clean position on the
  // compact shell that doesn't collide with the tab bar, so it follows the
  // shell rather than a width query of its own: a phone in landscape is over
  // 800px wide, so `(min-width: 768px)` put the launcher straight on top of
  // the tab bar. The feedback board stays reachable from Settings > Help.
  // Toasts stack in the same corner, so the launcher steps aside while any
  // is showing.
  $effect(() => {
    if (!browser || !wanted) return;
    window.Quackback?.(
      cornerLaunchersHidden() ? "hideLauncher" : "showLauncher",
    );
  });
</script>

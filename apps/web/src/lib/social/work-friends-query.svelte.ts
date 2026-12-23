import type { WorkFriendsDto } from "#lib/api/generated/contracts.js";
import { keys } from "#lib/api/keys.js";
import { createApiQuery } from "#lib/api/query.svelte.js";
import { getWorkFriends } from "#lib/api/social.js";
import type { ListItemTargetType } from "@loomkeep/shared/contracts";
import { useQueryClient } from "@tanstack/svelte-query";

/**
 * Where the viewer's friends stand with a work. Read again once the page's own
 * entry moved (`revision`): the viewer's place among them follows.
 */
export function createWorkFriends(
  target: () => {
    type: ListItemTargetType;
    id: string;
    revision: string;
  } | null,
) {
  const query = createApiQuery(() => {
    const to = target();
    return {
      key: keys.social.workFriends(to?.type ?? "MEDIA", to?.id ?? ""),
      fetch: () => getWorkFriends(to!.type, to!.id),
      enabled: !!to,
    };
  });

  const queryClient = useQueryClient();
  let seen: string | null = null;
  $effect(() => {
    const to = target();
    if (!to) return;
    const current = `${to.id}:${to.revision}`;

    if (seen?.startsWith(`${to.id}:`) && seen !== current) {
      void queryClient.invalidateQueries({
        queryKey: keys.social.workFriends(to.type, to.id),
      });
    }

    seen = current;
  });

  return {
    get data(): WorkFriendsDto | undefined {
      return target() ? (query.data ?? undefined) : undefined;
    },
  };
}

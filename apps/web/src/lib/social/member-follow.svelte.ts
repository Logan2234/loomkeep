import { followUser, unfollowUser } from "#lib/api/client.js";
import type { MemberDto } from "#lib/api/generated/contracts.js";
import { invalidate } from "#lib/api/invalidations.js";
import { keys } from "#lib/api/keys.js";
import { createApiMutation } from "#lib/api/mutation.svelte.js";
import { useQueryClient } from "@tanstack/svelte-query";
import { patchMembers } from "./members.js";

/**
 * Follows, asks or takes it back. The member stays where it is, in the
 * search and the suggestions alike, so a mis-tap is one tap from undone.
 */
export function createMemberFollow(member: () => MemberDto) {
  const queryClient = useQueryClient();
  return createApiMutation(() => ({
    mutate: () =>
      member().following || member().requested
        ? unfollowUser(member().username)
        : followUser(member().username),
    onSuccess: (relationship) =>
      queryClient.setQueriesData(
        { queryKey: keys.social.members() },
        (old: unknown) =>
          patchMembers(old, {
            ...member(),
            following: relationship.following,
            requested: relationship.requested,
            isFriend: relationship.isFriend,
          }),
      ),
    invalidates: invalidate.profile(member().username),
    errorToast: true,
  }));
}

import type {
  AddListMemberBody,
  CreateListBody,
  UpdateListBody,
} from "#lib/api/generated/contracts.js";
import { settleDeferred } from "#lib/ui/deferred-action.js";
import type { ListItemTargetType } from "@loomkeep/shared/contracts";
import type {
  ProfilePreviewAudience,
  ReportCategory,
  ReportMotif,
} from "@loomkeep/shared/enums";
import { typedRequest } from "./generated/typed-request";

/** Lists the user can add items to — owned, or edit access via a collaborator grant. */
export const getEditableLists = () => typedRequest("/lists/editable");

export const getMyList = (id: string) =>
  typedRequest("/lists/me/{id}", { params: { id } });

export const getListMembership = (
  targetType: ListItemTargetType,
  targetId: string,
) =>
  typedRequest("/lists/me/membership", {
    query: { targetType, targetId },
  });

export const createList = (body: CreateListBody) =>
  typedRequest("/lists", { method: "POST", body });

export const updateList = (id: string, body: UpdateListBody) =>
  typedRequest("/lists/{id}", { method: "PUT", params: { id }, body });

export const deleteList = (id: string): Promise<void> =>
  typedRequest("/lists/{id}", { method: "DELETE", params: { id } });

export const addListItem = (
  listId: string,
  targetType: ListItemTargetType,
  targetId: string,
) =>
  settleDeferred("lists").then(() =>
    typedRequest("/lists/{id}/items", {
      method: "POST",
      params: { id: listId },
      body: { targetType, targetId },
    }),
  );

/** A work found by search, by its page's path: added without tracking it. */
export const addWorkToList = (listId: string, work: string) =>
  settleDeferred("lists").then(() =>
    typedRequest("/lists/{id}/works", {
      method: "POST",
      params: { id: listId },
      body: { work },
    }),
  );

export const removeListItem = (listId: string, itemId: string): Promise<void> =>
  typedRequest("/lists/{id}/items/{itemId}", {
    method: "DELETE",
    params: { id: listId, itemId },
  });

/** Sets or clears (null or blank) why an item is on its list. */
export const setListItemNote = (
  listId: string,
  itemId: string,
  note: string | null,
) =>
  typedRequest("/lists/{id}/items/{itemId}", {
    method: "PATCH",
    params: { id: listId, itemId },
    body: { note },
  });

export const reorderListItems = (
  listId: string,
  orderedItemIds: string[],
  expectedUpdatedAt: string,
): Promise<void> =>
  typedRequest("/lists/{id}/items/order", {
    method: "PUT",
    params: { id: listId },
    body: { orderedItemIds, expectedUpdatedAt },
  });

export const getListMembers = (listId: string) =>
  typedRequest("/lists/{id}/members", { params: { id: listId } });

/** The owner's friends who could still be added as editors. */
export const getListMemberCandidates = (listId: string) =>
  typedRequest("/lists/{id}/members/candidates", { params: { id: listId } });

export const addListMember = (listId: string, body: AddListMemberBody) =>
  typedRequest("/lists/{id}/members", {
    method: "POST",
    params: { id: listId },
    body,
  });

export const removeListMember = (
  listId: string,
  memberUserId: string,
): Promise<void> =>
  typedRequest("/lists/{id}/members/{memberUserId}", {
    method: "DELETE",
    params: { id: listId, memberUserId },
  });

/** Turns the list's notifications off, or back on, for the caller. */
export const setListMuted = (listId: string, muted: boolean): Promise<void> =>
  muted
    ? typedRequest("/lists/{id}/mute", {
        method: "PUT",
        params: { id: listId },
      })
    : typedRequest("/lists/{id}/mute", {
        method: "DELETE",
        params: { id: listId },
      });

/**
 * A list as seen by the viewer — own list or a shared one, resolved server-
 * side either way. Social-gated when it isn't the viewer's own list.
 */
export const getList = (id: string) =>
  typedRequest("/lists/{id}", { params: { id } });

export const reportList = (
  id: string,
  report: { category: ReportCategory; motif?: ReportMotif; reason?: string },
): Promise<void> =>
  typedRequest("/lists/{id}/report", {
    method: "POST",
    params: { id },
    body: report,
  });

/** A user's lists visible to the viewer (social-gated). */
export const getUserLists = (
  username: string,
  profilePreview?: ProfilePreviewAudience,
) =>
  typedRequest("/lists/user/{username}", {
    params: { username },
    profilePreview,
  });

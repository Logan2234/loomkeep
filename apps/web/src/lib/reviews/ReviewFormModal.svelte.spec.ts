import { ApiError } from "#lib/api/core.js";
import { resolveApiError } from "#lib/api/errors.js";
import type {
  ReviewDto,
  UpsertReviewBody,
  UserDto,
} from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import { m } from "#lib/paraglide/messages.js";
import { apiUrl, server } from "#lib/test/msw.js";
import { renderWithQuery } from "#lib/test/render.js";
import { toast } from "#lib/ui/toast-store.svelte.js";
import { ErrorCode } from "@loomkeep/shared/catalog";
import { fireEvent, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReviewFormModal from "./ReviewFormModal.svelte";

const REVIEW_PATH = "/reviews/me/MEDIA/m1";

let saved: UpsertReviewBody | null;
let deleted: boolean;

beforeEach(() => {
  saved = null;
  deleted = false;
  localStorage.clear();
  auth.user = { id: "u1" } as UserDto;
  server.use(
    http.put(apiUrl(REVIEW_PATH), async ({ request }) => {
      saved = (await request.json()) as UpsertReviewBody;
      return HttpResponse.json({ id: "r1", ...saved } as Partial<ReviewDto>);
    }),
    http.delete(apiUrl(REVIEW_PATH), () => {
      deleted = true;
      return new HttpResponse(null, { status: 200 });
    }),
    http.get(apiUrl(`${REVIEW_PATH}/revisions`), () => HttpResponse.json([])),
  );
});

type Review = { rating: number; text: string | null; visibility: "FRIENDS" };

function renderModal(review: Review | null = null) {
  const props = $state({
    title: "Dune",
    targetType: "MEDIA" as const,
    targetId: "m1",
    review,
    onClose: vi.fn(),
    onSaved: vi.fn(),
    onDeleted: vi.fn(),
    onRestored: vi.fn(),
  });
  const result = renderWithQuery(ReviewFormModal, props);
  return { ...result, props, user: userEvent.setup() };
}

const slider = () =>
  screen.getByRole("slider", {
    name: m.reviews_rating_out_of_ten(),
  });
const textArea = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: m.reviews_optional_text(),
  });
const saveButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: m.common_publish() });

/** From the top, half a point a press. */
async function rate(value: number) {
  await fireEvent.keyDown(slider(), { key: "End" });
  for (let at = 10; at > value; at -= 0.5)
    await fireEvent.keyDown(slider(), { key: "ArrowLeft" });
}

describe("ReviewFormModal", () => {
  it("won't save a review without a rating", async () => {
    const { user } = renderModal();

    await user.type(textArea(), "Great");

    expect(saveButton().disabled).toBe(true);
  });

  it("saves a new review and closes", async () => {
    const { props, user } = renderModal();

    await rate(8);
    await user.type(textArea(), "  Great world-building  ");
    await user.click(saveButton());

    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(saved).toEqual({
      rating: 8,
      text: "Great world-building",
      visibility: "FRIENDS",
      spoilerTag: false,
    });
    expect(props.onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r1", rating: 8 }),
    );
  });

  it("sends a blank text as no text at all", async () => {
    const { props, user } = renderModal();

    await rate(6);
    await user.type(textArea(), "   ");
    await user.click(saveButton());

    await waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(saved?.text).toBeNull();
  });

  it("keeps what's being typed when the review refetches mid-edit", async () => {
    const { props, user } = renderModal({
      rating: 5,
      text: "First take",
      visibility: "FRIENDS",
    });
    expect(textArea().value).toBe("First take");
    expect(slider().getAttribute("aria-valuenow")).toBe("5");

    await user.clear(textArea());
    await user.type(textArea(), "Second thoughts");
    props.review = {
      rating: 9,
      text: "From the server",
      visibility: "FRIENDS",
    };

    await waitFor(() =>
      expect(slider().getAttribute("aria-valuenow")).toBe("5"),
    );
    expect(textArea().value).toBe("Second thoughts");
  });

  it("shows why a save failed and stays open", async () => {
    server.use(http.put(apiUrl(REVIEW_PATH), () => HttpResponse.error()));
    const { props, user } = renderModal();

    await rate(7);
    await user.click(saveButton());

    expect(
      await screen.findByText(
        resolveApiError(new ApiError(0, "", ErrorCode.NetworkOffline)),
      ),
    ).toBeTruthy();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("hides a deleted review at once and deletes it once the undo toast leaves, modal gone", async () => {
    const { props, user, unmount } = renderModal({
      rating: 5,
      text: null,
      visibility: "FRIENDS",
    });

    await user.click(screen.getByRole("button", { name: m.common_delete() }));
    expect(props.onDeleted).toHaveBeenCalledWith({
      targetType: "MEDIA",
      targetId: "m1",
    });
    expect(props.onClose).toHaveBeenCalled();
    expect(toast.items.at(-1)?.message).toBe(m.reviews_deleted_toast());
    expect(deleted).toBe(false);

    unmount();
    toast.dismiss(toast.items.at(-1)!.id);

    await waitFor(() => expect(deleted).toBe(true));
  });

  it("brings a deleted review back on undo, without deleting it", async () => {
    const { props, user } = renderModal({
      rating: 5,
      text: null,
      visibility: "FRIENDS",
    });

    await user.click(screen.getByRole("button", { name: m.common_delete() }));
    toast.selectAction(toast.items.at(-1)!.id);

    expect(props.onRestored).toHaveBeenCalledWith({
      targetType: "MEDIA",
      targetId: "m1",
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(deleted).toBe(false);
  });

  it("restores an unsent review after an accidental close", async () => {
    const first = renderModal();
    await rate(9);
    await first.user.type(textArea(), "Unfinished thought");
    await first.user.click(
      screen.getAllByRole("button", { name: m.common_close() })[0],
    );
    first.unmount();

    renderModal();

    expect(slider().getAttribute("aria-valuenow")).toBe("9");
    expect(textArea().value).toBe("Unfinished thought");
    expect(screen.getByText(m.reviews_draft_restored())).toBeTruthy();
  });

  it("goes back to the published review when the draft is discarded", async () => {
    const published = {
      rating: 5,
      text: "Published",
      visibility: "FRIENDS",
    } as const;
    const first = renderModal(published);
    await rate(9);
    first.unmount();

    const second = renderModal(published);
    expect(slider().getAttribute("aria-valuenow")).toBe("9");
    await second.user.click(
      screen.getByRole("button", { name: m.reviews_draft_discard() }),
    );
    expect(slider().getAttribute("aria-valuenow")).toBe("5");
    second.unmount();

    renderModal(published);
    expect(slider().getAttribute("aria-valuenow")).toBe("5");
    expect(screen.queryByText(m.reviews_draft_restored())).toBeNull();
  });

  it("forgets a discarded draft of a first review", async () => {
    const first = renderModal();
    await rate(9);
    first.unmount();

    const second = renderModal();
    await second.user.click(
      screen.getByRole("button", { name: m.reviews_draft_discard() }),
    );
    second.unmount();

    renderModal();

    expect(slider().getAttribute("aria-valuetext")).toBe(
      m.reviews_rating_unrated(),
    );
    expect(screen.queryByText(m.reviews_draft_restored())).toBeNull();
  });

  it("never restores another account's draft", async () => {
    const first = renderModal();
    await rate(9);
    first.unmount();

    auth.user = { id: "u2" } as UserDto;
    renderModal();

    expect(slider().getAttribute("aria-valuetext")).toBe(
      m.reviews_rating_unrated(),
    );
  });

  it("lists the earlier versions of a review once asked for", async () => {
    server.use(
      http.get(apiUrl(`${REVIEW_PATH}/revisions`), () =>
        HttpResponse.json([
          { rating: 7.5, text: "Better", createdAt: "2026-11-24T10:00:00Z" },
          { rating: 6.5, text: null, createdAt: "2026-11-24T09:00:00Z" },
        ]),
      ),
    );
    const { user } = renderModal({
      rating: 7.5,
      text: "Better",
      visibility: "FRIENDS",
    });

    const toggle = await screen.findByRole("button", {
      name: m.reviews_revisions_link({ count: 2 }),
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("V1")).toBeNull();

    await user.click(toggle);

    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("V2")).toBeTruthy();
    expect(screen.getByText("V1")).toBeTruthy();
    expect(screen.getByText(m.reviews_no_text())).toBeTruthy();
  });
});

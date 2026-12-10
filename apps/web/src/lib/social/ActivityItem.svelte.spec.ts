import type { ActivityEventDto } from "#lib/api/generated/contracts.js";
import QueryHarness from "#lib/test/QueryHarness.svelte";
import { QueryClient } from "@tanstack/svelte-query";
import { fireEvent, render, waitFor } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ActivityItem from "./ActivityItem.svelte";
const event: ActivityEventDto = {
  id: "event",
  actor: { username: "alice", displayName: "Alice", avatarUrl: null },
  type: "REVIEWED",
  domain: "MEDIA",
  level: "WORK",
  count: 1,
  targetType: "MEDIA",
  title: "Film",
  href: "/app/media/movie/1",
  imageUrl: "/broken-cover.jpg",
  createdAt: "2026-10-01T12:00:00Z",
  data: {},
  reactions: {
    eventId: "event",
    counts: [],
    mine: null,
    canReact: true,
    canReply: false,
  },
};
describe("activity cover fallback", () => {
  it("replaces a failed artwork instead of leaving a broken image", async () => {
    // It's a list item: its parents (feed, home widget) render it in a <ul>.
    const { container } = render(QueryHarness, {
      props: {
        client: new QueryClient(),
        component: ActivityItem,
        props: { event },
      },
      target: document.body.appendChild(document.createElement("ul")),
    });
    const image = container.querySelector<HTMLImageElement>(
      'img[src="/broken-cover.jpg"]',
    );
    expect(image).not.toBeNull();
    await fireEvent.error(image!);
    await waitFor(() =>
      expect(
        container.querySelector('img[src="/broken-cover.jpg"]'),
      ).toBeNull(),
    );
  });
});

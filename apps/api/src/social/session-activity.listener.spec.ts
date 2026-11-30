import { vi } from "vitest";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
  SessionUpdatedEvent,
} from "../work/session.events";
import type { ActivityService } from "./activity.service";
import { SessionActivityListener } from "./session-activity.listener";

describe("SessionActivityListener", () => {
  function listener() {
    const activity = {
      emit: vi.fn(),
      updateLinked: vi.fn(),
      deleteLinked: vi.fn(),
    };
    return {
      activity,
      sessions: new SessionActivityListener(
        activity as unknown as ActivityService,
      ),
    };
  }

  const session = { model: "BookSession" as const, id: "s1" };

  it("posts a logged session's progress, linked to the session", async () => {
    const { activity, sessions } = listener();

    await sessions.onSessionLogged(
      new SessionLoggedEvent(
        "u1",
        "BOOKS",
        session,
        { type: "BOOK", id: "b1" },
        { pagesRead: 30 },
      ),
    );

    expect(activity.emit).toHaveBeenCalledExactlyOnceWith({
      userId: "u1",
      type: "PROGRESS",
      domain: "BOOKS",
      targetType: "BOOK",
      targetId: "b1",
      homeFeed: true,
      sourceType: "BookSession",
      sourceId: "s1",
      data: { pagesRead: 30 },
    });
  });

  it("keeps the post in step with an edit, and takes it down with the session", async () => {
    const { activity, sessions } = listener();

    await sessions.onSessionUpdated(
      new SessionUpdatedEvent(session, { pagesRead: 40 }),
    );
    await sessions.onSessionRemoved(
      new SessionRemovedEvent("u1", session, new Date()),
    );

    expect(activity.updateLinked).toHaveBeenCalledExactlyOnceWith(
      "BookSession",
      "s1",
      { pagesRead: 40 },
    );
    expect(activity.deleteLinked).toHaveBeenCalledExactlyOnceWith(
      "BookSession",
      "s1",
    );
  });
});

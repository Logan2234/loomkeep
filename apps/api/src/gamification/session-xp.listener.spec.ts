import { stubSessionXp } from "../test-utils/stubs";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
} from "../work/session.events";
import { SessionXpListener } from "./session-xp.listener";

describe("SessionXpListener", () => {
  const session = { model: "GameSession" as const, id: "s1" };

  it("pays the day's session XP on a logged session", async () => {
    const sessionXp = stubSessionXp();

    await new SessionXpListener(sessionXp).onSessionLogged(
      new SessionLoggedEvent(
        "u1",
        "GAMES",
        session,
        { type: "GAME", id: "g1" },
        {},
      ),
    );

    expect(sessionXp.awardForToday).toHaveBeenCalledExactlyOnceWith("u1");
  });

  it("recomputes the day a removed session was logged", async () => {
    const sessionXp = stubSessionXp();
    const createdAt = new Date("2026-11-30T10:00:00Z");

    await new SessionXpListener(sessionXp).onSessionRemoved(
      new SessionRemovedEvent("u1", session, createdAt),
    );

    expect(sessionXp.refreshAfterDelete).toHaveBeenCalledExactlyOnceWith(
      "u1",
      createdAt,
    );
  });
});

import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
} from "../work/session.events";
import { SessionXpService } from "./session-xp.service";

/** The day's session XP, as reading and play sessions come and go. */
@Injectable()
export class SessionXpListener {
  constructor(private readonly sessionXp: SessionXpService) {}

  @OnEvent(SessionLoggedEvent.NAME)
  async onSessionLogged(event: SessionLoggedEvent): Promise<void> {
    await this.sessionXp.awardForToday(event.userId);
  }

  @OnEvent(SessionRemovedEvent.NAME)
  async onSessionRemoved(event: SessionRemovedEvent): Promise<void> {
    await this.sessionXp.refreshAfterDelete(event.userId, event.createdAt);
  }
}

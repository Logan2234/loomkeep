import { ActivityType } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  SessionLoggedEvent,
  SessionRemovedEvent,
  SessionUpdatedEvent,
} from "../work/session.events";
import { ActivityService } from "./activity.service";

/** A session's progress post: posted, kept in step, and taken down with it. */
@Injectable()
export class SessionActivityListener {
  constructor(private readonly activity: ActivityService) {}

  @OnEvent(SessionLoggedEvent.NAME)
  async onSessionLogged(event: SessionLoggedEvent): Promise<void> {
    await this.activity.emit({
      userId: event.userId,
      type: ActivityType.PROGRESS,
      domain: event.domain,
      targetType: event.work.type,
      targetId: event.work.id,
      homeFeed: true,
      sourceType: event.session.model,
      sourceId: event.session.id,
      data: event.data,
    });
  }

  @OnEvent(SessionUpdatedEvent.NAME)
  async onSessionUpdated(event: SessionUpdatedEvent): Promise<void> {
    await this.activity.updateLinked(
      event.session.model,
      event.session.id,
      event.data,
    );
  }

  @OnEvent(SessionRemovedEvent.NAME)
  async onSessionRemoved(event: SessionRemovedEvent): Promise<void> {
    await this.activity.deleteLinked(event.session.model, event.session.id);
  }
}

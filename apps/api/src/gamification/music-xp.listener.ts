import { XpReason } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import {
  AlbumRelistenLoggedEvent,
  AlbumRelistenRemovedEvent,
} from "../music/music.events";
import { XpService } from "./xp.service";

/** The XP rule of an album's relistens, anchored to each one. */
@Injectable()
export class MusicXpListener {
  constructor(private readonly xp: XpService) {}

  @OnEvent(AlbumRelistenLoggedEvent.NAME)
  async onRelistenLogged(event: AlbumRelistenLoggedEvent): Promise<void> {
    await this.xp.award(
      event.userId,
      XpReason.ALBUM_RELISTENED,
      event.relistenId,
    );
  }

  @OnEvent(AlbumRelistenRemovedEvent.NAME)
  async onRelistenRemoved(event: AlbumRelistenRemovedEvent): Promise<void> {
    await this.xp.revokeBySource(event.userId, "MusicRelisten", [
      event.relistenId,
    ]);
  }
}

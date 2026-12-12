import { Module } from "@nestjs/common";
import { BooksModule } from "../books/books.module";
import { EventsModule } from "../events/events.module";
import { GamesModule } from "../games/games.module";
import { MediaModule } from "../media/media.module";
import { UserGatesModule } from "../users/user-gates.module";
import { StarterController } from "./starter.controller";
import { StarterService } from "./starter.service";

@Module({
  imports: [
    MediaModule,
    GamesModule,
    BooksModule,
    UserGatesModule,
    EventsModule,
  ],
  controllers: [StarterController],
  providers: [StarterService],
})
export class StarterModule {}

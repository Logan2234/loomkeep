import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { GamificationModule } from "../gamification/gamification.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ReportsModule } from "../reports/reports.module";
import { SocialModule } from "../social/social.module";
import { UserGatesModule } from "../users/user-gates.module";
import { ListAccessService } from "./list-access.service";
import { ListCardService } from "./list-card.service";
import { ListItemService } from "./list-item.service";
import { ListMemberService } from "./list-member.service";
import { ListController } from "./list.controller";
import { ListService } from "./list.service";

// P4 lists (increment 5). Owning-a-list CRUD is always available (curating
// your own private lists works offline); reading someone else's shared list
// is gated by SocialFeatureGuard on the controller — same split as reviews.
@Module({
  imports: [
    SocialModule,
    UserGatesModule,
    NotificationsModule,
    GamificationModule,
    EventsModule,
    ReportsModule,
  ],
  controllers: [ListController],
  providers: [
    ListCardService,
    ListItemService,
    ListService,
    ListAccessService,
    ListMemberService,
  ],
  exports: [ListCardService, ListItemService, ListService, ListMemberService],
})
export class ListsModule {}

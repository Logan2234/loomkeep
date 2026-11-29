import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// A request or response shape is a Nest class in apps/api, and the web reads
// it from the OpenAPI document generated from that class (docs/adr/0013). The
// `…Dto` types still declared in packages/shared/src/contracts predate that decision: each migration PR
// deletes some and takes them off this list, which only shrinks.
const NOT_MIGRATED_YET: Record<string, string[]> = {
  "catalog.ts": ["WatchProviderDto"],
  "chat.ts": [
    "ChatUnreadDto",
    "ConversationDto",
    "ConversationWorkDto",
    "EditMessageRequestDto",
    "ForwardMessageRequestDto",
    "MarkWorkUnreadRequestDto",
    "MessageDto",
    "MessageListDto",
    "MessageListWorkDto",
    "MessagePickDto",
    "MessagePollDto",
    "MessagePollOptionDto",
    "MessageReviewDto",
    "MessageSagaDto",
    "MessageSagaRefDto",
    "MessageWhereDto",
    "MessageWorkDto",
    "MuteConversationRequestDto",
    "OpenConversationRequestDto",
    "PickReelWorkDto",
    "PickRequestDto",
    "PickResultDto",
    "PinConversationRequestDto",
    "ReactMessageRequestDto",
    "RecommendWorkRequestDto",
    "RecommendWorkResultDto",
    "SendMessageRequestDto",
    "SendPickRequestDto",
    "SendPollRequestDto",
    "VotePollRequestDto",
    "WorkThreadDto",
  ],
  "comment.ts": ["CommentReactionSummaryDto"],
  "home-layout.ts": [
    "HomePhoneWidgetDto",
    "HomeQuickLinkDto",
    "HomeWidgetConfigDto",
    "HomeWidgetDto",
  ],
  "import.ts": ["TvTimeImportFilesDto"],
  "list.ts": ["ListMembershipDto"],
  "review.ts": ["ReviewTargetSummaryDto"],
  "saga.ts": ["LibrarySagaDto", "LibrarySagasDto"],
  "social.ts": ["UserSummaryDto"],
  "stats.ts": ["PossessionBreakdownDto", "RatingVsCommunityDto"],
};

function declaredDtos(): Record<string, string[]> {
  const dir = join(__dirname, "../../../../packages/shared/src/contracts");
  return Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".spec.ts"))
      .map((file) => [
        file,
        [
          ...readFileSync(join(dir, file), "utf8").matchAll(
            /^export (?:interface|type) (\w+Dto)\b/gm,
          ),
        ]
          .map((match) => match[1])
          .sort(),
      ])
      .filter(([, names]) => names.length > 0),
  );
}

describe("shared contracts", () => {
  it("declare no request or response DTO beyond those not migrated yet", () => {
    expect(declaredDtos()).toEqual(NOT_MIGRATED_YET);
  });
});

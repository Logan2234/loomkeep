import {
  MESSAGE_TEXT_MAX_LENGTH,
  POLL_OPTION_MAX_LENGTH,
  POLL_OPTIONS_MAX,
  POLL_OPTIONS_MIN,
  POLL_QUESTION_MAX_LENGTH,
  RECOMMEND_MAX_FRIENDS,
  type PickDomain,
  type SagaDomain,
} from "@loomkeep/shared/contracts";
import { Emote, type Emote as CommentEmoteT } from "@loomkeep/shared/enums";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";

// A work page's path, the way the web links to it.
const WORK_PATH =
  /^\/app\/(media\/(movie|series|anime)|games|books|music)\/[^/?#\s]+$/;

export class OpenConversationBody {
  @IsString()
  @MinLength(1)
  username!: string;
}

export class EditMessageBody {
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_TEXT_MAX_LENGTH)
  @Matches(/\S/)
  text!: string;

  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  skipLinks?: string[];
}

const SAGA_DOMAINS: SagaDomain[] = ["MEDIA", "GAMES", "BOOKS"];
const PICK_DOMAINS: PickDomain[] = ["MEDIA", "GAMES", "BOOKS", "MUSIC"];

/** An option is text, or a work by its page's path. */
export class PollOptionBody {
  @ValidateIf((option: PollOptionBody) => !option.work)
  @IsString()
  @Matches(/\S/)
  @MaxLength(POLL_OPTION_MAX_LENGTH)
  text?: string;

  @IsOptional()
  @IsString()
  @Matches(WORK_PATH)
  work?: string;
}

export class SendPollBody {
  @IsString()
  @Matches(/\S/)
  @MaxLength(POLL_QUESTION_MAX_LENGTH)
  question!: string;

  /** Text, or a work's page path for an option that's a work. */
  @IsArray()
  @ArrayMinSize(POLL_OPTIONS_MIN)
  @ArrayMaxSize(POLL_OPTIONS_MAX)
  @ValidateNested({ each: true })
  @Type(() => PollOptionBody)
  options!: PollOptionBody[];
}

/** A saga shared with `/saga`; its card is read from `GET /chat/messages/:id/saga`. */
export class SagaRefBody {
  @IsIn(SAGA_DOMAINS)
  domain!: SagaDomain;

  /** `TMDB:10194`, `IGDB:18` or an Open Library series id. */
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  key!: string;
}

/** `POST /chat/conversations/:id/pick`: a draw, before it's sent. */
export class PickBody {
  @IsIn(PICK_DOMAINS)
  domain!: PickDomain;

  @IsBoolean()
  shared!: boolean;
}

export class SendPickBody extends PickBody {
  /** The work drawn, by its page path. */
  @IsString()
  @Matches(WORK_PATH)
  work!: string;
}

/** `PUT /chat/messages/:id/vote`. */
export class VotePollBody {
  @IsString()
  @MinLength(1)
  option!: string;
}

/** The text may be left out when something else goes with it. */
export class SendMessageBody {
  @ValidateIf(
    (body: SendMessageBody) =>
      !(
        body.work ||
        body.review ||
        body.list ||
        body.poll ||
        body.saga ||
        body.pick ||
        body.where
      ) || body.text !== undefined,
  )

  /** Optional when a work, a review or a list is attached. */
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_TEXT_MAX_LENGTH)
  @Matches(/\S/)
  text?: string;

  @IsOptional()
  @IsBoolean()
  spoiler?: boolean;

  /** A work page's path (`/app/games/1942`), attached to the message as a card. */
  @IsOptional()
  @IsString()
  @Matches(WORK_PATH)
  work?: string;

  /** One of the author's reviews, by id (`/review`). */
  @IsOptional()
  @IsString()
  @MinLength(1)
  review?: string;

  /** A list both members may see, by id (`/list`). */
  @IsOptional()
  @IsString()
  @MinLength(1)
  list?: string;

  /** `/poll`: the question goes here rather than in `text`. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SendPollBody)
  poll?: SendPollBody;

  @IsOptional()
  @ValidateNested()
  @Type(() => SagaRefBody)
  saga?: SagaRefBody;

  /** `/pick`: a work drawn by `POST /chat/conversations/:id/pick`. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SendPickBody)
  pick?: SendPickBody;

  /** `/where`: a film's or a series' page path (`/app/media/movie/603`). */
  @IsOptional()
  @IsString()
  @Matches(WORK_PATH)
  where?: string;

  /** The message this one answers, by id: one of the same conversation. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  replyTo?: string;

  /** Links whose card the writer turned down: they stay plain links. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  skipLinks?: string[];
}

export class RecommendWorkBody {
  /** The work page's path, as for `SendMessageBody.work`. */
  @IsString()
  @Matches(WORK_PATH)
  work!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RECOMMEND_MAX_FRIENDS)
  @ArrayUnique()
  @IsString({ each: true })
  usernames!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_TEXT_MAX_LENGTH)
  text?: string;
}

/** "Transférer": a copy of the message goes to each friend picked. */
export class ForwardMessageBody {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RECOMMEND_MAX_FRIENDS)
  @ArrayUnique()
  @IsString({ each: true })
  usernames!: string[];
}

export class ReactMessageBody {
  @IsIn(Object.values(Emote))
  emote!: CommentEmoteT;
}

/** `POST /chat/works/:type/:id/unread`: unread again from this comment on. */
export class MarkWorkUnreadBody {
  @IsString()
  commentId!: string;
}

export class MuteConversationBody {
  @IsBoolean()
  muted!: boolean;
}

/** Pins a conversation, or a work's discussion, atop Messages' list. */
export class PinConversationBody {
  @IsBoolean()
  pinned!: boolean;
}

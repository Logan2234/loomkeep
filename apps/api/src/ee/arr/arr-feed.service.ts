import { ErrorCode } from "@loomkeep/shared/catalog";
import { Domain } from "@loomkeep/shared/enums";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "../../common/app.exception";
import { randomToken } from "../../common/crypto.util";
import { EntitlementService } from "../../entitlements/entitlement.service";
import { PrismaService } from "../../prisma/prisma.service";
import { DomainGateService } from "../../users/domain-gate.service";
import { saveUserUrlToken } from "../../users/user-url-token.writer";
import type { ArrFeedArtist, ArrFeedItem } from "./arr-feed.util";
import type { ArrTokenResponseDto } from "./dto/arr-token-response.dto";

const ITEM_SELECT = {
  title: true,
  type: true,
  externalIds: { select: { source: true, externalId: true } },
} as const;

const CREDITS_SELECT = {
  orderBy: { position: "asc" },
  select: { artistId: true, name: true },
} as const;

/**
 * What Radarr, Sonarr (INT-09) and Lidarr (MUS-72) import: the titles of a
 * member's pile, or of one of their own lists. One token covers every tool
 * and every list, so one "Regenerate" revokes all of their links at once.
 */
@Injectable()
export class ArrFeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly domains: DomainGateService,
  ) {}

  /** The pile's "to watch" titles, oldest first; null for a bad token. */
  async pile(token: string): Promise<ArrFeedItem[] | null> {
    const user = await this.premiumUserForToken(token, Domain.MEDIA);
    if (!user) return null;

    const entries = await this.prisma.mediaEntry.findMany({
      where: { userId: user.id, status: "PLANNED" },
      orderBy: { createdAt: "asc" },
      select: { mediaItem: { select: ITEM_SELECT } },
    });
    return entries.map((e) => e.mediaItem);
  }

  /**
   * The films and series of a list the token's owner created, in the list's
   * order; null for a bad token or someone else's list, which reads the same.
   */
  async list(token: string, listId: string): Promise<ArrFeedItem[] | null> {
    const user = await this.premiumUserForToken(token, Domain.MEDIA);
    if (!user) return null;

    const list = await this.prisma.list.findFirst({
      where: { id: listId, userId: user.id },
      select: {
        items: {
          where: { targetType: "MEDIA" },
          orderBy: { position: "asc" },
          select: { targetId: true },
        },
      },
    });
    if (!list) return null;

    const ids = list.items.map((i) => i.targetId);
    const items = await this.prisma.mediaItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, ...ITEM_SELECT },
    });
    const byId = new Map(items.map((item) => [item.id, item]));
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  }

  /** The artists of the pile's "to listen" albums, oldest album first. */
  async pileArtists(token: string): Promise<ArrFeedArtist[] | null> {
    const user = await this.premiumUserForToken(token, Domain.MUSIC);
    if (!user) return null;

    const entries = await this.prisma.musicEntry.findMany({
      where: { userId: user.id, status: "TO_LISTEN" },
      orderBy: { createdAt: "asc" },
      select: { musicItem: { select: { credits: CREDITS_SELECT } } },
    });
    return entries.flatMap((e) => e.musicItem.credits);
  }

  /** The artists of a list's albums, in the list's order; null as `list`. */
  async listArtists(
    token: string,
    listId: string,
  ): Promise<ArrFeedArtist[] | null> {
    const user = await this.premiumUserForToken(token, Domain.MUSIC);
    if (!user) return null;

    const list = await this.prisma.list.findFirst({
      where: { id: listId, userId: user.id },
      select: {
        items: {
          where: { targetType: "MUSIC" },
          orderBy: { position: "asc" },
          select: { targetId: true },
        },
      },
    });
    if (!list) return null;

    const ids = list.items.map((i) => i.targetId);
    const albums = await this.prisma.musicItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, credits: CREDITS_SELECT },
    });
    const byId = new Map(albums.map((album) => [album.id, album.credits]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /**
   * The token, generated on first call and stable afterwards —
   * `regenerateToken` revokes every link handed to Radarr, Sonarr or Lidarr.
   */
  async getToken(userId: string): Promise<ArrTokenResponseDto> {
    await this.requirePremium(userId);

    const row = await this.prisma.userUrlToken.findUnique({
      where: { userId },
      select: { arrToken: true },
    });

    if (row?.arrToken) {
      return { token: row.arrToken };
    }

    return this.issueToken(userId);
  }

  async regenerateToken(userId: string): Promise<ArrTokenResponseDto> {
    await this.requirePremium(userId);
    return this.issueToken(userId);
  }

  /**
   * The premium and domain checks are repeated on every fetch, so a tool
   * stops getting fed the moment the plan changes or the member (or the
   * instance) turns its domain off.
   */
  private async premiumUserForToken(
    token: string,
    domain: Domain,
  ): Promise<{ id: string } | null> {
    const row = await this.prisma.userUrlToken.findUnique({
      where: { arrToken: token },
      select: { userId: true },
    });

    if (!row || !(await this.entitlements.isEffectivelyPremium(row.userId))) {
      return null;
    }

    const enabled = await this.domains.getEnabledDomains(row.userId);
    if (!enabled.includes(domain)) return null;

    return { id: row.userId };
  }

  private async issueToken(userId: string): Promise<ArrTokenResponseDto> {
    const token = randomToken(24, "base64url");
    await saveUserUrlToken(this.prisma, userId, "arrToken", token);
    return { token };
  }

  private async requirePremium(userId: string): Promise<void> {
    if (!(await this.entitlements.isEffectivelyPremium(userId))) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.UserPremiumRequired,
        undefined,
        "This feature is reserved for premium accounts",
      );
    }
  }
}

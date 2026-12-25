import type { ListItemTargetType } from "@loomkeep/shared/contracts";
import { ListKind } from "@loomkeep/shared/enums";
import { Injectable } from "@nestjs/common";
import { ListItemService } from "../lists/list-item.service";
import { ListService } from "../lists/list.service";
import { PrismaService } from "../prisma/prisma.service";
import type { ImportPlanListResponseDto } from "./dto/import-plan-response.dto";

interface ImportedListItem {
  targetType: ListItemTargetType;
  targetId: string;
  note: string | null;
}

interface ImportedList {
  title: string;
  description: string | null;
  /** Resolved only for a list that gets created: it may reach the catalogue. */
  items: () => Promise<ImportedListItem[]>;
}

/**
 * The lists an import carries, whatever its source. A list whose title the
 * user already has is skipped rather than merged: a re-run must not append
 * the same works twice, and quietly editing a list they have since curated
 * would be worse than doing nothing.
 *
 * Created through {@link ListService}, so each gets the user's default
 * visibility (and a Figurant's forced privacy) like any list they make.
 */
@Injectable()
export class ImportListWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: ListService,
    private readonly listItems: ListItemService,
  ) {}

  /** The lists {@link write} will create. */
  async plan(
    userId: string,
    lists: ImportPlanListResponseDto[],
  ): Promise<ImportPlanListResponseDto[]> {
    const taken = await this.takenTitles(
      userId,
      lists.map(({ name }) => name),
    );
    return lists.filter(({ name }) => !taken.has(name));
  }

  /** Resolves to the lists created, and the works left out past a list's limit. */
  async write(
    userId: string,
    lists: ImportedList[],
  ): Promise<{ created: number; overLimit: number }> {
    const taken = await this.takenTitles(
      userId,
      lists.map(({ title }) => title),
    );
    let created = 0;
    let overLimit = 0;

    for (const { title, description, items } of lists) {
      if (taken.has(title)) continue;

      const byTarget = new Map<string, ImportedListItem>();

      for (const item of await items()) {
        if (!byTarget.has(item.targetId)) byTarget.set(item.targetId, item);
      }

      if (byTarget.size === 0) continue;

      const list = await this.lists.create(userId, {
        title,
        description,
        kind: ListKind.COLLECTION,
      });
      taken.add(title);
      overLimit += await this.listItems.addImportedItems(userId, list.id, [
        ...byTarget.values(),
      ]);
      created++;
    }

    return { created, overLimit };
  }

  private async takenTitles(
    userId: string,
    titles: string[],
  ): Promise<Set<string>> {
    if (titles.length === 0) return new Set();
    const existing = await this.prisma.list.findMany({
      where: { userId, title: { in: titles } },
      select: { title: true },
    });
    return new Set(existing.map(({ title }) => title));
  }
}

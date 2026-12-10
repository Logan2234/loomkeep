import type { DomainReachDto } from "#lib/api/generated/contracts.js";
import type { Domain } from "@loomkeep/shared/enums";

export interface ReachGroup {
  domains: Domain[];
  count: number;
  members: boolean;
  friends: boolean;
}

/**
 * Folds the domains that reach the same audiences into one row, so a user
 * who shares everything the same way reads one line, not four.
 */
export function groupByReach(
  rows: DomainReachDto[],
  shown: readonly Domain[],
): ReachGroup[] {
  const groups: ReachGroup[] = [];

  for (const row of rows) {
    if (!shown.includes(row.domain)) continue;

    const group = groups.find(
      (g) => g.members === row.members && g.friends === row.friends,
    );

    if (group) {
      group.domains.push(row.domain);
      group.count += row.count;
    } else {
      groups.push({
        domains: [row.domain],
        count: row.count,
        members: row.members,
        friends: row.friends,
      });
    }
  }

  return groups;
}

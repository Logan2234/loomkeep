export interface ReviewWriteOptions {
  /**
   * Written by an import: kept off the activity feed, where an export of
   * 2 000 ratings would land as 2 000 milestones dated today.
   */
  imported?: boolean;
}

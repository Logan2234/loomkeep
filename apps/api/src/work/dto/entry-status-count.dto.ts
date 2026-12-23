/** How many entries one status pill of a library stands for. */
export class EntryStatusCountResponseDto {
  /**
   * The domain's own status, or a filter derived from it (`PAUSED`,
   * `DORMANT`, `GHOST`), which its entries also count under.
   */
  status!: string;
  count!: number;
}

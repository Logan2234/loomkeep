import type { PersonPageDto } from "#lib/api/generated/contracts.js";
import type {
  CreatorCreditKind,
  CreatorGroupKey,
} from "@loomkeep/shared/contracts";
import {
  bySeries,
  mixesTypes,
  splitCredits,
  visibleWorks,
  type WorkOrder,
  type WorkTypeFilter,
} from "./person-page";

/** A person's credits as their page shows them: the open tab and its filters. */
export function createPersonCredits(
  person: () => PersonPageDto | null | undefined,
  defaultOrder: () => WorkOrder,
) {
  const credits = $derived.by(() => {
    const page = person();
    return page ? splitCredits(page.groups) : { tabs: [], mentions: [] };
  });

  let chosenGroup = $state<CreatorGroupKey | null>(null);
  let type = $state<WorkTypeFilter>("ALL");
  let inLibrary = $state(false);
  let chosenOrder = $state<WorkOrder | null>(null);
  let mentionKind = $state<CreatorCreditKind | null>(null);

  const order = $derived(chosenOrder ?? defaultOrder());
  const group = $derived(
    credits.tabs.find((g) => g.key === chosenGroup) ?? credits.tabs[0] ?? null,
  );
  const typesMixed = $derived(!!group && mixesTypes(group.works));
  const works = $derived(
    group
      ? visibleWorks(group.works, {
          type: typesMixed ? type : "ALL",
          inLibrary,
          order,
        })
      : [],
  );
  const shorts = $derived(works.filter((w) => w.kind === "SHORT"));
  const shelves = $derived(bySeries(works.filter((w) => w.kind !== "SHORT")));
  const mentionKinds = $derived([
    ...new Set(credits.mentions.map((w) => w.kind)),
  ]);
  const mentions = $derived(
    credits.mentions.filter((w) => !mentionKind || w.kind === mentionKind),
  );

  return {
    get tabs() {
      return credits.tabs;
    },
    get group() {
      return group;
    },
    openGroup: (key: CreatorGroupKey) => (chosenGroup = key),
    get typesMixed() {
      return typesMixed;
    },
    get type() {
      return type;
    },
    set type(value) {
      type = value;
    },
    get inLibrary() {
      return inLibrary;
    },
    set inLibrary(value) {
      inLibrary = value;
    },
    get order() {
      return order;
    },
    set order(value) {
      chosenOrder = value;
    },
    /** The open tab's works under its filters. */
    get works() {
      return works;
    },
    get shorts() {
      return shorts;
    },
    get shelves() {
      return shelves;
    },
    /** Every appearance and mention, whatever the kind picked. */
    get mentionCount() {
      return credits.mentions.length;
    },
    get mentionKinds() {
      return mentionKinds;
    },
    get mentionKind() {
      return mentionKind;
    },
    set mentionKind(value) {
      mentionKind = value;
    },
    get mentions() {
      return mentions;
    },
  };
}

export type PersonCredits = ReturnType<typeof createPersonCredits>;

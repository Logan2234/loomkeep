import type {
  AccountDeletionAnonymizedCategory,
  AccountDeletionDeletedCategory,
  AccountDeletionKeptCategory,
} from "@loomkeep/shared/contracts";

export class DeletedCategoryCountDto {
  category!: AccountDeletionDeletedCategory;
  count!: number;
}

export class AnonymizedCategoryCountDto {
  category!: AccountDeletionAnonymizedCategory;
  count!: number;
}

export class KeptCategoryCountDto {
  category!: AccountDeletionKeptCategory;
  count!: number;
}

/** A list with editors: it survives, owned by its earliest editor. */
class TransferredListDto {
  title!: string;

  /** Display name of the editor who becomes its owner. */
  newOwner!: string;
}

/**
 * Live preview of what deleting the current account would do, shown in the
 * confirmation modal — every category is always present, even at 0, so the
 * list reads as exhaustive rather than "whatever happened to have rows".
 */
export class AccountDeletionSummaryResponseDto {
  /** Signed-in sessions closed the moment the account goes. */
  sessions!: number;
  deleted!: DeletedCategoryCountDto[];
  anonymized!: AnonymizedCategoryCountDto[];
  transferredLists!: TransferredListDto[];
  kept!: KeptCategoryCountDto[];
}

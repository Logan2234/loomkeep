export class NotificationCountsResponseDto {
  unread!: number;

  /** Arrived since the bell or the notifications page was last opened. */
  unseen!: number;
}

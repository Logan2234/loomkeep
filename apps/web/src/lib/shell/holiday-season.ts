/** December 1st to January 1st included, on the viewer's own calendar. */
export function isHolidaySeason(date: Date): boolean {
  return (
    date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() === 1)
  );
}

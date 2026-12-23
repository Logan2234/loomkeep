/** Whether the main pointer is a finger, as on a phone or a tablet. */
export const isCoarsePointer = (): boolean =>
  typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

/** What of a photo the square frame shows, in the photo's own pixels. */
export interface Framing {
  zoom: number;
  /** The middle of the frame. */
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export const MAX_ZOOM = 4;

/** The side of the frame, in the photo's pixels: all its short side at zoom 1. */
export const frameSide = (photo: Size, zoom: number) =>
  Math.min(photo.width, photo.height) / zoom;

export const centered = (photo: Size): Framing => ({
  zoom: 1,
  x: photo.width / 2,
  y: photo.height / 2,
});

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** The same framing kept inside the photo: never an empty edge. */
export function insidePhoto(photo: Size, framing: Framing): Framing {
  const zoom = clamp(framing.zoom, 1, MAX_ZOOM);
  const half = frameSide(photo, zoom) / 2;
  return {
    zoom,
    x: clamp(framing.x, half, photo.width - half),
    y: clamp(framing.y, half, photo.height - half),
  };
}

/** The photo follows the finger: to the right, more of its left shows. */
export function dragged(
  photo: Size,
  framing: Framing,
  /** The move, as shares of the frame's side. */
  by: { x: number; y: number },
): Framing {
  const side = frameSide(photo, framing.zoom);
  return insidePhoto(photo, {
    ...framing,
    x: framing.x - by.x * side,
    y: framing.y - by.y * side,
  });
}

export function drawFramed(
  canvas: HTMLCanvasElement,
  photo: ImageBitmap,
  framing: Framing,
): void {
  const side = frameSide(photo, framing.zoom);
  canvas
    .getContext("2d")
    ?.drawImage(
      photo,
      framing.x - side / 2,
      framing.y - side / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
}

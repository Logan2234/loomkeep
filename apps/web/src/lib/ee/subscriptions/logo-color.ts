// A streaming logo's brand colour, to tie a service's share of the monthly
// total to its row. TMDB serves its images with CORS, so the logo can be
// read back from a canvas.

const SAMPLE = 24;

/**
 * The mean of a logo's vivid pixels as a CSS colour, or null for a logo with
 * too few of them (black and white wordmarks), which keeps the accent.
 */
export function vividColor(rgba: Uint8ClampedArray): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let vivid = 0;
  const pixels = rgba.length / 4;

  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const max = Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
    const min = Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
    const lightness = (max + min) / 510;
    const saturation =
      max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
    if (saturation < 0.4 || lightness < 0.15 || lightness > 0.9) continue;
    r += rgba[i];
    g += rgba[i + 1];
    b += rgba[i + 2];
    vivid++;
  }

  if (vivid < pixels * 0.04) return null;
  return `rgb(${Math.round(r / vivid)} ${Math.round(g / vivid)} ${Math.round(b / vivid)})`;
}

const cache = new Map<string, Promise<string | null>>();

export function logoColor(url: string): Promise<string | null> {
  let color = cache.get(url);

  if (!color) {
    color = new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";

      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = SAMPLE;
          canvas.height = SAMPLE;
          const context = canvas.getContext("2d");
          context?.drawImage(image, 0, 0, SAMPLE, SAMPLE);
          const data = context?.getImageData(0, 0, SAMPLE, SAMPLE).data;
          resolve(data ? vividColor(data) : null);
        } catch {
          resolve(null);
        }
      };

      image.onerror = () => resolve(null);
      image.src = url;
    });
    cache.set(url, color);
  }

  return color;
}

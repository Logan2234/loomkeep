const tints = new Map<string, Promise<string | null>>();

/**
 * A poster's dominant colour, lifted to read on the dark and the light
 * theme alike, or null when the image can't be read (its host sends no CORS
 * header, it failed to load): the caller keeps its accent then.
 */
export function posterTint(url: string): Promise<string | null> {
  let tint = tints.get(url);

  if (!tint) {
    tint = readTint(url);
    tints.set(url, tint);
  }

  return tint;
}

/**
 * The poster's smallest size, enough for 16 pixels. Being another address
 * also matters: the card's <img> fetched the full one without CORS, and that
 * cached copy, lacking the header, would taint the canvas.
 */
export function thumbnail(url: string): string {
  const small = url
    .replace(/\/t\/p\/w\d+\//, "/t/p/w92/")
    .replace(/\/t_cover_big\//, "/t_thumb/")
    .replace(/-[ML]\.jpg$/, "-S.jpg");
  return small !== url ? small : `${url}${url.includes("?") ? "&" : "?"}tint`;
}

function readTint(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = () => resolve(null);

    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(image, 0, 0, 16, 16);
        resolve(dominant(ctx.getImageData(0, 0, 16, 16).data));
      } catch {
        resolve(null);
      }
    };

    image.src = thumbnail(url);
  });
}

/** The mean hue of the most colourful pixels, at a fixed saturation and lightness. */
export function dominant(pixels: Uint8ClampedArray): string | null {
  let x = 0;
  let y = 0;
  let weight = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const [h, s, l] = hsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    // Greys and near-blacks say nothing of the poster's colour.
    const w = s * (1 - Math.abs(l - 0.5) * 2);
    if (w < 0.08) continue;
    x += Math.cos((h * Math.PI) / 180) * w;
    y += Math.sin((h * Math.PI) / 180) * w;
    weight += w;
  }

  if (weight === 0) return null;
  const hue = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return `hsl(${Math.round(hue)} 70% 60%)`;
}

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r
      ? ((g - b) / d + (g < b ? 6 : 0)) * 60
      : max === g
        ? ((b - r) / d + 2) * 60
        : ((r - g) / d + 4) * 60;
  return [h, s, l];
}

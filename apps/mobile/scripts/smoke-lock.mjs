// Fails unless the lock screen on show writes in the dark theme's text colour.
// Usage: node smoke-lock.mjs < <raw output of adb exec-out screencap>
import { buffer } from "node:stream/consumers";

const HEADER_BYTES = 16;
const DARK_THEME_TEXT = 0xececea; // values-night/widget_colors.xml, widget_fg
const MIN_PIXELS = 20;

const screen = await buffer(process.stdin);
let textPixels = 0;

for (let at = HEADER_BYTES; at + 4 <= screen.length; at += 4) {
  if (screen.readUIntBE(at, 3) === DARK_THEME_TEXT) textPixels++;
}

console.log(`${textPixels} pixels in the dark theme's text colour`);

if (textPixels < MIN_PIXELS) {
  throw new Error("The lock screen's text doesn't follow the app's dark theme");
}

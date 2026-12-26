export type Tone = "accent" | "success" | "warning" | "danger" | "neutral";

const LINE: Record<Tone, string> = {
  accent: "border-accent/40 text-accent",
  success: "border-success/40 text-success",
  warning: "border-warning/40 text-warning",
  danger: "border-danger/40 text-danger",
  neutral: "border-border text-dim",
};

const FILL: Record<Tone, string> = {
  accent: "bg-accent/10",
  success: "bg-success/10",
  warning: "bg-warning/10",
  danger: "bg-danger/10",
  neutral: "bg-surface-2",
};

/** Border, text and (unless outlined) background of a tinted badge or notice. */
export function toneClasses(tone: Tone, outline = false): string {
  return outline ? LINE[tone] : `${LINE[tone]} ${FILL[tone]}`;
}

/** The new interface's one shape for a word that qualifies what it sits beside, in its text's colour. */
export const TAG_V2 =
  "v2:rounded-[7px] v2:border-0 v2:bg-current/15 v2:px-2 v2:py-0.5 v2:font-sans v2:text-[0.8125rem] v2:leading-4.5 v2:font-semibold v2:tracking-normal v2:whitespace-nowrap v2:normal-case";

/**
 * What that shape is written in: pulled towards the page's ink, as the bare
 * colour falls short of AA on its own tint in light.
 */
export const TAG_TEXT_V2: Record<Tone, string> = {
  accent: "",
  success: "v2:text-[color-mix(in_srgb,var(--success)_75%,var(--fg))]",
  warning: "v2:text-[color-mix(in_srgb,var(--warning)_75%,var(--fg))]",
  danger: "v2:text-[color-mix(in_srgb,var(--danger)_75%,var(--fg))]",
  neutral: "v2:text-soft",
};

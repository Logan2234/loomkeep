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

/** The one shape of a word that qualifies what it sits beside, in its text's colour. */
export const TAG =
  "rounded-[7px] border-0 bg-current/15 px-2 py-0.5 font-sans text-[0.8125rem] leading-4.5 font-semibold tracking-normal whitespace-nowrap normal-case";

/**
 * What that shape is written in: pulled towards the page's ink, as the bare
 * colour falls short of AA on its own tint in light.
 */
export const TAG_TEXT: Record<Tone, string> = {
  accent: "text-accent",
  success: "text-[color-mix(in_srgb,var(--success)_75%,var(--fg))]",
  warning: "text-[color-mix(in_srgb,var(--warning)_75%,var(--fg))]",
  danger: "text-[color-mix(in_srgb,var(--danger)_75%,var(--fg))]",
  neutral: "text-soft",
};

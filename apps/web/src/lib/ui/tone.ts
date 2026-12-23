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

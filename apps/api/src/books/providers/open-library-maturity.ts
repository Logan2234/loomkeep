/**
 * Open Library carries no maturity rating, only crowd-sourced subjects: a
 * book is adult when one of them, accents folded, contains one of these.
 * Read from the subjects of erotic works on Open Library itself. Words like
 * "sex", "sexuality" or "adult" ("Fiction - Adult", "New adult") are left
 * out: they name far more books that aren't.
 */
const ADULT_SUBJECT_WORDS = [
  "erotic", // erotica, erotic fiction, erótica, erotico…
  "erotique",
  "erotism", // érotisme, erotismo
  "erotik",
  "pornograph",
  "bdsm",
  "sadomaso",
  "sexual dominance and submission",
  "bondage (sexual",
  "hentai",
];

// "Erotic art", "Erotic drawing": an art book is filed under these too, and
// alone they don't make a book adult.
const ART_SUBJECT = /\b(art|arts|drawing|drawings|painting|paintings)\b/;

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function isAdultBySubjects(
  subjects: readonly string[] | undefined,
): boolean {
  return (subjects ?? []).some((subject) => {
    const folded = fold(subject);
    return (
      !ART_SUBJECT.test(folded) &&
      ADULT_SUBJECT_WORDS.some((word) => folded.includes(word))
    );
  });
}

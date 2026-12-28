/** A titled part of a legal page, with the address its title carries. */
export interface Section {
  id: string;
  title: string;
}

/** What the sticky header hides at the top of the page, in pixels. */
const HEADER_PX = 130;

const slug = (title: string) =>
  title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The page's sections, each title given an address when it has none. */
export function contentsOf(root: HTMLElement): Section[] {
  return [...root.querySelectorAll<HTMLElement>("h2")].map((heading) => {
    const title = heading.textContent?.trim().replace(/\s+/g, " ") ?? "";
    heading.id ||= slug(title);
    return { id: heading.id, title };
  });
}

/** The section being read: the last one whose title went under the header. */
export function currentSection(sections: Section[]): string | null {
  const passed = sections.filter(
    ({ id }) =>
      (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <=
      HEADER_PX,
  );
  return (passed.at(-1) ?? sections[0])?.id ?? null;
}

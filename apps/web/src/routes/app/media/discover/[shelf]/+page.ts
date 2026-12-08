import { error } from "@sveltejs/kit";
import type { PageLoad } from "./$types";

const SHELVES = ["new", "popular", "cinema", "trending"] as const;
type Shelf = (typeof SHELVES)[number];

export const load: PageLoad = ({ params }) => {
  if (!SHELVES.includes(params.shelf as Shelf)) error(404);
  return { shelf: params.shelf as Shelf };
};

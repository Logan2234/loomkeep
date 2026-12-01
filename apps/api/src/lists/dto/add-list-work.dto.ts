import { IsString, Matches } from "class-validator";

/**
 * `POST /lists/:id/works`: a work by its page's path, cached when it isn't
 * yet — added to the list without the viewer tracking it.
 */
export class AddListWorkBody {
  /** A work page's path, e.g. `/app/games/11737`. */
  @IsString()
  @Matches(/^\/app\//)
  work!: string;
}

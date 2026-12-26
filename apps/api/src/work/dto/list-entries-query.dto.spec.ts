import { ValidationPipe } from "@nestjs/common";
import {
  GameEntriesQueryDto,
  GameStatusCountsQueryDto,
} from "../../games/dto/game-entries-query.dto";
import { parseListEntriesQuery } from "../entry-lifecycle.util";

// The options of main.ts: a param without a validator would be dropped.
const pipe = new ValidationPipe({ whitelist: true, transform: true });
const parse = (
  metatype: typeof GameEntriesQueryDto | typeof GameStatusCountsQueryDto,
  query: object,
) => pipe.transform(query, { type: "query", metatype });

describe("library list query", () => {
  it("reads a key given once like a repeated one", async () => {
    await expect(
      parse(GameEntriesQueryDto, { status: "PLAYING", platform: "PC" }),
    ).resolves.toEqual({ status: ["PLAYING"], platform: ["PC"] });
    await expect(
      parse(GameEntriesQueryDto, { status: ["PLAYING", "BACKLOG"] }),
    ).resolves.toEqual({ status: ["PLAYING", "BACKLOG"] });
  });

  it("keeps every param of the list, and only its own on the counts", async () => {
    const query = {
      q: "dune",
      favorite: "true",
      status: ["PLAYING"],
      sort: "added",
      order: "asc",
      page: "2",
      limit: "10",
      lang: "fr",
      loan: "LENT",
      ownership: ["NONE"],
      platform: ["PC"],
    };

    await expect(parse(GameEntriesQueryDto, query)).resolves.toEqual(query);
    await expect(parse(GameStatusCountsQueryDto, query)).resolves.toEqual({
      q: "dune",
      favorite: "true",
      lang: "fr",
      loan: "LENT",
      ownership: ["NONE"],
      platform: ["PC"],
    });
  });

  it("keeps the possession statuses it knows", async () => {
    const query = (await parse(GameEntriesQueryDto, {
      ownership: ["NONE", "BOGUS"],
    })) as GameEntriesQueryDto;

    expect(parseListEntriesQuery(query).ownership).toEqual(["NONE"]);
  });

  it("falls back on the defaults for an empty query", async () => {
    const query = (await parse(GameEntriesQueryDto, {})) as GameEntriesQueryDto;

    expect(parseListEntriesQuery(query)).toMatchObject({
      favorite: false,
      statuses: [],
      order: "desc",
      page: 1,
      loan: undefined,
    });
  });
});

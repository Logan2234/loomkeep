import { Transform } from "class-transformer";
import { IsOptional, IsString } from "class-validator";
import { toQueryArray } from "../../common/query-array.util";

/** A key given once arrives as a string, repeated as an array: always an array here. */
export const ToQueryArray = () =>
  Transform(({ value }: { value?: string | string[] }) => toQueryArray(value));

/**
 * What every library list takes, as strings: `parseListEntriesQuery` reads
 * them, falling back on the default for a value it doesn't know.
 */
export class ListEntriesQueryDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsString()
  favorite?: string;

  @IsOptional()
  @ToQueryArray()
  @IsString({ each: true })
  status?: string[];

  @IsOptional()
  @IsString()
  sort?: string;

  @IsOptional()
  @IsString()
  order?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  lang?: string;

  @IsOptional()
  @IsString()
  loan?: string;

  @IsOptional()
  @ToQueryArray()
  @IsString({ each: true })
  ownership?: string[];
}

/** What a total over the filtered entries, the pile, has no use for. */
export const PAGING_KEYS = ["sort", "order", "page", "limit"] as const;

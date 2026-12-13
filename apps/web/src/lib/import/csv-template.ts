/**
 * The template the CSV import page hands out: every column, one example row
 * per kind of work. Kept in step with the API's parser
 * (`apps/api/src/import/sources/csv/csv.parser.ts`) and the docs page.
 */
export const CSV_IMPORT_TEMPLATE = [
  "type,title,year,creator,imdb_id,tmdb_id,igdb_id,isbn,musicbrainz_id,status,rating,started_at,finished_at,private_note,review,list",
  "movie,Heat,1995,Michael Mann,tt0113277,,,,,completed,9,,2024-03-02,,,",
  "series,The Wire,2002,,,1438,,,,in_progress,,2025-01-10,,,,",
  "anime,Frieren,2023,,,,,,,planned,,,,,,",
  "game,Hades,2020,,,,113112,,,completed,8.5,,,,,",
  "book,Dune,1965,Frank Herbert,,,,9780441172719,,in_progress,,,,,,",
  "album,Kid A,2000,Radiohead,,,,,,completed,10,,,,,",
  "",
].join("\n");

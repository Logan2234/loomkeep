# Décisions d'architecture

Une décision structurante, son contexte et ce qu'elle implique. Chaque ADR
commence par sa décision ; un changement de décision met l'ADR à jour et le
dit dans sa date, l'historique reste dans git.

| ADR                                  | Décision                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [0001](0001-open-core-agpl.md)       | Open-core sous AGPL, premium dans `ee/` avec une clé de licence                                              |
| [0002](0002-one-api-process.md)      | Un seul processus API par instance                                                                           |
| [0003](0003-data-model.md)           | Le modèle de données : cache à la demande, tables par domaine, triggers, `WorkTarget`, règles de suppression |
| [0004](0004-api-structure.md)        | La structure de l'API : Prisma direct, couches, adaptateurs, événements d'entrée                             |
| [0005](0005-shared-and-contracts.md) | `packages/shared` et les contrats d'API (classes Nest)                                                       |
| [0006](0006-mobile-remote-shell.md)  | L'app Android est une coque qui charge l'instance                                                            |
| [0007](0007-anime-from-tmdb.md)      | L'anime vient de TMDB, plus d'AniList                                                                        |
| [0008](0008-local-music-catalog.md)  | Un catalogue MusicBrainz local en option, l'API en repli                                                     |
| [0009](0009-in-app-feature-flags.md) | Les feature flags dans Loomkeep, sans Unleash                                                                |

# Modèle de données

Une carte du schéma, pour s'y retrouver : où vit chaque groupe de tables, et
les liens qui le traversent. Le détail d'une table (ses champs, ses index, le
pourquoi d'un choix) est dans les commentaires du schéma, qui font foi ; les
décisions qui le structurent sont dans l'[ADR 0003](adr/0003-data-model.md).
Pour voir les tables et leurs relations en diagramme, n'importe quel client
Postgres le fait (pgAdmin, DBeaver).

## Un fichier par module propriétaire

Le schéma est découpé dans `apps/api/prisma/schema/` : un fichier par module
de l'API, qui seul écrit ses tables (`src/table-ownership.spec.ts`).
`schema.prisma` garde le générateur, la source de données et les enums que
plusieurs fichiers partagent.

| Groupe                     | Fichiers                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| Compte et identité         | `users`, `account`, `auth`, `api-keys`, `security`                                        |
| Catalogue et bibliothèques | `media`, `games`, `books`, `music`, `podcasts`, `work`                                    |
| Communauté                 | `social`, `reviews`, `comments`, `lists`, `chat`, `reports`                               |
| Plateforme                 | `notifications`, `gamification`, `entitlements`, `saved-views`, `session-timer`, `import` |
| Instance                   | `admin`, `instance-settings`, `jobs`, `quota`, `newsletter`                               |

## Ce que le schéma ne dit pas d'un coup d'œil

- **`User` est la racine** de presque tout : la suppression d'un compte suit
  ses relations (cascade, anonymisation ou transfert), et l'export de ses
  données doit toutes les couvrir (`src/account/data-export-coverage.spec.ts`).
- **Une table par domaine** pour le catalogue (`MediaItem`, `GameItem`,
  `BookItem`, `MusicItem`, `PodcastItem`) et la bibliothèque (`…Entry`), avec leurs tables
  filles : saisons, épisodes et visionnages pour les médias, parties et
  sessions pour les jeux, lectures et sessions pour les livres. `work.prisma`
  porte ce que les quatre premiers partagent (les prêts).
- **Le catalogue est un cache** : une œuvre n'existe en base que tant que
  quelqu'un la suit, et un rafraîchissement ne retire une saison ou un
  épisode abandonné par la source que si rien ne le vise.
- **Un anime est une série TMDB** classée animation japonaise, rangée en
  `SERIES` ou `ANIME`, jamais les deux ; `MediaExternalId` garde l'ancien id
  AniList d'un anime migré ([ADR 0007](adr/0007-anime-from-tmdb.md)).
- **Ce qui vise une œuvre passe par `WorkTarget`** : critiques, éléments de
  liste, commentaires, marqueurs de lecture, cartes de message et événements
  d'activité ont une clé étrangère composite vers elle. `Report` et
  `ModerationDecision` visent aussi des commentaires et des profils, sans clé
  étrangère.
- **Certaines colonnes sont tenues par des triggers**, jamais par l'app : les
  compteurs de progression des médias et les colonnes de `WorkTarget` et de
  `ActivityEvent` (`src/prisma/trigger-columns.spec.ts`).
- **`PushSubscription`** porte les abonnements Web Push et les jetons FCM de
  l'app Android (`platform`).

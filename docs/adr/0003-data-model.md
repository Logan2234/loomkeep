# ADR 0003 — Le modèle de données

- **Statut :** Acceptée
- **Date :** décisions prises entre l'origine du projet et le 30/11/2026,
  amendée le 04/12/2026 (§1, épisodes retirés par la source) et le 24/12/2026
  (podcasts, en accès anticipé)
- **Décideurs :** @Logan2234

## Décision

1. **Les catalogues sont un cache à la demande, pas un miroir.**
2. **Chaque domaine a ses tables.**
3. **Les compteurs de progression sont tenus par des triggers Postgres.**
4. **Ce qui vise une œuvre passe par la table pivot `WorkTarget`**, avec une
   vraie clé étrangère.
5. **Une suppression n'emporte que ce qui appartient à la ligne supprimée** :
   le travail d'un membre retient l'œuvre qu'il vise.

### 1. Cache à la demande

La recherche interroge le fournisseur en direct : TMDB (anime compris,
[ADR 0007](0007-anime-from-tmdb.md)), IGDB, Open Library, MusicBrainz,
Podcast Index. Une ligne `MediaItem`/`GameItem`/`BookItem`/`MusicItem`/
`PodcastItem` n'est créée que quand un
utilisateur suit l'œuvre, par le `upsertFromSource()` du domaine. Elle se
rafraîchit ensuite : TTL de 24 h (7 jours pour une série terminée), et un job
`refreshStale` toutes les 6 h dans chacun des domaines (la musique
depuis novembre 2026 : sans lui, une correction de MusicBrainz n'atteignait
jamais un album déjà suivi).

- Une instance reste petite et respecte les conditions des fournisseurs (pas
  de copie intégrale). Une œuvre suivie reste affichable quand le fournisseur
  est en panne ; la recherche, elle, en dépend.
- Un rafraîchissement retire une saison ou un épisode que la source ne liste
  plus, seulement si rien ne le vise (ni visionnage, ni ligne `WorkTarget`) :
  un visionnage, une critique ou un commentaire gardent leur cible, et
  l'épisode resté en trop compte encore. Une saison n'est retirée que si la
  source a envoyé toutes les siennes (`allSeasonsRead`), une saison envoyée
  vide garde ses épisodes : une lecture ratée n'est pas un retrait. Jusqu'au
  04/12/2026, rien n'était retiré, et un épisode annoncé puis abandonné
  bloquait la série sous 100 % (audit du 17/11, BUG-15).
- Les épisodes d'un podcast se lisent à la première ouverture de sa fiche.
  Podcast Index n'en donne que les 1 000 derniers : une lecture complète, une
  fois par semaine, retire ceux qu'il ne liste plus et que personne n'a
  écoutés, jamais ceux qui sont hors de sa portée. Entre deux, seuls les
  30 derniers jours sont relus. Un épisode sort sans prévenir : chaque heure,
  un appel groupé (20 podcasts) dit lesquels ont du nouveau, et seuls ceux-là
  sont relus ; un podcast sur lequel l'appel ne dit rien est relu seul, une
  fois par jour. Un podcast que plus personne ne suit n'est relu qu'à l'ouverture
  de sa fiche ou à son ajout, si sa copie a plus de 24 h.
- `QuotaTrackerService` compte chaque appel, et Admin alerte à l'approche
  d'une limite quotidienne.

### 2. Des tables par domaine

`MediaItem`/`MediaEntry`, `GameItem`/`GameEntry`, `BookItem`/`BookEntry`,
`MusicItem`/`MusicEntry`, `PodcastItem`/`PodcastEntry`, chacune avec ses statuts, ses champs et ses tables
filles (saisons et épisodes, sessions et parties, lectures…), plutôt qu'une
table `Item` et une table `Entry` polymorphes avec des champs optionnels.

- Chaque table garde des contraintes réelles : `NOT NULL`, enums de statut
  propres, clés étrangères vers ses filles.
- Ce que les domaines partagent s'écrit une fois dans `apps/api/src/work/`, et
  `work/domain-parity.spec.ts` vérifie chaque comportement que tous
  doivent avoir. Les modules qui lisent tous les domaines passent par leurs
  adaptateurs ([ADR 0004](0004-api-structure.md)).

### 3. Compteurs par trigger

`MediaEntry.watchedEpisodes` (épisodes réguliers distincts vus),
`MediaEntry.lastWatchedAt` et `MediaItem.episodeCount` sont recalculés par
des triggers `FOR EACH STATEMENT`, dans la transaction de l'écriture
(migration `20261019160000_materialized_library_progress`). Avant, chaque page
de la bibliothèque agrégeait `Season × Episode × EpisodeWatch`.

- Aucun chemin d'écriture ne peut les oublier : imports en `createMany`,
  `deleteMany`, suppressions en cascade, épisodes ajoutés par le catalogue.
  Une saison supprimée recompte sa série par son propre trigger
  (`season_delete_sync_episode_count`) : celui des épisodes, emportés en
  cascade, ne retrouve plus leur saison.
- Non couverts, parce que l'app ne les fait pas : déplacer un épisode d'une
  saison à l'autre, renuméroter une saison, changer l'épisode ou le compte
  d'un visionnage. Un script qui en aurait besoin ajoute d'abord le trigger.
- Le trigger recompte depuis les lignes : deux écritures simultanées ne se
  marchent pas dessus.
- L'app ne les écrit jamais (`src/prisma/trigger-columns.spec.ts`, et un
  commentaire `///` sur chaque champ du schéma).

Les podcasts n'ont pas de compteur : leur retard (épisodes sortis depuis le
début du suivi ou sa reprise, non écoutés) dépend de l'entrée et ne se trie pas, donc
`podcast-backlog.queries.ts` le compte pour les seules entrées affichées.

### 4. `WorkTarget` pour les cibles d'œuvre

Une critique, un élément de liste, un commentaire, un marqueur de lecture, une
carte de message et un événement d'activité visent une œuvre, une saison ou
un épisode par `targetType`/`targetId`. Ces deux colonnes deviennent une clé
étrangère composite vers `WorkTarget`, dont la clé est ce même couple et qui a
une colonne par type (`mediaItemId`, `seasonId`, `episodeId`, `gameItemId`,
`bookItemId`, `musicItemId`, `podcastItemId`), chacune clé étrangère vers son catalogue.
`WorkTarget_columns_check` impose que seule la colonne du type soit remplie et
qu'elle répète `targetId`.

- Un trigger `BEFORE INSERT` (`work_target_ensure`) ajoute la ligne pivot à la
  première référence : aucun chemin d'écriture ne peut l'oublier, et une cible
  qui n'existe pas échoue sur la clé étrangère. L'app n'écrit jamais
  `WorkTarget`.
- `ActivityEvent` vise une œuvre ou une liste dans un `targetType` texte : le
  trigger `activity_event_targets` remplit `workType` ou `listId`, chacun avec
  sa clé étrangère.
- Les colonnes de `WorkTarget` ne sont pas `GENERATED` : Prisma lirait
  l'expression comme une valeur par défaut et voudrait la retirer à chaque
  `migrate dev`. Le `CHECK` donne la même garantie.
- Un nouveau domaine ajoute une colonne et sa clé étrangère à `WorkTarget` et
  une ligne au `CHECK`, rien dans les tables qui visent une œuvre.

| Table                           | À la suppression de l'œuvre                                                       |
| ------------------------------- | --------------------------------------------------------------------------------- |
| `Review`, `ListItem`, `Comment` | `Restrict` : le contenu des membres retient l'œuvre, il ne se perd pas en silence |
| `CommentThreadRead`             | `Cascade` : un marqueur de lecture n'a pas de sens sans sa discussion             |
| `ActivityEvent`                 | `Cascade`, comme à la suppression de sa liste                                     |
| `MessageEmbed`                  | `SetNull` : la carte garde son instantané, sans lien ; un message ne change pas   |

`WorkTarget` suit son catalogue en `Cascade`, et le `Restrict` des critiques
bloque quand même la suppression (voir 5 pour la purge du cache).

`Report` et `ModerationDecision` gardent `targetType`/`targetId` **sans** clé
étrangère : leurs cibles sont des commentaires, des critiques, des profils.
Postgres ne garantit donc pas qu'elles existent ; supprimer ce qu'ils visent
doit les traiter.

### 5. Ce qu'une suppression emporte

Chaque relation choisit son `onDelete` d'après ce que la ligne fille
représente (audit des règles de suppression du 30/11/2026) :

| La ligne fille est…                                 | Règle                     | Exemples                                                                                                                               |
| --------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| une donnée du compte                                | `Cascade` depuis `User`   | entrées, visionnages, XP, notifications, sessions de connexion                                                                         |
| écrite par un membre, lue ou complétée par d'autres | `SetNull` sur l'auteur    | `Review.userId`, `Comment.authorId`, `Message.authorId`, `ListItem.addedById`                                                          |
| le travail d'un membre sur une œuvre                | `Restrict` vers l'œuvre   | `MediaEntry`, `GameEntry`, `BookEntry`, `MusicEntry`, `PodcastEntry`, `EpisodeWatch`, `PodcastListen`, `Review`, `ListItem`, `Comment` |
| une réponse                                         | `Restrict` vers le parent | `Comment.parentId` : un commentaire est vidé, jamais supprimé                                                                          |
| un détail de sa ligne mère                          | `Cascade`                 | saisons et épisodes, traductions, sessions d'une entrée, votes d'une critique, pièces d'un message                                     |
| une trace qui survit sans son lien                  | `SetNull`                 | `SecurityEvent`, `ImportRun`, `Report`, `ModerationDecision`, `MessageEmbed`                                                           |

- Seule la purge du cache (Admin › Cache) supprime une œuvre. Elle saute
  celles qu'une entrée, un contenu (sur l'œuvre, une saison ou un épisode) ou
  un visionnage retient, et son `DELETE` répète la condition : une œuvre
  suivie ou commentée pendant la purge reste, au lieu de faire échouer le lot.
- Une suppression à la main échoue tant qu'un membre tient à l'œuvre, au lieu
  d'emporter les bibliothèques de tous (`Cascade` jusqu'au 30/11/2026).
- Un compte ne supprime jamais une œuvre : ses entrées partent avec lui, le
  catalogue reste.
- Sans clé étrangère, volontairement : `Report` et `ModerationDecision`
  (ci-dessus), `XpEntry` et `ActivityEvent.sourceType`/`sourceId`
  (réconciliés par leurs services), `MessageCommand.reviewId`/`listId` (le
  message dit ce qu'il portait une fois la cible partie), `MediaItem.sagaKey`
  et `GameItem.sagaKey` (écrites avant que la saga soit synchronisée).

## Contexte

Avant `WorkTarget` (audit d'architecture du 26/11/2026, API-06), ces tables
n'avaient aucune clé étrangère : un `targetId` faux ou une œuvre purgée
laissait des orphelins que rien ne signalait. La purge du cache ne vérifiait
pas les listes, et une liste supprimée laissait son activité dans les fils
(22 événements sur l'instance hébergée). Une clé étrangère par type dans
chaque table aurait coûté six colonnes et un `CHECK` par table, plus une
colonne dans chacune par nouveau domaine.

## À revoir si

- les signalements doivent survivre à leur cible ou y être liés : ils
  justifieraient leur propre table pivot ;
- une œuvre doit pouvoir disparaître alors que des membres la suivent (retrait
  chez le fournisseur) : il faudra un repointage, pas un retour au `Cascade`.

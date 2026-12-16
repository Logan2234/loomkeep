# ADR 0008 — Un catalogue MusicBrainz local, en option

**Statut :** Acceptée — 16/12/2026.

## Contexte

La musique lit MusicBrainz par son API : une requête par seconde pour toute
l'instance, chaque recherche et chaque fiche album passant par le réseau.
MetaBrainz publie deux fois par semaine un export complet de sa base
(data.metabrainz.org). Son cœur (`mbdump.tar.bz2`) est sous CC0 ; le dump
dérivé (`mbdump-derived`, avec les notes, les tags et les annotations) est
sous licence non commerciale.

Mesuré le 16/12/2026 sur l'export du 15/12 (MUS-10), index compris :

- **le noyau** (4,7 M albums, leurs types, les artistes, leurs crédits et les
  liens d'albums) pèse environ 3,9 Go ;
- **les pistes** (éditions, supports, pistes, enregistrements) pèsent 21 Go
  de plus, hors de portée du VPS (environ 10 Go libres) ;
- le miroir complet demande 100 à 250 Go.

## Décision

**L'instance lit d'abord un catalogue MusicBrainz local, et retombe sur
l'API MusicBrainz quand il manque ou ne connaît pas l'album.**

- **Un plus, pas un prérequis.** L'instance hébergée l'active ; un
  auto-hébergeur l'active s'il le veut, en suivant la documentation
  d'auto-hébergement (« Catalogue keys »). Sans
  lui, rien ne change : l'API en direct, puis le cache.
- **Une base à part.** Le catalogue vit dans une base `musicbrainz`, dans le
  même serveur Postgres que `loomkeep`. Les deux sauvegardes (`BackupService`
  et `backup-offsite.sh`) ne copient que `loomkeep` : elles n'emportent pas
  4 Go qu'un import refait, une restauration ne l'écrase pas, et Prisma ne le
  voit pas. L'API la lit en SQL direct avec `pg`, que
  `@prisma/adapter-pg` installe déjà et qu'`apps/api` déclare, à l'adresse `MUSICBRAINZ_DATABASE_URL`, par défaut
  celle de `DATABASE_URL` avec la base `musicbrainz`.
- **Le cœur CC0 seulement.** On ne télécharge jamais `mbdump-derived`. On
  garde `release_group` et ses types, `artist` et ses types, `artist_credit`
  et `artist_credit_name`, `link`, `link_type`, `l_release_group_url`, de
  `l_artist_url` les seuls liens Wikidata (photo et introduction de la page
  artiste, MUS-31), et de `url` les seules adresses liées à un album ou à un
  de ces liens ; de chaque table, les seules colonnes lues. La date de première sortie
  d'un album (que MusicBrainz ne publie que dans le dump dérivé) se calcule à
  l'import depuis les éditions (`release`, `release_country`,
  `release_unknown_country`) et reste en colonne de `release_group` ; les
  tables d'éditions, elles, sont supprimées une fois le calcul fait.
- **Les pistes restent en direct.** Elles se lisent par l'API au premier
  affichage, puis par le cache de `MusicItemService`. Pochettes : Cover Art
  Archive en direct, comme aujourd'hui.
- **Repli album par album.** Ce qui manque en local (sorti depuis le dernier
  import, ou les pistes) se demande à l'API, l'instance hébergée comprise.
  Pendant un import, la base est marquée « en cours » et l'API fait comme si
  elle n'existait pas.
- **Un import par semaine, lancé par l'hôte.** Un service compose à usage
  unique (`musicbrainz-import`, profil `musicbrainz`) tourne sur l'image
  Postgres avec curl et bzip2. Il télécharge le dernier export, n'en
  extrait que les tables retenues, vide puis recharge la base et
  recalcule les index. Le cron de l'hôte le lance
  (`docker compose run --rm musicbrainz-import`) : l'hôte n'a besoin que de
  Docker, et l'horaire reste dans un crontab visible. L'archive est effacée
  à la fin. Vider puis recharger limite le pic de disque à une copie, plus
  l'archive et les éditions le temps du calcul des dates (environ 1,5 Go),
  au prix d'une demi-heure de repli sur l'API.
- **Les tâches de l'hôte se voient dans l'admin.** L'import et la sauvegarde
  hors site écrivent chacun une ligne `JobRun` dans `loomkeep` à la fin
  (clés `music.catalogImport` et `backup.offsite`). `/admin/jobs` montre ces
  tâches à part : configurée ou non (au moins un passage), dernier passage
  et son statut. Une alerte admin « à traiter » apparaît quand l'import date
  de plus de deux semaines.

## Conséquences

- L'instance hébergée ne demande plus à MusicBrainz que les pistes, les
  albums de la semaine et ce que le catalogue local ignore.
- Les albums trouvés en local deviennent des fiches `MusicItem` par
  `upsertFromSource()`, comme ceux de l'API (ADR 0003) : la base
  `musicbrainz` n'est qu'une source.
- Un catalogue local qui ne garde que le noyau ne sait pas tout : label et
  liste des pistes restent des appels en direct (MUS-14).
- Les genres viennent aujourd'hui des tags, sous licence non commerciale :
  leur sort se tranche à part (MUS-15).
- La recherche locale (MUS-13) a besoin de l'extension `pg_trgm` et de la
  fonction d'accents de MusicBrainz dans la base `musicbrainz`.

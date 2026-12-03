# ADR 0007 — L'anime vient de TMDB

**Statut :** Acceptée — 18/11/2026, consignée le 01/12/2026 avec la PR qui
l'applique.

## Contexte

L'anime venait d'AniList, seul catalogue sans clé du domaine média. Trois
problèmes :

- **Les conditions d'AniList** (règle 5) interdisent d'utiliser son API pour
  un service qui concurrence AniList, données des utilisateurs comprises : un
  tracker comme Loomkeep, a fortiori avec une offre payante, en est un.
- **Le débit** : AniList limite à environ 30 requêtes par minute et par IP ;
  une instance qui parcourt une franchise ou importe une liste enchaîne les 429.
- **Les doublons** : AniList fait une fiche par saison (« cour »), TMDB une
  fiche par série. Un même animé suivi des deux côtés faisait deux œuvres,
  et une série suivie saison par saison, autant d'entrées.

MyAnimeList, Kitsu et Simkl posent les mêmes limites (autorisation écrite
pour tout revenu, ou clauses voisines) ; les jeux de correspondances
(Anime-Lists, Fribb) n'ont pas de licence, manami est sous ODbL.

## Décision

**TMDB est le seul catalogue du domaine média, anime compris.**

- Un animé est une série ou un film TMDB que TMDB classe en animation
  japonaise : genre 16 (Animation) et langue d'origine `ja` ou pays `JP`
  (`isTmdbAnime`, la règle de Trakt). Il garde le type `ANIME`.
- Une fiche TMDB est `SERIES` ou `ANIME`, jamais les deux : on la cherche
  sous les deux types (`storedTypesFor()`) et elle change de type en place
  quand TMDB la reclasse.
- Un film d'animation japonais reste un `MOVIE` : la recherche « Anime » le
  montre, la bibliothèque le range avec les films.
- Les sagas ne concernent plus que les films (les collections TMDB).
- L'import MyAnimeList rapproche par titre exact ; l'import AniList revient
  plus tard, depuis l'export RGPD d'AniList, sans son API.

Les œuvres déjà sur AniList sont passées sur TMDB le 03/12/2026, par un
service lancé une fois à la main (#629) : il ne plaçait une œuvre que sûr de
lui (titre, épisode TMDB diffusé le jour du début de l'œuvre, puis chaque
épisode vu daté à deux jours près), le reste réglé à la main. 120 œuvres sur
122 ont migré ; les deux absentes de TMDB ont été supprimées, avec le
service. Un animé migré garde son id AniList, par lequel un lien anilist.co
l'ouvre encore.

## Conséquences

- Les OVA, ONA et spéciaux qu'AniList listait à part n'existent que si TMDB
  les range en saison 0 ou en film ; sinon ils ne se suivent plus.
- Les heures de diffusion exactes et les liens Crunchyroll d'AniList
  disparaissent : TMDB date un épisode au jour.
- TMDB demande un accord commercial pour une offre payante, et limite le
  cache à six mois : c'est déjà le cas des séries et des films.
- Les champs propres à AniList (format, saison de diffusion, studios, tags,
  liens, œuvres liées, liens de streaming par épisode) sont partis avec elle.

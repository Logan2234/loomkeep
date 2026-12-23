# Audit de refactoring — monorepo Loomkeep

> Audit en lecture seule du 22 décembre 2026, sur le commit `ca0ee2f` (v1.17.0). Il remplace l'[audit d'octobre](archive/audit-refacto.md), archivé.
>
> **Depuis** : `main` est passé à `85e4edd` (#872, #873) pendant l'audit. Les trois P0 y sont toujours présents, revérifiés. Les actions groupées y avancent par lots de 100, avec un bouton « Arrêter » : cela limite les dégâts de BG-01 sans le corriger. Les numéros de ligne restent ceux de `ca0ee2f` et ont bougé dans les fichiers touchés par ces deux PR (`LibraryBrowser.svelte`, `mail.service.ts`, `auth.service.ts`, les quatre `*-library.service.ts`…).
>
> **Méthode** : détection mécanique (Knip, jscpd, longueur des fonctions, usage des exports), puis lecture du code. Chaque constat a été relu dans le code ; pour les longues listes de sites et les plages de découpe, les bornes citées ont été contrôlées, pas chaque ligne entre elles. Rien n'a été exécuté : les 🐛 sont établis **à la lecture**, pas reproduits. Selon le CLAUDE.md, chacun demande un test rouge avant correction.
>
> **Chemins** : `A/` = `apps/api/src/`, `W/` = `apps/web/src/`, `L/` = `apps/web/src/lib/`, `R/` = `apps/web/src/routes/app/`, `P/` = `packages/shared/src/`.
>
> **Priorités** : P0 à corriger maintenant, P1 prochaines PR, P2 quand on touche la zone, P3 facultatif. **Effort** : S moins d'une demi-journée, M un à deux jours, L davantage. Les gains en lignes sont des estimations.

## 1. Résumé exécutif

- **La base est saine.** Aucun `any`, aucun `@ts-ignore`, aucun export mort selon Knip, 0,45 % de code copié mot pour mot. Les règles d'architecture sont testées. Il n'y a pas de grand chantier à ouvrir.
- **Le vrai coût, ce sont les règles écrites plusieurs fois, dont une copie a dérivé.** Sur 166 pistes, 57 sont des défauts présents aujourd'hui, nés de cette façon pour la plupart.
- **Trois sont à corriger sans attendre.** « Tout sélectionner » sous le filtre de prêt peut supprimer toute la bibliothèque (BG-01). L'inscription est bloquée sur une instance sans CGU (BG-02). Un commentaire marqué spoiler part en clair dans les notifications (BG-03).
- **Des chiffres sont faux** : séries finies comptées « à voir » (BG-07), jeux importés absents du bilan (BG-08), progression d'un livre différente selon l'écran (SH-02).
- **Partage front/back** : un seul gros gisement, les chemins `/app/…`, écrits à la main sur environ 90 sites (SH-01). Dans l'autre sens, 114 exports de `packages/shared` ne servent qu'à une app (SH-14).
- **Plus gros gains en lignes** : résumé d'une œuvre à partir de sa cible, 7 versions, environ 500 lignes (RB-01) ; panneaux de recherche, environ 400 (RF-01) ; coquille des fiches, environ 300 (RF-07).
- **Découper les gros fichiers** (24 dépassent 1 000 lignes) vient après : ces PR deviennent plus petites une fois les doublons retirés.

## 2. Cartographie

```
loomkeep/                 pnpm 12, Node ≥ 26, TypeScript, six package.json au même numéro
├── apps/api              NestJS 12, Fastify, Prisma 7, PostgreSQL (CommonJS)
│   ├── src/              ~50 modules, 1 012 fichiers, ≈ 112 700 lignes hors tests
│   │   ├── <module>/     contrôleur, service, dto/, *.mapper.ts, *.queries.ts, *.util.ts
│   │   ├── common/       n'importe aucun module (vérifié par un test)
│   │   ├── work/         ce que les quatre domaines partagent (entrées, actions groupées)
│   │   └── ee/           premium, jamais importé par le cœur
│   └── prisma/schema/    29 fichiers de schéma
├── apps/web              SvelteKit 3, Svelte 5, TanStack Query, Tailwind 4, Paraglide (ESM)
│   ├── src/lib/<domaine> ~45 dossiers ; api/ (client typé par OpenAPI), ui/, constants/
│   └── src/routes/       site public et /app ; 534 composants ≈ 94 300 l., 327 .ts ≈ 29 000 l.
├── apps/docs             Astro Starlight, Scalar
├── apps/mobile           coquille Capacitor Android
└── packages/shared       /contracts /enums /rules /catalog — 63 fichiers, ≈ 3 800 lignes
```

- **Tests** : 344 fichiers côté API (≈ 73 800 l.), 392 côté web (≈ 39 700 l.), plus 49 fichiers de bout en bout.
- **Exports de `packages/shared`** : 336, dont 210 lus par les deux apps, 97 par l'API seule, 17 par le web seul. Le reste sert à la documentation ou aux tests ; 6 ne sont importés nulle part ailleurs dans le dépôt.
- **Plus gros fichiers** : `chat.service.ts` 1 752 l., `igdb.provider.ts` 1 530, `UserAccount.svelte` 1 506, `auth.service.ts` 1 470, `LibraryBrowser.svelte` 1 467, `review.service.ts` 1 391, `list.service.ts` 1 368.
- **Plus longue fonction** : `buildExport`, 717 lignes (`A/account/data-export.service.ts:28-744`).
- **Décisions que ce rapport respecte** : pas de couche repository (services vers Prisma) ; pas de DTO dans `packages/shared`, le web est typé par l'OpenAPI ; pas de classe de base générique entre domaines ; `common/` sans dépendance ; dossiers par domaine dans le web.

## 3. Tableau récapitulatif

166 pistes : 3 en P0, 27 en P1, 76 en P2, 60 en P3.

✅ : fait dans la même PR que ce rapport.

| ID    | Axe | Titre                                                                             | Impact | Effort | Risque | Priorité | Lot |
| ----- | --- | --------------------------------------------------------------------------------- | ------ | ------ | ------ | -------- | --- |
| BG-01 | 5   | 🐛 « Tout sélectionner » sous le filtre de prêt agit sur toute la bibliothèque    | fort   | S      | faible | P0       | L01 |
| BG-02 | 5   | 🐛 Inscription impossible sur une instance sans CGU ni politique                  | fort   | S      | faible | P0       | L02 |
| BG-03 | 5   | 🐛 Un commentaire marqué spoiler part en clair dans les notifications             | fort   | S      | faible | P0       | L03 |
| BG-04 | 5   | 🐛 Formulaires qui échouent sans rien dire                                        | fort   | S      | faible | P1       | L07 |
| BG-05 | 5   | 🐛 Actions dont l'échec n'est affiché nulle part                                  | moyen  | M      | faible | P1       | L07 |
| BG-06 | 5   | 🐛 Désinscription de la newsletter rejouée au retour sur l'onglet                 | moyen  | S      | faible | P1       | L08 |
| BG-07 | 5   | 🐛 Statut d'une série lu tel que stocké, donc faux                                | fort   | S      | moyen  | P1       | L04 |
| BG-08 | 5   | 🐛 Jeux terminés importés sans partie terminée                                    | fort   | S      | moyen  | P1       | L05 |
| BG-09 | 5   | 🐛 Relectures importées toutes datées du même jour                                | fort   | S      | faible | P1       | L05 |
| BG-10 | 5   | 🐛 Une œuvre non sortie interrompt un lot ou compte comme échec                   | fort   | S      | faible | P1       | L05 |
| BG-11 | 5   | 🐛 Écrans périmés après une écriture                                              | fort   | M      | faible | P1       | L08 |
| BG-12 | 5   | 🐛 Deux formes de données sous la même clé de cache                               | fort   | S      | faible | P1       | L08 |
| BG-13 | 5   | 🐛 Deux façons d'enregistrer une note, dont une sans verrou                       | fort   | M      | moyen  | P1       | L13 |
| BG-14 | 5   | 🐛 Pseudo sensible à la casse sur certaines routes                                | moyen  | S      | faible | P1       | L10 |
| BG-19 | 5   | 🐛 « En pause » absent hors de la vue en cartes                                   | moyen  | S      | faible | P1       | L08 |
| BG-20 | 5   | 🐛 Widget « vue enregistrée » : trois filtres ignorés                             | moyen  | S      | faible | P1       | L08 |
| SH-01 | 1   | ✅ Un seul constructeur de chemins `/app/…` pour les œuvres, profils et listes    | fort   | M      | moyen  | P1       | L10 |
| SH-02 | 1   | 🐛 Une seule règle pour la progression d'un livre                                 | fort   | M      | moyen  | P1       | L11 |
| SH-03 | 1   | 🐛 Une règle de pseudo commune, et des liens de profil encodés                    | fort   | M      | moyen  | P1       | L10 |
| SH-04 | 1   | 🐛 Limites de saisie appliquées par l'API mais ignorées du web                    | moyen  | S      | faible | P1       | L12 |
| SH-13 | 1   | 🐛 Reconnaissance du navigateur : deux tables, et Chrome iOS pris pour Safari     | moyen  | S      | moyen  | P1       | L18 |
| HL-01 | 2   | 🐛 Recherche insensible aux accents : 8 copies web, au moins 8 oublis             | moyen  | S      | faible | P1       | L16 |
| HL-02 | 2   | 🐛 Jours locaux et jours UTC mélangés dans le web                                 | moyen  | S      | faible | P1       | L15 |
| HL-03 | 2   | 🐛 Mois et jours décalés à l'ouest de Greenwich                                   | moyen  | S      | faible | P1       | L15 |
| HL-08 | 2   | 🐛 Filtres d'énumération passés à Prisma sans contrôle                            | moyen  | S      | faible | P1       | L14 |
| CT-02 | 3   | Seuils d'XP recopiés à côté de la règle                                           | fort   | S      | faible | P1       | L09 |
| CT-10 | 3   | Textes français en dur                                                            | moyen  | S      | faible | P1       | L30 |
| RF-01 | 5   | Quatre panneaux de recherche presque identiques                                   | fort   | M      | moyen  | P1       | L25 |
| RB-01 | 5   | ✅ Résumé d'une œuvre à partir de sa cible : sept versions                        | fort   | M      | moyen  | P1       | L17 |
| RT-01 | 5   | Renvois vers des ADR qui n'existent plus sous ce numéro                           | moyen  | S      | faible | P1       | L23 |
| BG-15 | 5   | 🐛 Admin : le filtre « inactifs » écrasé par la plage d'activité                  | moyen  | S      | faible | P2       | L14 |
| BG-16 | 5   | 🐛 Panne de TMDB présentée comme « titre introuvable »                            | moyen  | S      | faible | P2       | L05 |
| BG-17 | 5   | 🐛 Bonus « déjà dans ma bibliothèque » jamais appliqué à la recherche             | moyen  | S      | faible | P2       | L16 |
| BG-18 | 5   | 🐛 Page studio : animes sans statut personnel                                     | moyen  | S      | faible | P2       | L34 |
| BG-21 | 5   | 🐛 Chargement ou erreur pris pour un état réel                                    | moyen  | S      | faible | P2       | L07 |
| BG-22 | 5   | 🐛 Santé des services : trois définitions                                         | moyen  | S      | faible | P2       | L27 |
| BG-23 | 5   | 🐛 Rouvrir un livre ou un jeu laisse sa date de fin                               | moyen  | S      | moyen  | P2       | L19 |
| BG-24 | 5   | 🐛 Temps de lecture du mois tronqué                                               | moyen  | S      | faible | P2       | L11 |
| BG-25 | 5   | 🐛 Calendrier : les séries restent quand le domaine est désactivé                 | moyen  | S      | faible | P2       | L34 |
| BG-26 | 5   | 🐛 « Mon année » et les statistiques ne comptent pas pareil                       | moyen  | M      | moyen  | P2       | L34 |
| BG-27 | 5   | 🐛 Mobile : « Terminé » proposé pour une œuvre non sortie                         | moyen  | S      | faible | P2       | L29 |
| BG-28 | 5   | 🐛 `/spoiler` accepté puis ignoré sur un album                                    | moyen  | S      | faible | P2       | L28 |
| BG-32 | 5   | 🐛 Langue italienne non détectée à l'inscription                                  | faible | S      | faible | P2       | L18 |
| BG-38 | 5   | 🐛 Recherches récentes conservées d'un compte à l'autre                           | faible | S      | faible | P2       | L30 |
| BG-39 | 5   | 🐛 Paramètre d'année non contrôlé                                                 | moyen  | S      | faible | P2       | L14 |
| SH-05 | 1   | ✅ Échelle de note déclarée une fois                                              | moyen  | S      | faible | P2       | L09 |
| SH-06 | 1   | ✅ Listes de domaines et de types d'œuvre redéclarées                             | moyen  | S      | faible | P2       | L22 |
| SH-08 | 1   | Liens d'œuvres dans un message : plafonds et expressions régulières en double     | faible | S      | faible | P2       | L12 |
| SH-14 | 1   | Sortir de `packages/shared` ce qu'une seule app lit                               | moyen  | M      | faible | P2       | L22 |
| SH-15 | 1   | Cinq fichiers vides et des commentaires orphelins dans `contracts/`               | faible | S      | faible | P2       | L22 |
| HL-04 | 2   | 🐛 Durées, nombres et pourcentages formatés à la main                             | moyen  | M      | faible | P2       | L15 |
| HL-05 | 2   | 🐛 Pluriels choisis à la main, avec deux règles opposées                          | moyen  | M      | faible | P2       | L15 |
| HL-06 | 2   | 🐛 `reduced ? 0 : N` répété 342 fois, et oublié à 6 endroits                      | moyen  | M      | faible | P2       | L24 |
| HL-07 | 2   | 🐛 Trois lectures d'une plage de dates côté API                                   | moyen  | S      | faible | P2       | L14 |
| HL-09 | 2   | Cache borné réécrit à six endroits                                                | moyen  | S      | faible | P2       | L31 |
| HL-10 | 2   | Jeton signé HMAC écrit deux fois                                                  | moyen  | S      | moyen  | P2       | L20 |
| HL-11 | 2   | « Épisode diffusé » écrit douze fois                                              | moyen  | S      | faible | P2       | L19 |
| HL-12 | 2   | 🐛 Archives d'import : quatre boucles, et deux sources sans message d'erreur      | moyen  | S      | faible | P2       | L06 |
| HL-13 | 2   | Petits doublons des imports                                                       | moyen  | S      | faible | P2       | L06 |
| HL-14 | 2   | « Pas encore sorti » et tri des dates absentes                                    | faible | S      | faible | P2       | L05 |
| HL-15 | 2   | Petites briques répétées de l'API                                                 | moyen  | S      | faible | P2       | L21 |
| HL-16 | 2   | Pagination infinie : les mêmes options 22 fois                                    | moyen  | M      | faible | P2       | L24 |
| HL-19 | 2   | QR code, caméra, partage et copie                                                 | moyen  | S      | faible | P2       | L24 |
| HL-21 | 2   | Paramètres de liste recopiés entre « liste » et « pile »                          | moyen  | S      | faible | P2       | L24 |
| HL-22 | 2   | Trois bascules optimistes identiques                                              | moyen  | S      | faible | P2       | L24 |
| CT-01 | 3   | Un jour en millisecondes : 23 déclarations                                        | moyen  | S      | faible | P2       | L15 |
| CT-05 | 3   | Tables de libellés en double dans le web                                          | moyen  | S      | faible | P2       | L24 |
| CT-06 | 3   | Préfixes `dedupeKey` écrits ici, relus là                                         | moyen  | S      | moyen  | P2       | L33 |
| CT-08 | 3   | Énumérations relistées à la main côté admin                                       | faible | S      | faible | P2       | L14 |
| TY-01 | 4   | Types de lignes Prisma recopiés à la main                                         | moyen  | M      | faible | P2       | L31 |
| TY-04 | 4   | `toUpperCase() as MediaType` sans contrôle                                        | moyen  | S      | faible | P2       | L10 |
| TY-05 | 4   | Transtypages de l'ajout rapide et des pages d'index                               | moyen  | M      | faible | P2       | L29 |
| TY-06 | 4   | Champs communs des DTO d'entrée répétés par domaine                               | moyen  | M      | faible | P2       | L19 |
| RF-02 | 5   | Découper `LibraryBrowser.svelte` (1467 l.)                                        | fort   | L      | moyen  | P2       | L29 |
| RF-05 | 5   | Trois coques de messagerie et trois fenêtres de partage                           | moyen  | M      | faible | P2       | L28 |
| RF-07 | 5   | Coquille commune des fiches livre, jeu et album                                   | fort   | L      | moyen  | P2       | L26 |
| RF-08 | 5   | Rappel de sortie écrit trois fois                                                 | moyen  | M      | faible | P2       | L26 |
| RF-09 | 5   | `ActionBar` copie `WorkActionBar`                                                 | moyen  | M      | moyen  | P2       | L26 |
| RF-12 | 5   | « Erreur, réessayer » : plusieurs versions                                        | moyen  | S      | faible | P2       | L07 |
| RF-14 | 5   | Page des raccourcis : 23 lignes de balisage copiées                               | moyen  | S      | faible | P2       | L30 |
| RF-16 | 5   | 🐛 Filtres des listes admin réécrits sept fois                                    | fort   | M      | moyen  | P2       | L27 |
| RF-18 | 5   | Découper `EpisodesSection.svelte` (1036 l.)                                       | moyen  | M      | moyen  | P2       | L26 |
| RF-21 | 5   | Découper sécurité et connexion                                                    | moyen  | M      | moyen  | P2       | L30 |
| RF-24 | 5   | Pages franchise et studio                                                         | moyen  | S      | faible | P2       | L24 |
| RF-25 | 5   | Onglets et menus faits main, sans rôle                                            | moyen  | M      | faible | P2       | L32 |
| RF-26 | 5   | Fenêtre de distribution inatteignable                                             | moyen  | S      | faible | P2       | L23 |
| RF-29 | 5   | Composants doublés dans social et critiques                                       | faible | S      | faible | P2       | L24 |
| RF-30 | 5   | Phrases recollées par morceaux                                                    | moyen  | S      | faible | P2       | L30 |
| RF-31 | 5   | 🐛 Objectif de lecture chargé hors du cache                                       | moyen  | S      | faible | P2       | L08 |
| RB-02 | 5   | Publication des événements d'une entrée : quatre copies                           | moyen  | M      | faible | P2       | L19 |
| RB-03 | 5   | Listes de sagas : trois copies                                                    | moyen  | M      | faible | P2       | L19 |
| RB-04 | 5   | Notes, critiques et listes importées                                              | moyen  | M      | faible | P2       | L06 |
| RB-05 | 5   | Révocation de session réécrite                                                    | moyen  | M      | moyen  | P2       | L18 |
| RB-06 | 5   | Contrôle Premium et jetons d'adresse dans `ee/`                                   | moyen  | M      | faible | P2       | L20 |
| RB-07 | 5   | « Profil visible, sinon 404 » écrit cinq fois                                     | moyen  | S      | faible | P2       | L17 |
| RB-08 | 5   | Relations demandées une par une                                                   | moyen  | M      | moyen  | P2       | L17 |
| RB-09 | 5   | « Est-ce dans ma bibliothèque ? » trois fois                                      | moyen  | S      | faible | P2       | L17 |
| RB-10 | 5   | Modération dans un contrôleur                                                     | fort   | M      | moyen  | P2       | L21 |
| RB-12 | 5   | Vérification de jeton : HTTP et temps réel                                        | moyen  | S      | moyen  | P2       | L18 |
| RB-13 | 5   | Détection des sorties : jeux et albums jumeaux                                    | moyen  | M      | faible | P2       | L33 |
| RB-14 | 5   | Avancement d'une série : version unitaire et version groupée                      | moyen  | S      | faible | P2       | L19 |
| RB-15 | 5   | Dépendances entre couches invisibles au test                                      | moyen  | S      | faible | P2       | L19 |
| RB-17 | 5   | Découper `auth.service.ts` (1470 l.)                                              | fort   | L      | moyen  | P2       | L31 |
| RB-25 | 5   | Code mort et gardes sans objet dans l'API                                         | faible | S      | faible | P2       | L23 |
| RT-02 | 5   | Commentaires faux ou détachés de leur code                                        | faible | S      | faible | P2       | L23 |
| RT-03 | 5   | Compétences d'agent en double et divergentes                                      | faible | S      | faible | P2       | L23 |
| BG-29 | 5   | 🐛 403 au lieu de 404 pour la ressource d'un autre                                | faible | S      | faible | P3       | L19 |
| BG-30 | 5   | 🐛 Date future acceptée pour un revisionnage ou une réécoute                      | faible | S      | faible | P3       | L19 |
| BG-31 | 5   | 🐛 Deux incohérences de sources d'import                                          | faible | S      | faible | P3       | L05 |
| BG-33 | 5   | 🐛 Flux de calendrier : lignes pliées en caractères et non en octets              | faible | S      | faible | P3       | L20 |
| BG-34 | 5   | 🐛 Fuseau horaire invalide : silence ici, UTC ailleurs                            | faible | S      | faible | P3       | L33 |
| BG-35 | 5   | 🐛 Bloquer quelqu'un ne rafraîchit pas ses demandes d'ami                         | faible | S      | faible | P3       | L17 |
| BG-36 | 5   | 🐛 API publique : titres de saisons et d'épisodes non traduits                    | faible | S      | faible | P3       | L33 |
| BG-37 | 5   | 🐛 Album annoncé rafraîchi une fois par semaine au lieu de chaque jour            | faible | S      | faible | P3       | L34 |
| BG-40 | 5   | 🐛 Adresse e-mail : trois règles                                                  | faible | S      | faible | P3       | L12 |
| BG-41 | 5   | 🐛 XP reprise tout de suite pour les livres et jeux, la nuit pour films et albums | faible | S      | faible | P3       | L19 |
| BG-42 | 5   | 🐛 Une note de 0 compte comme 1 dans la répartition                               | faible | S      | faible | P3       | L13 |
| SH-07 | 1   | Contenu des événements temps réel non typé de bout en bout                        | faible | S      | faible | P3       | L22 |
| SH-09 | 1   | Statut de chaque domaine → phase (à faire, en cours, fini, abandonné)             | moyen  | M      | moyen  | P3       | L22 |
| SH-10 | 1   | Émotes d'activité                                                                 | faible | S      | faible | P3       | L22 |
| SH-11 | 1   | ✅ Adresses du projet (GitHub, documentation, contact)                            | faible | S      | faible | P3       | L22 |
| SH-12 | 1   | ✅ Contrôle de la majorité écrit deux fois                                        | faible | S      | faible | P3       | L22 |
| SH-16 | 1   | De la logique vit dans `contracts/`                                               | faible | S      | faible | P3       | L22 |
| HL-17 | 2   | `adminFilterHref` est un utilitaire d'URL générique mal nommé                     | faible | S      | faible | P3       | L24 |
| HL-18 | 2   | Micro-helpers web répétés                                                         | faible | S      | faible | P3       | L24 |
| HL-20 | 2   | Raccourcis clavier : détection du Mac en quatre exemplaires                       | faible | S      | faible | P3       | L30 |
| HL-23 | 2   | Appels sortants, version de l'app et « instance hébergée »                        | faible | S      | faible | P3       | L21 |
| CT-03 | 3   | Constantes des fournisseurs et des bibliothèques                                  | faible | S      | faible | P3       | L31 |
| CT-04 | 3   | Limites de débit de l'authentification écrites neuf fois                          | faible | S      | faible | P3       | L18 |
| CT-07 | 3   | Valeurs isolées recopiées                                                         | faible | S      | faible | P3       | L27 |
| CT-09 | 3   | Clés de stockage et tests d'appareil hors de leur table                           | faible | S      | faible | P3       | L24 |
| CT-11 | 3   | Adresses IMDb, Wikidata et crédits Wikipédia                                      | faible | S      | faible | P3       | L26 |
| TY-02 | 4   | Types d'export et d'API publique doublés par leurs DTO                            | moyen  | M      | faible | P3       | L31 |
| TY-03 | 4   | Unions écrites à la main dans le web                                              | faible | S      | faible | P3       | L24 |
| TY-07 | 4   | Paramètres de liste lus un par un dans les contrôleurs                            | moyen  | M      | faible | P3       | L19 |
| TY-08 | 4   | Deux `SessionDomain` pour deux notions                                            | faible | S      | faible | P3       | L24 |
| TY-09 | 4   | `ReportService.create` et ses sept paramètres positionnels                        | faible | S      | faible | P3       | L21 |
| RF-03 | 5   | Deux compositeurs de texte riche                                                  | moyen  | L      | moyen  | P3       | L28 |
| RF-04 | 5   | Alléger `CommentThread.svelte` (1036 l.)                                          | moyen  | M      | faible | P3       | L28 |
| RF-06 | 5   | Découper `ImportWizard.svelte` (945 l.)                                           | moyen  | M      | faible | P3       | L32 |
| RF-10 | 5   | Pages d'index des quatre domaines                                                 | moyen  | M      | moyen  | P3       | L29 |
| RF-11 | 5   | Garde de domaine recopiée                                                         | faible | S      | faible | P3       | L24 |
| RF-13 | 5   | Pastilles de couleur écrites en classes Tailwind                                  | moyen  | M      | faible | P3       | L24 |
| RF-15 | 5   | Page d'accueil publique V1 et V2                                                  | moyen  | S      | faible | P3       | L35 |
| RF-17 | 5   | Découper `UserAccount.svelte` (1506 l., le plus gros du web)                      | moyen  | L      | faible | P3       | L32 |
| RF-19 | 5   | Découper la page de recherche (1039 l.)                                           | moyen  | M      | faible | P3       | L32 |
| RF-20 | 5   | Découper signalements et cache admin                                              | moyen  | M      | faible | P3       | L27 |
| RF-22 | 5   | Formulaires d'authentification et de réglages                                     | moyen  | M      | faible | P3       | L30 |
| RF-23 | 5   | Cartes et tuiles du tableau de bord admin                                         | moyen  | S      | faible | P3       | L27 |
| RF-27 | 5   | Accueil et premiers pas                                                           | moyen  | M      | faible | P3       | L32 |
| RF-28 | 5   | Deux tables de navigation                                                         | moyen  | M      | faible | P3       | L32 |
| RB-11 | 5   | Autres contrôleurs admin qui parlent à la base                                    | moyen  | M      | faible | P3       | L21 |
| RB-16 | 5   | Conversions en DTO au bas des services                                            | faible | S      | faible | P3       | L31 |
| RB-18 | 5   | Découper `chat.service.ts` (1752 l., le plus gros de l'API)                       | moyen  | L      | faible | P3       | L31 |
| RB-19 | 5   | Découper les services sociaux                                                     | moyen  | L      | faible | P3       | L31 |
| RB-20 | 5   | Découper les bibliothèques                                                        | moyen  | L      | faible | P3       | L31 |
| RB-21 | 5   | Découper les fournisseurs                                                         | moyen  | L      | faible | P3       | L31 |
| RB-22 | 5   | Export du compte et sources d'import                                              | moyen  | L      | faible | P3       | L31 |
| RB-23 | 5   | Découper statistiques et accueil                                                  | moyen  | M      | faible | P3       | L31 |
| RB-24 | 5   | Branches jumelles dans la minuterie et le paquet de départ                        | faible | S      | faible | P3       | L19 |
| RB-26 | 5   | 25 méthodes `sendX` de même forme                                                 | moyen  | M      | faible | P3       | L33 |
| RB-27 | 5   | Rang d'un revisionnage ou d'une réécoute                                          | faible | S      | faible | P3       | L33 |
| RT-04 | 5   | Le barrel `lib/api/client.ts`                                                     | faible | M      | faible | P3       | L23 |
| RT-05 | 5   | Règle ESLint `no-unused-vars` de sévérité différente                              | faible | S      | faible | P3       | L23 |
| RT-06 | 5   | Motif redondant dans la configuration de Knip                                     | faible | S      | faible | P3       | L23 |
| RT-07 | 5   | Versions répétées des outils de test                                              | faible | S      | faible | P3       | L23 |

## 4. Détail par axe

### Axe 1 — Code partagé entre front et back (16 pistes)

#### SH-01 · Un seul constructeur de chemins `/app/…` pour les œuvres, profils et listes

_P1 · impact fort · effort M · risque moyen · lot L10_

> ✅ **Fait.** `workPath`, `parseWorkPath`, `profilePath` et `listPath` dans `packages/shared/src/rules/app-paths.ts`.

- **Constat** : Environ 90 sites écrivent ces chemins à la main (51 côté API, 42 côté web, hors tests). Côté API : `A/public-api/v1/v1.mapper.ts:49,70,93,116`, `A/admin/admin-cache.service.ts:149,156,163,170`, `A/stats/home-stats.service.ts:457-474`, `A/stats/stats.service.ts:214-221`, `A/social/activity.service.ts:657,675,693,711,727`, `A/reviews/review.service.ts:850-860` (identique à `A/lists/list.service.ts:1354-1364`), `A/search/work-search.service.ts:129-138`, `A/chat/chat-commands.service.ts:407,429,445`, `A/chat/work-thread.service.ts:348-356,466`, `A/home-screen-widgets/home-screen-widgets.service.ts:47,59,65,423,451,461`, `A/work/work-href.util.ts:37-55`, `A/work/entry-export.util.ts:19-27`. Côté web : `L/sagas/saga.ts:108,146,169,204`, `L/media/calendar-entry.ts:18-21`, `L/chat/work-search.ts:20,30,39,48`, `L/creators/creator-href.ts:46-51`, `L/home/widgets/SavedViewWidget.svelte:72,85,98,112`, `R/books/+page.svelte:89,244`, `R/games/+page.svelte:83,251`, `R/music/+page.svelte:77,234`. La lecture inverse (URL → œuvre) est elle aussi réécrite : `A/links/work-page.service.ts:23-24`, `A/chat/chat-commands.service.ts:69`, `A/chat/dto/chat-request.dto.ts:30-31`, `L/chat/work-search.ts:85-86`, `L/chat/work-library.ts:28-29`, `L/library/quick-add.ts:49-50`.
- **Proposition** : `packages/shared/src/rules/app-paths.ts` : `workPath(target)`, `profilePath(username)`, `listPath(id)`, `parseWorkPath(path)`. `work-href.util.ts` et `creator-href.ts` deviennent de simples appelants.
- **Bénéfice** : Renommer une route devient une modification à un endroit, contrôlée par le typage, au lieu du « grep before renaming » du CLAUDE.md. L'encodage et l'identifiant absent sont traités une fois.
- **Risques** : Des liens sont enregistrés en base (notifications, activité, messages) : le format produit doit rester identique. Ne pas y mettre les routes propres au web (réglages, admin). Migrer domaine par domaine.

```ts
// avant (×4 domaines, ×2 apps)
`/app/media/${item.type.toLowerCase()}/${item.sourceId}`;
// après
workPath({ domain: "MEDIA", type: item.type, sourceId: item.sourceId });
```

#### SH-02 · 🐛 Une seule règle pour la progression d'un livre

_P1 · impact fort · effort M · risque moyen · lot L11_

- **Constat** : L'avancement se calcule tantôt sur les pages de **l'édition choisie**, tantôt sur celles de **l'œuvre**. Édition d'abord : `A/public-api/v1/v1.mapper.ts:183`, `A/social/work-friends.service.ts:201`, `L/library/quick-add.ts:220`, `L/books/BookSessionDock.svelte:129,167-172`, `A/books/book-session.service.ts:643-645`. Œuvre seule : `R/books/+page.svelte:64-71`, `L/home/widgets/BooksReadingWidget.svelte:41-48`, `A/books/book-library.service.ts:172-174,195,438`, `A/notifications/paused-reminder.service.ts:284-289`, `A/stats/stats.service.ts:631,636-637,657`, `A/stats/pile.util.ts:54-60`. Le widget d'accueil n'est en plus pas borné : page 330 sur une œuvre de 300 pages affiche 110 %.
- **Proposition** : `packages/shared/src/rules/book-progress.ts` : `bookTotalPages({ referencePageCount, pageCount })` et `bookProgressPercent(currentPage, totalPages, finished)`, bornée de 0 à 100.
- **Bénéfice** : Même pourcentage sur la fiche, la grille, l'accueil, les statistiques et l'API publique.
- **Risques** : Les statistiques et la pile changent de valeur pour les comptes qui ont choisi une édition : à signaler dans le CHANGELOG. Le tri « progression » côté API doit suivre la même règle.

#### SH-03 · 🐛 Une règle de pseudo commune, et des liens de profil encodés

_P1 · impact fort · effort M · risque moyen · lot L10_

- **Constat** : `update-username.dto.ts` n'impose aucun jeu de caractères, alors que le champ de commentaire ne propose une mention que sur des lettres sans accent, chiffres et `_` (`L/comments/CommentComposer.svelte:172`) et que l'affichage n'en reconnaît que `[\w.-]` (`L/chat/chat-markdown.ts:44`). « élodie » ne peut donc pas être mentionnée, et « jean-luc » ne l'est qu'à moitié. Les liens `/app/u/…` ne sont pas encodés : `A/auth/auth.service.ts:317`, `A/social/follow.service.ts:313`, `A/reports/report.service.ts:641`, `L/share/share-profile.ts:5`, `L/social/ActivityItem.svelte:21,31`, `L/comments/CommentThread.svelte:769,792`, `R/leaderboard/+page.svelte:134`. Seul `L/profile/profile-preview.ts:8` encode.
- **Proposition** : `USERNAME_RE` dans `packages/shared/src/contracts/user.ts`, lu par le DTO, le formulaire et les mentions ; `profilePath()` de SH-01 pour les liens.
- **Bénéfice** : Mentions et liens fonctionnent pour tout pseudo accepté.
- **Risques** : Des pseudos existants peuvent ne pas respecter la règle : ne l'appliquer qu'aux nouveaux choix, ou élargir les mentions à `\p{L}\p166`. Décision D5.

#### SH-04 · 🐛 Limites de saisie appliquées par l'API mais ignorées du web

_P1 · impact moyen · effort S · risque faible · lot L12_

- **Constat** : Quatre cas où l'utilisateur ne découvre la limite qu'au refus. (1) Question de sondage : 200 caractères (`P/contracts/chat.ts:30`, `A/chat/dto/chat-request.dto.ts:77`), le web applique la limite d'un message (`L/chat/ChatComposer.svelte:127,989,1013`). (2) Mentions d'un commentaire : 5 au plus (`A/comments/dto/create-comment.dto.ts:42`, `A/comments/dto/update-comment.dto.ts:30`), inconnu de `L/comments/CommentComposer.svelte:227-233,259`. (3) Recherche : 2 à 100 caractères (`A/search/dto/work-search-query.dto.ts:11-13`, `A/search/dto/creator-search-query.dto.ts:12-13`), aucun `maxlength` web, et le minimum 2 est recopié dans `A/social/member.service.ts:13`, `L/search/work-search.svelte.ts:6`, `L/chat/ChatWorkPicker.svelte:32`. (4) Import : 24 Mio (`A/import/dto/analyze-import.dto.ts:8`), aucun contrôle dans `L/import/ImportWizard.svelte:228-275` ni message pour un 413 (`L/api/errors.ts:392-399`).
- **Proposition** : `COMMENT_MENTIONS_MAX` dans `contracts/comment.ts`, `SEARCH_QUERY_LENGTH = { min, max }` dans `contracts/search.ts` (fichier aujourd'hui vide), `IMPORT_FILE_MAX_BYTES` dans `contracts/import.ts` ; le web lit aussi `POLL_QUESTION_MAX_LENGTH`.
- **Bénéfice** : Les refus deviennent des limites visibles pendant la saisie.
- **Risques** : La limite d'import porte sur du base64 : comparer la taille encodée, pas celle du fichier.

#### SH-05 · Échelle de note déclarée une fois

_P2 · impact moyen · effort S · risque faible · lot L09_

> ✅ **Fait.** `RATING_MIN`, `RATING_MAX` et `@IsRating()`.

- **Constat** : `@Min(0) @Max(10)` est répété dans 9 DTO (dont `A/reviews/dto/upsert-review.dto.ts:21-22`, `A/games/dto/update-game-entry.dto.ts:30-31`, `A/games/dto/upsert-game-entry.dto.ts:29-30`, `A/books/dto/upsert-book-entry.dto.ts:33-34`, `A/music/dto/update-music-entry.dto.ts:28-29`) et en dur dans `L/reviews/RatingSlider.svelte:20,88,89` et `L/stats/SocialStatsSection.svelte:158,164`. `RATING_STEP` est déjà partagé.
- **Proposition** : `RATING_MIN` et `RATING_MAX` à côté de `RATING_STEP` ; décorateur `@IsRating()` dans `apps/api/src/common/`.
- **Bénéfice** : Une règle de validation au lieu de neuf ; pas, minimum et maximum au même endroit.
- **Risques** : Vérifier que l'OpenAPI généré reste identique (`pnpm generate`).

#### SH-06 · Listes de domaines et de types d'œuvre redéclarées

_P2 · impact moyen · effort S · risque faible · lot L22_

> ✅ **Fait.** `WORK_DOMAINS` dans le catalogue ; `SAGA_DOMAINS` et `LIST_ITEM_TARGET_TYPES` à côté de leur type, dans les contrats ; `REVIEW_TARGET_DOMAIN`, déjà partagé, sert de `TARGET_DOMAIN`.

- **Constat** : La même liste MEDIA/GAMES/BOOKS/MUSIC existe dans `A/search/work-search-ranking.ts:6-10`, `A/admin/admin-cache.service.ts:23`, `A/work/domain-adapter.ts:5-7`, `A/creators/dto/person-page-response.dto.ts:33-35`, `A/chat/dto/chat-request.dto.ts:57-58`, et côté web `L/social/work-friends.ts:15`, `L/api/starter.ts:9`, `L/starter/starter-deck.ts:9-14`, `L/constants/status-looks.ts:9-10`. Les cibles de liste sont dans `A/lists/dto/add-list-item.dto.ts:6-11` et `A/lists/list.controller.ts:46`.
- **Proposition** : `packages/shared/src/catalog/work-domains.ts` : `WORK_DOMAINS`, `type WorkDomain`, `SAGA_DOMAINS`, `LIST_TARGET_TYPES`, `TARGET_DOMAIN`.
- **Bénéfice** : Ajouter un domaine se fait à un endroit ; `domain-parity.spec` a moins à surveiller.
- **Risques** : L'ordre d'affichage diffère parfois volontairement : garder un tableau local là où l'ordre compte.

#### SH-07 · Contenu des événements temps réel non typé de bout en bout

_P3 · impact faible · effort S · risque faible · lot L22_

- **Constat** : Les noms d'événements passent par une union, mais les contenus non : `CommentPresenceEvent.targetType` est un `string` (`P/contracts/realtime.ts:47-51`), l'abonnement web et l'émission API (`A/events/events.gateway.ts:451`) prennent un contenu libre. Le chemin `/api/socket.io` est écrit des deux côtés (`A/events/events.gateway.ts:113`, `L/realtime/socket.ts:34`).
- **Proposition** : `RealtimePayloads` (nom → contenu) et `SOCKET_PATH` dans `contracts/realtime.ts` ; `emitToUser` et `onRealtimeEvent` génériques sur la clé.
- **Bénéfice** : Un champ renommé côté API casse la compilation du web.
- **Risques** : Faible : aucun désaccord constaté aujourd'hui.

#### SH-08 · Liens d'œuvres dans un message : plafonds et expressions régulières en double

_P2 · impact faible · effort S · risque faible · lot L12_

- **Constat** : Plafonds et expression de détection dans `A/chat/chat-work.service.ts:22,24,26` et de nouveau dans `L/chat/work-search.ts:75,77,81`, plus `L/chat/chat-markdown.ts:36` et `L/chat/composer-mentions.ts:11`.
- **Proposition** : `MAX_LINKED_WORKS`, `MAX_SCANNED_LINKS` et l'expression dans `contracts/chat.ts`, construite sur `WORK_PATH_RE` de SH-01.
- **Bénéfice** : Le web montre exactement les cartes que l'API créera.
- **Risques** : Dépend de SH-01.

#### SH-09 · Statut de chaque domaine → phase (à faire, en cours, fini, abandonné)

_P3 · impact moyen · effort M · risque moyen · lot L22_

- **Constat** : La même correspondance est écrite six fois : `A/work/status-bucket.util.ts:15-55`, `A/social/activity-transition.util.ts:9-40`, `A/chat/chat-commands.service.ts:39-54`, `A/media/saga-progress.util.ts:23-29`, `A/games/game-saga.service.ts:27-31`, `A/books/book-saga.service.ts:26-29`, et côté web `L/constants/status-looks.ts:9-37`.
- **Proposition** : `packages/shared/src/rules/status-phase.ts` : `STATUS_PHASE: Record<WorkDomain, Record<string, StatusPhase>>` ; les tables actuelles en dérivent.
- **Bénéfice** : Un nouveau statut n'est plus oublié dans une copie.
- **Risques** : Les copies **concordent** aujourd'hui : gain préventif seulement. À faire à l'ajout d'un statut ou d'un domaine, pas avant.

#### SH-10 · Émotes d'activité

_P3 · impact faible · effort S · risque faible · lot L22_

- **Constat** : La liste sans « pouce baissé » existe dans `A/social/dto/react-activity.dto.ts:5-11` et `L/social/activity-reactions.svelte.ts:10-14`, les glyphes dans `A/social/activity-reaction.service.ts:16-23` et `L/constants/comment-emotes.ts:4`.
- **Proposition** : `packages/shared/src/catalog/emotes.ts` : `ACTIVITY_EMOTES`, `EMOTE_GLYPHS`.
- **Bénéfice** : Sélecteur et validation ne peuvent plus diverger.
- **Risques** : Aucun notable.

#### SH-11 · Adresses du projet (GitHub, documentation, contact)

_P3 · impact faible · effort S · risque faible · lot L22_

> ✅ **Fait.** `packages/shared/src/catalog/project-links.ts`.

- **Constat** : `A/public-api/openapi.ts:8`, `L/constants/external-links.ts:2-9`, `apps/docs/astro.config.mjs:13-16`, `A/common/instance-defaults.ts:3-4`.
- **Proposition** : `packages/shared/src/catalog/project-links.ts`.
- **Bénéfice** : Un déménagement du dépôt ou du domaine se fait à un endroit.
- **Risques** : Laisser les adresses écrites dans les textes juridiques : elles font partie d'un texte versionné.

#### SH-12 · Contrôle de la majorité écrit deux fois

_P3 · impact faible · effort S · risque faible · lot L22_

> ✅ **Fait.** `isAdult` et `ageInYears`, en UTC des deux côtés ; `ageInYears` était une troisième copie, dans les statistiques admin.

- **Constat** : `A/users/age.util.ts:1-16` côté API et `R/settings/content/+page.svelte:37-48`, dont le commentaire dit « Mirrors the API's age check ».
- **Proposition** : `isAdult(birthDate, now)` dans `packages/shared/src/rules/age.ts`, sur une date « AAAA-MM-JJ ».
- **Bénéfice** : Interrupteur et refus de l'API toujours d'accord.
- **Risques** : L'API raisonne sur l'heure du serveur, le web sur celle du navigateur : trancher en UTC.

#### SH-13 · 🐛 Reconnaissance du navigateur : deux tables, et Chrome iOS pris pour Safari

_P1 · impact moyen · effort S · risque moyen · lot L18_

- **Constat** : `P/rules/device-label.ts:8-39` ne connaît ni `CriOS`, ni `FxiOS`, ni `EdgiOS`, ni `EdgA`, ni `OPR`. Or ce libellé est aussi la **clé d'appareil** de l'alerte de nouvelle connexion : une connexion depuis Chrome sur iPhone passe pour le Safari déjà connu, sans alerte. `A/admin/admin-push.util.ts:4-26` tient une seconde table.
- **Proposition** : `browserFamily(userAgent)` dans `rules/device-label.ts`, utilisée par `deviceLabel()` et par le regroupement admin.
- **Bénéfice** : Alerte de sécurité plus fiable ; une seule table à compléter.
- **Risques** : Les clés déjà enregistrées changent : prévoir une alerte parasite par appareil concerné, ou reconnaître l'ancienne clé (décision D6).

#### SH-14 · Sortir de `packages/shared` ce qu'une seule app lit

_P2 · impact moyen · effort M · risque faible · lot L22_

- **Constat** : Sur 336 exports, 97 ne sont lus que par l'API et 17 que par le web, ce que l'ADR 0005 exclut. Valeurs concernées côté API : `P/contracts/api-key.ts:21,25,33`, `P/contracts/auth.ts:16`, `P/contracts/book.ts:7`, `P/contracts/chat.ts:49`, `P/contracts/library.ts:37,39`, `P/contracts/pagination.ts:12`, `P/contracts/stats.ts:35,59`, `P/contracts/onboarding.ts:26`, `P/rules/runtime.ts:14,35`, `P/rules/movie-release.ts:16,30`, `P/rules/game-release.ts:8,31`. Côté web : `ANNOUNCEMENT_REFRESH_SECONDS`, `MOBILE_NAV_SHORTCUT_LIMITS`, `REQUIRED_SHORTCUT`.
- **Proposition** : Déplacer les valeurs dans le module API concerné ou dans `apps/web/src/lib/constants/`. Dépublier `isReleased` (`P/rules/movie-release.ts:75`), utilisé seulement en interne.
- **Bénéfice** : Le paquet redevient ce que l'ADR décrit ; moins de reconstructions de `dist/`.
- **Risques** : Ne **pas** déplacer `POLL_QUESTION_MAX_LENGTH`, `MAX_PAGE_NUMBER` ni `GAME_PLATFORM_MAX_LENGTH` : le web devrait les lire (SH-04). Laisser les types d'enum.

#### SH-15 · Cinq fichiers vides et des commentaires orphelins dans `contracts/`

_P2 · impact faible · effort S · risque faible · lot L22_

- **Constat** : `config.ts`, `migration-export.ts`, `newsletter.ts`, `notification.ts` et `search.ts` de `packages/shared/src/contracts/` font 0 octet. Commentaires sans objet dans `P/contracts/import.ts:3-10,97-99`, `P/contracts/admin-services.ts:14`, `P/contracts/list.ts:18-25`.
- **Proposition** : Supprimer les fichiers (sauf `search.ts` si SH-04 le remplit) et les commentaires.
- **Bénéfice** : Moins de fausses pistes à la lecture.
- **Risques** : Retirer les lignes correspondantes de l'index.

#### SH-16 · De la logique vit dans `contracts/`

_P3 · impact faible · effort S · risque faible · lot L22_

- **Constat** : `episodeCode`, `progressPercent`, `isDormant` et `isGhost` sont dans `contracts/library.ts`, `isSessionPaused` et `timerMinutes` dans `contracts/session.ts`. À côté, `classifyStaleness` (`A/stats/video-stats.util.ts:62-70`) refait `isDormant`/`isGhost` avec `>=` au lieu de `>`. `episodeCode` est aussi contourné à la main : `L/chat/chat-markdown.ts:187`, `L/social/work-friends.ts:27,35`, `L/gamification/xp-history.ts:205,228-229`.
- **Proposition** : Déplacer ces fonctions dans `rules/` et faire appeler la version partagée par `classifyStaleness`.
- **Bénéfice** : `contracts` = formes et limites, `rules` = calculs, comme prévu.
- **Risques** : Déplacement d'imports des deux côtés ; à grouper avec SH-14.

### Axe 2 — Helpers et utilitaires (23 pistes)

#### HL-01 · 🐛 Recherche insensible aux accents : 8 copies web, au moins 8 oublis

_P1 · impact moyen · effort S · risque faible · lot L16_

- **Constat** : Repli recopié dans `L/admin/admin-search.ts:3-7`, `L/profile/ProfileConnectionsModal.svelte:82`, `L/chat/attachments.ts:10-11`, `L/lists/AddToListModal.svelte:63`, `R/reviews/+page.svelte:75`, `R/settings/streaming/+page.svelte:97`, `R/settings/search.ts:28`, `R/music/components/MusicArtistsView.svelte:43-60` (seule à traiter ø, ł, æ, œ, ß). Aucun repli dans `L/chat/ChatSheet.svelte:62-67`, `L/chat/ChatFullscreen.svelte:61-66`, `L/chat/ChatRail.svelte:59-66`, `R/lists/+page.svelte:62-64`, `L/ui/Combobox.svelte:84`, `L/library/LoanFields.svelte:73-77`. Côté API, `foldForSearch` existe (`A/search/work-search-ranking.ts:50`) mais `A/media/media-library.service.ts:547`, `A/media/media-saga.service.ts:130-150`, `A/games/game-saga.service.ts:134-149` et `A/books/book-saga.service.ts:124-140` comparent en minuscules : « pokemon » ne trouve pas « Pokémon ».
- **Proposition** : Web : `apps/web/src/lib/ui/fold.ts` → `foldText()`. API : réutiliser `foldForSearch`, déplacée dans `apps/api/src/common/`.
- **Bénéfice** : Toutes les recherches de l'interface se comportent pareil.
- **Risques** : Ne pas partager entre les deux apps : la version API doit rester alignée sur le `translate()` SQL.

```ts
// avant
lists.filter((l) => l.title.toLowerCase().includes(q));
// après
lists.filter((l) => foldText(l.title).includes(foldText(q)));
```

#### HL-02 · 🐛 Jours locaux et jours UTC mélangés dans le web

_P1 · impact moyen · effort S · risque faible · lot L15_

- **Constat** : `L/library/LoanFields.svelte:53` prend `toISOString().slice(0,10)` comme date maximale : entre minuit et 2 h à Paris, « aujourd'hui » est refusé. `L/gamification/XpHistoryModal.svelte:49` calcule « hier » par −86 400 000 ms, faux au changement d'heure. `localDayKey` (`L/gamification/xp-history.ts:149-152`) duplique `localDateInput` (`L/ui/date.ts:1`). Débuts de jour et écarts réécrits dans `L/home/widgets/ThisWeekWidget.svelte:44-54`, `R/calendar/premiere-groups.ts:3,30-45`, `R/calendar/calendar-days.ts:65-71,102`, `R/media/[type]/[id]/components/episode-format.ts:41`, `L/notifications/cache.ts:39-49`.
- **Proposition** : Compléter `apps/web/src/lib/ui/date.ts` : `DAY_MS`, `startOfLocalDay`, `addLocalDays`, `calendarDaysBetween`.
- **Bénéfice** : Une seule définition de « hier » et de « dans 3 jours ».
- **Risques** : Garder l'arithmétique UTC de `L/gamification/xp-history.ts:137-140` et de `L/home/daily-pick.ts:12`, qui est voulue.

#### HL-03 · 🐛 Mois et jours décalés à l'ouest de Greenwich

_P1 · impact moyen · effort S · risque faible · lot L15_

- **Constat** : `L/stats/SocialStatsSection.svelte:32` et `L/stats/VideoTemporalSection.svelte:51,82` formatent `…-01T00:00:00Z` en heure locale : à New York, janvier s'affiche décembre. `L/stats/MusicStatsSection.svelte:54` passe une date nue, que `formatDate` lit en UTC (`L/ui/format.ts:88-108`) : c'est la bonne forme. Ailleurs, le contournement `T12:00:00` est recollé : `L/games/GameSessionDock.svelte:152`, `L/books/BookSessionDock.svelte:197`, `L/games/game-release.ts:17`, `L/gamification/XpHistoryModal.svelte:92`, `R/media/[type]/[id]/+page.svelte:398,502,505`.
- **Proposition** : `formatMonth(yearMonth)` dans `ui/format.ts`, et passer partout la date nue à `formatDate`.
- **Bénéfice** : Supprime une classe de décalages que `formatDate` résout déjà.
- **Risques** : Aucun notable ; test avec `TZ=America/New_York`.

#### HL-04 · 🐛 Durées, nombres et pourcentages formatés à la main

_P2 · impact moyen · effort M · risque faible · lot L15_

- **Constat** : Un jeu de 20 minutes s'affiche « 0 h » (`L/home/widgets/GamesPlayingWidget.svelte:38-39`). « min » et « h » en dur dans `L/sessions/session-presentation.ts:8-13` et `R/music/[id]/+page.svelte:285-297`. Note moyenne brute, donc « 7.5 » en français (`R/stats/+page.svelte:240`). Pourcentages recollés dans `R/media/[type]/[id]/+page.svelte:486`, `L/chat/ChatPollCard.svelte:82`, `R/admin/reports/+page.svelte:329,337`, `R/admin/imports/+page.svelte:195`. Autres variantes : `L/stats/VideoStatsSection.svelte:133-149`, `L/sessions/SessionTimerControl.svelte:97-104`, `L/stats/GameStatsSection.svelte:31-43`.
- **Proposition** : `formatMinutes`, `formatClock` et `formatPercent` dans `ui/format.ts` (le dernier y est déjà, `L/ui/format.ts:310`), avec `Intl.DurationFormat` ou des messages Paraglide.
- **Bénéfice** : Affichage correct dans les trois langues.
- **Risques** : Garder deux durées : « 1 h 20 min » pour une séance, « 312 h » pour un total.

#### HL-05 · 🐛 Pluriels choisis à la main, avec deux règles opposées

_P2 · impact moyen · effort M · risque faible · lot L15_

- **Constat** : Une cinquantaine de sites testent `> 1` (`L/profile/ProfileHeader.svelte:195-216`, `L/home/widgets/MyListsWidget.svelte:30-31`, `L/home/widgets/ReadingGoalWidget.svelte:68`, `L/social/WorkFriendsStrip.svelte:291,297`, `L/chat/ChatForwardModal.svelte:47,80`), près de 90 testent `=== 1` (`L/library/LibraryBrowser.svelte:534,670`, `L/library/LibraryBulkBar.svelte:142`, `L/import/import-presentation.ts:96-217`, `L/gamification/xp-history.ts:250`). À zéro, l'anglais donne « 0 follower » et le français « 0 abonnés », selon le site.
- **Proposition** : `plural(count, { one, other })` dans `apps/web/src/lib/ui/plural.ts`, fondée sur `Intl.PluralRules` et la langue active ; ou les variantes de message d'inlang, si le plugin en place les accepte.
- **Bénéfice** : Zéro correct dans chaque langue, et une langue à plusieurs pluriels devient possible.
- **Risques** : Migrer dossier par dossier.

```ts
// avant
profile.followerCount > 1
  ? m.profile_followers_plural()
  : m.profile_followers_singular();
// après
plural(profile.followerCount, {
  one: m.profile_followers_singular,
  other: m.profile_followers_plural,
});
```

#### HL-06 · 🐛 `reduced ? 0 : N` répété 342 fois, et oublié à 6 endroits

_P2 · impact moyen · effort M · risque faible · lot L24_

- **Constat** : 137 fichiers, une vingtaine de durées différentes. Animations jouées malgré « réduire les animations » : `L/comments/CommentThread.svelte:966`, `L/onboarding/OnboardingWidget.svelte:62`, `L/onboarding/OnboardingChecklistRows.svelte:47`, `L/shell/OpenInAppBanner.svelte:32`, `R/+layout.svelte:177`. `L/onboarding/onboarding-celebration.svelte.ts:16-18` relit la préférence système sans le réglage d'accessibilité de l'app.
- **Proposition** : `motionMs(ms)` et trois durées nommées dans `ui/motion.ts`. Corriger les 6 oublis d'abord.
- **Bénéfice** : Le réglage d'accessibilité est respecté partout.
- **Risques** : Ne pas migrer les 342 sites en une PR : au fil de l'eau, avec une règle ESLint sur `transition:` et `in:` à durée littérale.

#### HL-07 · 🐛 Trois lectures d'une plage de dates côté API

_P2 · impact moyen · effort S · risque faible · lot L14_

- **Constat** : `A/admin/admin-imports.controller.ts:62-78` refuse une date invalide (400), `A/admin/admin-users.controller.ts:707-717` l'ignore, `A/public-api/v1/history-v1.service.ts:684-699` a sa propre règle.
- **Proposition** : `apps/api/src/common/date-range.util.ts` → `parseDateRange(from, to)`, qui refuse.
- **Bénéfice** : Même réponse partout.
- **Risques** : Un lien admin enregistré avec une date fausse recevra un 400.

#### HL-08 · 🐛 Filtres d'énumération passés à Prisma sans contrôle

_P1 · impact moyen · effort S · risque faible · lot L14_

- **Constat** : `A/media/media-library.controller.ts:90,112,131`, `A/games/game-library.service.ts:569`, `A/books/book-library.service.ts:548`, `A/music/music-library.service.ts:507` transtypent le paramètre reçu. Une valeur inconnue (`?status=foo`) atteint Prisma, qui lève une erreur que le filtre global ne traduit pas : réponse 500 attendue à la lecture.
- **Proposition** : `parseEnumList(values, allowed)` dans `apps/api/src/common/query-array.util.ts`, à côté de `parseEnumParam`.
- **Bénéfice** : Un 400 propre, sans bruit dans les alertes.
- **Risques** : Garder les pseudo-statuts (« en pause ») admis en plus des valeurs de la base.

#### HL-09 · Cache borné réécrit à six endroits

_P2 · impact moyen · effort S · risque faible · lot L31_

- **Constat** : `expiring-cache.util.ts` existe, mais la même mécanique (durée de vie, taille maximale, appel en cours partagé) est refaite dans `A/media/saga-sync.service.ts:19-22,37-100`, `A/games/game-saga.service.ts:24-25,50-53,179-201`, `A/creators/creator.service.ts:35-45,317-330`, `A/media/providers/tmdb.provider.ts:141-160,555-575,1018-1040`, `A/search/work-search.service.ts:151-154,307-335`, `A/search/creator-search.service.ts:33-36,101-126`.
- **Proposition** : `ExpiringCache.getOrLoad(key, load)` avec mutualisation des appels en cours.
- **Bénéfice** : Environ 150 lignes en moins, un seul endroit à tester.
- **Risques** : Certains servent la valeur périmée pendant le rafraîchissement : le prévoir en option, puisqu'ils sont plusieurs.

#### HL-10 · Jeton signé HMAC écrit deux fois

_P2 · impact moyen · effort S · risque moyen · lot L20_

- **Constat** : `A/home-screen-widgets/widget-token.ts:11-49` et `A/notifications/notification-action.ts:46-91` ont le même algorithme (charge, signature, comparaison à temps constant, expiration). Une troisième fonction porte le même nom, `signWidgetToken`, pour autre chose (`A/users/widget-token.util.ts:18`).
- **Proposition** : `apps/api/src/common/signed-token.util.ts` → `signToken(payload, secret)`, `readToken(token, secret)`. Renommer l'homonyme.
- **Bénéfice** : Un seul code sensible à relire.
- **Risques** : Format figé : des jetons déjà émis circulent dans des widgets et des notifications. Écrire d'abord un test sur un jeton existant.

#### HL-11 · « Épisode diffusé » écrit douze fois

_P2 · impact moyen · effort S · risque faible · lot L19_

- **Constat** : En mémoire : `A/media/media-episodes.service.ts:110,249,366,468,501,747,838-841`, `A/media/media-entries.util.ts:162`. En Prisma : `A/media/media-library.service.ts:317`, `A/media/status.util.ts:106`, `A/import/sources/media/media-import.source.ts:589-596`, `A/starter/starter.service.ts:437-444`.
- **Proposition** : `isAired(episode, now)` et `airedWhere(now)` dans `apps/api/src/media/media-episodes.queries.ts`.
- **Bénéfice** : La règle « sans date = diffusé » n'est plus à redécouvrir.
- **Risques** : Aucun notable.

#### HL-12 · 🐛 Archives d'import : quatre boucles, et deux sources sans message d'erreur

_P2 · impact moyen · effort S · risque faible · lot L06_

- **Constat** : TV Time (`A/import/sources/tvtime/tvtime.source.ts:126-145`) et Trakt (`A/import/sources/trakt/trakt.source.ts:76-104`) traduisent une archive vide ou illisible en erreur claire. Letterboxd (`A/import/sources/letterboxd/letterboxd.source.ts:41-48`) et ListenBrainz (`A/import/sources/listenbrainz/listenbrainz.source.ts:82-92`) laissent remonter l'exception. Dans `A/import/zip.ts:42-63,76-99,107-127,138-159`, quatre fonctions refont la même boucle.
- **Proposition** : `selectedEntries()` (générateur) dans `import/zip.ts` et `openImportArchive(buffer, predicate)`, qui lève les deux codes d'erreur.
- **Bénéfice** : Même message quelle que soit la source ; le plafond de décompression est vérifié à un seul endroit.
- **Risques** : Garder la lecture entrée par entrée pour ListenBrainz (plus de 100 Mo).

#### HL-13 · Petits doublons des imports

_P2 · impact moyen · effort S · risque faible · lot L06_

- **Constat** : `indexPlanMatches` : `A/import/import-source.ts:119` et `A/import/sources/media/media-import.source.ts:1053`. `parseYear` : `A/import/sources/imdb/imdb.parser.ts:261` et `A/import/sources/letterboxd/letterboxd.parser.ts:309`. Classement des statuts : `A/import/entry-status.util.ts:14` et `A/books/book-entry-import.writer.ts:16`. Concurrence 5 : `A/import/sources/csv/csv.source.ts:65`, `A/import/sources/media/media-import.source.ts:70`, `A/import/sources/books/book-csv.source.ts:34`, `A/import/sources/imdb/imdb.source.ts:26`. Comparaison de titres : `A/import/sources/csv/csv.source.ts:296-302`, `A/import/sources/myanimelist/myanimelist-match-resolver.ts:22-29`, `A/import/sources/media/media-match-resolver.ts:119-125`.
- **Proposition** : `import/import-values.util.ts` pour `parseYear`, `sameTitle`, `RESOLVE_CONCURRENCY` ; exporter l'`indexPlanMatches` existant.
- **Bénéfice** : Moins de variantes à corriger.
- **Risques** : `sameTitle` diffère légèrement selon la source : comparer les trois avant de fusionner.

#### HL-14 · « Pas encore sorti » et tri des dates absentes

_P2 · impact faible · effort S · risque faible · lot L05_

- **Constat** : La règle film/anime est écrite dans `A/media/movie-release.util.ts:24-43` et `A/media/media-item.mapper.ts:23-31`. `A/games/game-release.util.ts:9-36` et `A/music/music-release.util.ts:24-48` sont jumelles et appellent toutes deux `isGameUpcoming`, y compris pour un album. Le tri `nulls: first/last` est répété dans `A/games/game-library.service.ts:152-161`, `A/books/book-library.service.ts:160-169`, `A/music/music-library.service.ts:139-158`.
- **Proposition** : `isMediaItemUpcoming(item)` dans `movie-release.util.ts` (sert à BG-10) ; `isReleaseUpcoming` à la place d'`isGameUpcoming` ; `nullableDateSort(field, asc)` dans `apps/api/src/work/`.
- **Bénéfice** : Prérequis simple de deux corrections.
- **Risques** : Renommage dans `packages/shared` : reconstruire `dist/`.

#### HL-15 · Petites briques répétées de l'API

_P2 · impact moyen · effort S · risque faible · lot L21_

- **Constat** : Recherche d'utilisateur par texte : `A/admin/admin-users.controller.ts:154-163,272-282`, `A/chat/chat.service.ts:350-357`, `A/social/member.service.ts:44-49`. Décompte des réactions : `A/chat/chat.service.ts:1638-1648`, `A/comments/comment.service.ts:882-915`, `A/social/activity.service.ts:337-351`. Révocation d'une clé d'API : `A/api-keys/api-keys.service.ts:94-107,168-184`, `A/api-keys/api-key-lifecycle.service.ts:110-118`. Verrou SQL `pg_advisory_xact_lock` : `A/gamification/xp.service.ts:118,249`, `A/lists/list.service.ts:572,758,805`, `A/reviews/review.service.ts:435`, `A/saved-views/saved-view.service.ts:82`, `A/media/media-episodes.service.ts:315`. Compte introuvable : `A/users/users.service.ts:116,1080`.
- **Proposition** : `userSearchWhere()` dans `users/user.queries.ts`, `summarizeReactions()` dans `social/`, `lockFor(tx, ...keys)` dans `common/advisory-lock.util.ts`, méthodes privées `revokeKeys()` et `requireUser()`.
- **Bénéfice** : Quatre règles uniques, dont une sensible (le verrou).
- **Risques** : Ne pas changer les clés de verrou : pendant un déploiement, deux versions cohabitent.

#### HL-16 · Pagination infinie : les mêmes options 22 fois

_P2 · impact moyen · effort M · risque faible · lot L24_

- **Constat** : `initialPageParam: 1` et le même `getNextPageParam` dans 22 fichiers, par exemple `L/library/LibraryBrowser.svelte:391-411`, `R/admin/imports/+page.svelte:158-164`, `R/admin/users/components/InvitationsPanel.svelte:81`, `R/admin/users/components/UserLibraryModal.svelte:42`, `R/feed/+page.svelte:73`, `R/settings/blocked-users/+page.svelte:28`. La sentinelle de fin de liste est refaite dans `L/library/LibraryBrowser.svelte:1236-1245`, `L/search/MediaSearchPanel.svelte:230`, `L/creators/FranchisePage.svelte:122-131`, `L/creators/StudioPage.svelte:158-167`.
- **Proposition** : `createPagedQuery({ key, fetch })` dans `lib/api/infinite-query.svelte.ts` et `ui/LoadMoreSentinel.svelte`.
- **Bénéfice** : Environ 100 lignes en moins.
- **Risques** : Aucun notable ; migration mécanique.

#### HL-17 · `adminFilterHref` est un utilitaire d'URL générique mal nommé

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : `L/shell/url-params.ts:3-16` fait ce que refont `R/feed/+page.svelte:56-61`, `R/notifications/+page.svelte:47-52` et `L/chat/ChatRealtime.svelte:174-185`.
- **Proposition** : Le renommer `withSearchParams` et l'employer dans ces trois fichiers.
- **Bénéfice** : Un utilitaire enfin trouvable.
- **Risques** : Aucun.

#### HL-18 · Micro-helpers web répétés

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : Zone visible : `L/ui/Dropdown.svelte:63-71` et `L/ui/Tooltip.svelte:60-68`, identiques. Badge plafonné « 99+ » ou « 9+ » : une quinzaine de sites. Titre d'épisode par défaut : `R/media/[type]/[id]/components/EpisodesSection.svelte:243`, `R/media/[type]/[id]/components/EpisodePanel.svelte:85`, `R/media/[type]/[id]/components/EpisodeRow.svelte:67`, `R/media/[type]/[id]/components/UpNextBar.svelte:58`. Note : `L/social/WorkFriendsStrip.svelte:120` contourne `formatRating`. Minuteries faites main au lieu de `ui/debounce` : `L/chat/ChatSearchBar.svelte:33-37`, `L/chat/ChatWorkPicker.svelte:41-45`, `L/chat/ChatNewMessage.svelte:29-36` (jamais annulée à la fermeture), `L/social/member-search.svelte.ts:12-22`.
- **Proposition** : `ui/viewport.ts`, `cappedCount()` dans `ui/format.ts`, `episodeTitle()` dans `episode-format.ts`, `debounce()` existant.
- **Bénéfice** : Petites divergences évitées.
- **Risques** : À faire au passage, pas pour eux-mêmes.

#### HL-19 · QR code, caméra, partage et copie

_P2 · impact moyen · effort S · risque faible · lot L24_

- **Constat** : Génération du QR code dans `L/work/ShareWorkModal.svelte:75-91`, `L/profile/ShareProfileModal.svelte:21-36`, `R/admin/users/components/InviteUserModal.svelte:95-114`, `R/settings/components/MfaSection.svelte:92-101`, avec le même cadre CSS. Lecture caméra dans `L/books/ScanIsbnModal.svelte:69-119` et `L/profile/ScanProfileModal.svelte:43-62` ; leur statut `"error"` est déclaré (`L/books/ScanIsbnModal.svelte:34`, `L/profile/ScanProfileModal.svelte:22`) mais jamais affecté : toute panne s'affiche comme un refus d'autorisation. Partage natif : `L/share/share-profile.ts:14-33`, `L/share/share-work.ts:13-25`, `R/admin/users/components/InviteUserModal.svelte:142-152`, `L/chat/InviteFriendModal.svelte:41`.
- **Proposition** : `ui/QrCode.svelte`, `ui/CameraFrame.svelte`, `share({ title, url })` dans `lib/share/share.ts`.
- **Bénéfice** : Environ 150 lignes en moins ; une panne de caméra enfin distinguée d'un refus.
- **Risques** : L'un des deux partages renvoie un booléen dont l'appelant dépend.

#### HL-20 · Raccourcis clavier : détection du Mac en quatre exemplaires

_P3 · impact faible · effort S · risque faible · lot L30_

- **Constat** : `R/admin/AdminSearch.svelte:12-16` oublie l'iPod, `R/settings/components/SettingsSearchField.svelte:12-17`, et deux fois dans la même page `R/settings/help/shortcuts/+page.svelte:13-17,86-91`.
- **Proposition** : `modKeyLabel()` dans `ui/keyboard.svelte.ts` et `ui/Kbd.svelte`.
- **Bénéfice** : Prépare RF-14.
- **Risques** : Aucun.

#### HL-21 · Paramètres de liste recopiés entre « liste » et « pile »

_P2 · impact moyen · effort S · risque faible · lot L24_

- **Constat** : `L/api/books.ts:38-66`, `L/api/games.ts:38-70`, `L/api/music.ts:38-70`, `L/api/library.ts:66-93` : chaque filtre est écrit deux fois par domaine, donc huit fois.
- **Proposition** : `libraryListQuery(filters)` dans `lib/api/library-query.ts`, chaque domaine ajoutant son filtre propre.
- **Bénéfice** : Un filtre ajouté (comme `loan`, voir BG-01) ne peut plus manquer d'un côté.
- **Risques** : Garder l'inférence de type de `typedRequest`.

#### HL-22 · Trois bascules optimistes identiques

_P2 · impact moyen · effort S · risque faible · lot L24_

- **Constat** : `L/work/domain-toggle.svelte.ts:21-65`, `L/music/listen-service-toggle.svelte.ts:14-58` et `L/media/watch-provider-toggle.svelte.ts:11-59` ont la même mécanique, les deux dernières l'annonçant en commentaire.
- **Proposition** : `createUserListToggle({ read, write, next, invalidates })` dans `lib/auth/user-list-toggle.svelte.ts`.
- **Bénéfice** : Environ 100 lignes en moins sur un code délicat (appuis en rafale).
- **Risques** : Garder le refus de désactiver le dernier domaine.

#### HL-23 · Appels sortants, version de l'app et « instance hébergée »

_P3 · impact faible · effort S · risque faible · lot L21_

- **Constat** : Le trio `fetch` + délai + contrôle `ok` est refait dans `A/admin/update-check.service.ts:202-295`, `A/admin/instance-survey.service.ts:134-155`, `A/newsletter/newsletter.service.ts:184-211`. Le `package.json` est relu à chaque appel dans `A/config/public-config.controller.ts:38-39`. `isHostedConfig` existe mais est réécrit dans `A/admin/instance-ping.service.ts:28-32` et `A/admin/update-check.service.ts:183`.
- **Proposition** : `fetchJson` existant (`common/http.util.ts`), `appVersion()` mis en cache, `isHostedConfig` partout.
- **Bénéfice** : Cohérence, une lecture de fichier en moins par requête.
- **Risques** : Aucun notable.

### Axe 3 — Constantes (11 pistes)

#### CT-01 · Un jour en millisecondes : 23 déclarations

_P2 · impact moyen · effort S · risque faible · lot L15_

- **Constat** : 16 dans l'API (`A/account/inactive-account.service.ts:25`, `A/account/scheduled-deletion.service.ts:16`, `A/admin/admin-stats.util.ts:5`, `A/api-keys/api-key-lifecycle.service.ts:16`, `A/common/date.util.ts:6`, `A/media/providers/tmdb.provider.ts:102`, `A/notifications/paused-reminder.service.ts:28`, `A/stats/on-this-day.util.ts:3`), 6 dans le web, plus de nombreux `86_400_000` en ligne (`L/ee/subscriptions/SubscriptionsBilan.svelte:175`, `L/shell/feature-badges.ts:35`, `R/admin/reports/+page.svelte:205`).
- **Proposition** : Exporter `DAY_MS` et `HOUR_MS` depuis `common/date.util.ts` (API) et `ui/date.ts` (web).
- **Bénéfice** : Lisibilité, et repérage plus facile des calculs de jours à la milliseconde (HL-02).
- **Risques** : Pas dans `packages/shared` : ce n'est pas une règle métier.

#### CT-02 · Seuils d'XP recopiés à côté de la règle

_P1 · impact fort · effort S · risque faible · lot L09_

- **Constat** : Une critique compte dès 40 mots et « détaillée » dès 150, un commentaire dès 15 caractères. Ces seuils sont dans `A/reviews/review.service.ts:137,141` et `A/comments/comment.service.ts:502`, puis de nouveau dans la vérification a posteriori, `A/gamification/xp-verifiers.ts:297,306,318`.
- **Proposition** : `isWrittenReview(text)`, `isDetailedReview(text)`, `isCommentWorthXp(text)` dans `apps/api/src/gamification/xp-rules.ts`.
- **Bénéfice** : Changer un seuil d'un seul côté ferait reprendre la nuit l'XP donné le jour. Le risque disparaît pour une heure de travail.
- **Risques** : Aucun.

```ts
// gamification/xp-rules.ts
export const isDetailedReview = (text: string | null) => wordCount(text) >= 150;
```

#### CT-03 · Constantes des fournisseurs et des bibliothèques

_P3 · impact faible · effort S · risque faible · lot L31_

- **Constat** : `COVER_ART_URL` : `A/music/providers/listenbrainz.provider.ts:10` et `A/music/providers/musicbrainz.provider.ts:32`. `SAGA_TTL_MS` : `A/media/saga-sync.service.ts:8` et `A/games/game-saga.service.ts:24`. Taille de page des séances : `A/books/book-session.service.ts:47` et `A/games/game-session.service.ts:41`. `WHOLE_NUMBER` : `A/books/providers/open-library.provider.ts:789` et `A/books/providers/open-library-author.mapper.ts:59`. Région « US » : `A/media/watch-region.util.ts:3`, `A/media/media-detail.service.ts:96`, `A/media/movie-release.util.ts:29`, `A/media/media-item.mapper.ts:27`.
- **Proposition** : Chaque constante exportée par le module qui en est propriétaire ; `FALLBACK_REGION` exportée de `watch-region.util.ts`.
- **Bénéfice** : Petite cohérence.
- **Risques** : La région « US » de `A/media/providers/tmdb.mapper.ts:960,970` est une autre règle (date de sortie de référence) : ne pas la fusionner.

#### CT-04 · Limites de débit de l'authentification écrites neuf fois

_P3 · impact faible · effort S · risque faible · lot L18_

- **Constat** : Même objet `@Throttle` dans `A/auth/auth.controller.ts:67,90,119,149,161,185,197,278,289`. `A/comments/comment.controller.ts:128` utilise la limite des **signalements** pour créer un commentaire.
- **Proposition** : Décorateur `@AuthThrottle()` et constante `COMMENT_THROTTLE`.
- **Bénéfice** : Lisible, et corrige un nom trompeur.
- **Risques** : Garder les valeurs.

#### CT-05 · Tables de libellés en double dans le web

_P2 · impact moyen · effort S · risque faible · lot L24_

- **Constat** : Cadences d'envoi en trois exemplaires : `R/admin/users/account-labels.ts:10-14`, `R/settings/communications/+page.svelte:36-40`, `R/settings/+page.svelte:84-88`. 22 libellés d'alerte : `R/admin/communications/components/push-samples.ts:11-34` et `R/settings/communications/+page.svelte:151-290`. Type « Anime » avec deux messages : `L/chat/conversation-presentation.ts:72-79` et `L/constants/media-types.ts:3-13`. Auteur supprimé : « compte supprimé » (`L/chat/conversation-presentation.ts:40`) ou « utilisateur supprimé » (`L/comments/CommentThread.svelte:785`, `L/reviews/ReviewCard.svelte:215`, `L/chat/CommentShareModal.svelte:47`). Prédicats MFA : `R/settings/+layout.svelte:53-59`, `R/settings/+page.svelte:72-82`, `R/settings/components/MfaSection.svelte:267-276`.
- **Proposition** : `lib/constants/cadence-labels.ts`, `alert-labels.ts`, `importSourceLabel(id)`, et `lib/auth/mfa-status.ts` pour `hasMfa` et `recoveryCodesLow`.
- **Bénéfice** : Un seul nom par notion à l'écran.
- **Risques** : Certaines tables sont évaluées au chargement et d'autres à l'affichage : garder des fonctions, à cause du changement de langue.

#### CT-06 · Préfixes `dedupeKey` écrits ici, relus là

_P2 · impact moyen · effort S · risque moyen · lot L33_

- **Constat** : Produits dans `A/notifications/notification.service.ts:266,271,611,681,749,777,866`, puis redécoupés dans `A/notifications/notification-digest.service.ts:204-259,357-361`.
- **Proposition** : `apps/api/src/notifications/release-dedupe-key.util.ts` : `buildReleaseKey` et `parseReleaseKey`, avec un test aller-retour.
- **Bénéfice** : Le résumé par e-mail ne peut plus perdre en silence un type de sortie.
- **Risques** : Des clés existent en base : format inchangé.

#### CT-07 · Valeurs isolées recopiées

_P3 · impact faible · effort S · risque faible · lot L27_

- **Constat** : Seuil de quota 80 % : `R/admin/services/+page.svelte:92,109,168` et `R/admin/stats/components/SystemSection.svelte:18`. Tâche `"backup.run"` : `R/admin/backup/+page.svelte:41` et `R/admin/services/UpdateCard.svelte:72`. Délais de renvoi (30 s, 60 s) dans les pages d'authentification.
- **Proposition** : `QUOTA_WARN_PERCENT` et `BACKUP_JOB_KEY` dans `lib/constants/`, `RESEND_DELAY_SECONDS` dans `lib/auth/`.
- **Bénéfice** : Petite cohérence.
- **Risques** : Aucun.

#### CT-08 · Énumérations relistées à la main côté admin

_P2 · impact faible · effort S · risque faible · lot L14_

- **Constat** : `A/admin/admin-security.controller.ts:15-40` recopie 24 types, `A/admin/admin-invitations.controller.ts:45` quatre statuts, `A/admin/admin-imports.controller.ts:28` trois.
- **Proposition** : `Object.values(SecurityEventType)`, et un `as const` partagé avec le DTO pour les autres.
- **Bénéfice** : Un nouveau type d'événement devient filtrable sans y penser.
- **Risques** : Aucun.

#### CT-09 · Clés de stockage et tests d'appareil hors de leur table

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : `L/search/recent-searches.ts:3` n'est pas dans `L/constants/storage-keys.ts:2-28`. `matchMedia("(pointer: coarse)")` est répété dans `L/starter/StarterWall.svelte:283`, `L/ui/tab-swipe.ts:107`, `L/ui/RelativeTime.svelte:18`, `L/ui/SwipeDeck.svelte:116`, `L/ui/Dropdown.svelte:117`.
- **Proposition** : Compléter `STORAGE_KEYS` ; `isCoarsePointer()` dans `ui/`.
- **Bénéfice** : L'inventaire des données locales redevient complet (sert à BG-38).
- **Risques** : Ne pas renommer la clé existante.

#### CT-10 · Textes français en dur

_P1 · impact moyen · effort S · risque faible · lot L30_

- **Constat** : À l'écran : la phrase de confirmation `"RESTAURER"` (`R/admin/backup/+page.svelte:42`) est imposée aux anglophones ; `A/social/pseudonym.util.ts:24` (« Figurant n° ») ; `A/ee/stats/advanced-stats.service.ts:250` (« Autre ») ; unités « o/Ko/Mo/Go » (`A/admin/backup.service.ts:606-618`) ; zones de service (`A/admin/admin.service.ts:79,95`, `P/contracts/admin-services.ts:2-9`). En base ou en journal : `A/account/inactive-account.service.ts:164,166`, `A/account/scheduled-deletion.service.ts:190,192`.
- **Proposition** : Côté web, messages Paraglide. Côté API, renvoyer un code ou un nombre et laisser le web traduire ; motifs de suppression en codes.
- **Bénéfice** : L'app est annoncée « English-first » ; un administrateur anglophone doit aujourd'hui taper « RESTAURER ».
- **Risques** : La valeur envoyée à l'API pour la restauration ne doit pas dépendre de la langue.

#### CT-11 · Adresses IMDb, Wikidata et crédits Wikipédia

_P3 · impact faible · effort S · risque faible · lot L26_

- **Constat** : `R/media/[type]/[id]/components/CastSection.svelte:153,162` et `R/people/[source]/[id]/+page.svelte:401,410` ; crédit CC BY-SA dans `R/music/[id]/+page.svelte:545-565` et `R/people/[source]/[id]/+page.svelte:302-320`.
- **Proposition** : `lib/constants/external-links.ts` et `lib/work/WikipediaCredit.svelte`.
- **Bénéfice** : Mention de licence identique partout.
- **Risques** : Le premier site disparaît avec RF-26.

### Axe 4 — Types et interfaces (9 pistes)

#### TY-01 · Types de lignes Prisma recopiés à la main

_P2 · impact moyen · effort M · risque faible · lot L31_

- **Constat** : `A/lists/list.service.ts:57-75`, `A/reviews/review.service.ts:71-81`, `A/social/activity.service.ts:62-77`, `A/comments/comment.service.ts:77-111`, `A/reports/report.service.ts:53-76` décrivent des lignes que Prisma sait typer. Les énumérations y deviennent des `string`, d'où des transtypages (`A/lists/list.service.ts:406,487`).
- **Proposition** : `satisfies Prisma.XSelect` et `Prisma.XGetPayload<…>` dans `<model>.queries.ts`, comme le prévoit déjà l'ADR 0003.
- **Bénéfice** : Le schéma change, le code suit ; des `as ListVisibility` disparaissent.
- **Risques** : Aucun notable.

```ts
export const REVIEW_SELECT = {
  id: true,
  rating: true,
  visibility: true,
} satisfies Prisma.ReviewSelect;
export type ReviewRow = Prisma.ReviewGetPayload<{
  select: typeof REVIEW_SELECT;
}>;
```

#### TY-02 · Types d'export et d'API publique doublés par leurs DTO

_P3 · impact moyen · effort M · risque faible · lot L31_

- **Constat** : `account/data-export.types.ts` (471 l.) et `public-api/v1/api-v1.types.ts` (231 l.) décrivent des formes que des classes DTO redéclarent avec `implements`.
- **Proposition** : Garder la classe et supprimer l'interface partout où celle-ci n'a que la classe pour usage.
- **Bénéfice** : Jusqu'à 700 lignes en moins.
- **Risques** : `api-v1.types.ts` est un contrat public commenté comme tel : ne le retirer que si `openapi-v1.json` reste identique à l'octet près.

#### TY-03 · Unions écrites à la main dans le web

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : `"FREE" | "PREMIUM"` et `"ADMIN" | "USER"` (`R/admin/users/components/UserAccount.svelte:310,319,724`), `"asc" | "desc"` (`L/api/admin.ts:146`, `R/admin/users/+page.svelte:109`), type de créateur (`L/search/recent-searches.ts:10`, `L/search/CreatorAvatar.svelte:16`), changement d'audience (`R/settings/components/PrivacySection.svelte:122-126`).
- **Proposition** : `Plan`, `Role`, `SortOrder` et `CreatorKind`, déjà partagés ou générés.
- **Bénéfice** : Une valeur ajoutée se propage au typage.
- **Risques** : Aucun.

#### TY-04 · `toUpperCase() as MediaType` sans contrôle

_P2 · impact moyen · effort S · risque faible · lot L10_

- **Constat** : `L/library/quick-add.ts:59,67`, `L/chat/work-search.ts:102`, `L/chat/work-library.ts:48`, `R/media/[type]/[id]/+page.svelte:127`, `A/chat/chat-commands.service.ts:222`, `A/links/work-page.service.ts:45`. Pour la route, `/app/media/foo/1` part à l'API avec un type inventé.
- **Proposition** : `parseWorkPath()` de SH-01 pour les liens, et un `parseMediaType(value): MediaType | null` à côté.
- **Bénéfice** : Une adresse fausse mène à la page introuvable, pas à une erreur.
- **Risques** : Dépend de SH-01.

#### TY-05 · Transtypages de l'ajout rapide et des pages d'index

_P2 · impact moyen · effort M · risque faible · lot L29_

- **Constat** : `L/library/quick-add.ts:135,150,178,191,219,238,267,279` reçoit un `raw` inconnu et le transtype, domaine par domaine. Les index font `dto as Parameters<…>[0]` et `params.statuses as X[]` (`R/books/+page.svelte:175,185,197`, `R/games/+page.svelte:176,185,197`, `R/music/+page.svelte:160,170,182`, `R/media/+page.svelte:189,202,215`).
- **Proposition** : Une fabrique générique `quickAddFor<Detail>({ fetch, view, add })` ; `LibraryBrowser` générique sur le statut et le corps d'action groupée.
- **Bénéfice** : Les erreurs entre domaines deviennent visibles à la compilation.
- **Risques** : Génériques Svelte à garder lisibles : s'arrêter si la signature devient plus obscure que les transtypages.

#### TY-06 · Champs communs des DTO d'entrée répétés par domaine

_P2 · impact moyen · effort M · risque faible · lot L19_

- **Constat** : `A/games/dto/update-game-entry.dto.ts:28-88`, `A/books/dto/update-book-entry.dto.ts:29-98`, `A/music/dto/update-music-entry.dto.ts:26-77`, `A/media/dto/update-entry.dto.ts:21-87` et leurs variantes « upsert » répètent note, favori, dates, possession et prêt.
- **Proposition** : `apps/api/src/work/dto/update-entry-base.dto.ts`, sur le modèle de `BulkUpdateEntriesBaseBody` (`A/work/dto/bulk-entries.dto.ts:35`).
- **Bénéfice** : Environ 200 lignes en moins, une validation unique du prêt et de la note (SH-05).
- **Risques** : OpenAPI généré à comparer avant et après.

#### TY-07 · Paramètres de liste lus un par un dans les contrôleurs

_P3 · impact moyen · effort M · risque faible · lot L19_

- **Constat** : `A/media/media-library.controller.ts:63-116`, `A/games/games.controller.ts:178-239`, `A/books/books.controller.ts:146-226`, `A/music/music.controller.ts:102-147` : jusqu'à 12 `@Query()` par route, deux fois par domaine.
- **Proposition** : `work/dto/list-entries-query.dto.ts`, étendu par domaine.
- **Bénéfice** : Validation déclarative ; rend HL-08 en partie inutile.
- **Risques** : `transform: true` et les tableaux d'un seul élément : couvrir par un test.

#### TY-08 · Deux `SessionDomain` pour deux notions

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : `P/contracts/session.ts:19` (« livre ou jeu ») et `L/sessions/session-domain.ts:58` (l'adaptateur du dock).
- **Proposition** : Renommer le second `SessionDomainAdapter`.
- **Bénéfice** : Plus d'import erroné par complétion.
- **Risques** : Aucun.

#### TY-09 · `ReportService.create` et ses sept paramètres positionnels

_P3 · impact faible · effort S · risque faible · lot L21_

- **Constat** : `A/reports/report.service.ts:105-113`, appelé dans `A/social/social.controller.ts:297-305`, `A/lists/list.controller.ts:280-287`, `A/reviews/review.controller.ts:207-214` : trois chaînes de suite, dont deux optionnelles.
- **Proposition** : Un objet `{ reporterId, target, category, motif, reason, profilePart }`.
- **Bénéfice** : Impossible d'intervertir motif et raison.
- **Risques** : Aucun.

### Axe 5 — Autres refactorings (107 pistes)

#### 5.1 Défauts trouvés en chemin (BG)

#### BG-01 · 🐛 « Tout sélectionner » sous le filtre de prêt agit sur toute la bibliothèque

_P0 · impact fort · effort S · risque faible · lot L01_

- **Constat** : Le filtre `loan` sert à la liste et au total (`L/library/LibraryBrowser.svelte:237-239,370-411`), mais il manque dans `current` (`L/library/LibraryBrowser.svelte:302-313`), que `bulkTarget()` envoie (`L/library/LibraryBrowser.svelte:526-530`). Il manque aussi au corps reçu (`A/saved-views/dto/saved-view.dto.ts:34-91`) ; avec `whitelist: true` (`A/main.ts:150`), l'ajouter côté web seul serait effacé sans bruit. Résultat : filtrer « prêtés » (3 livres), tout sélectionner, supprimer. L'écran annonce 3 et l'API en supprime autant que la bibliothèque en compte. Changer un statut en masse a le même effet.
- **Proposition** : Ajouter `loan` à `SavedViewFiltersBody`, à `current`, `applyFilters` et `filtersToSearchParams` (`L/library/saved-views.ts:13-37`), puis `pnpm generate`. Garde-fou : dériver `current` et les paramètres de liste du même objet, pour qu'un filtre ne puisse plus manquer d'un seul côté.
- **Bénéfice** : Supprime une perte de données silencieuse. Seul le délai d'annulation protège aujourd'hui.
- **Risques** : Deux tests rouges d'abord : un web (corps envoyé) et un API (entrées réellement visées). Règle au passage l'adresse et les vues enregistrées, qui perdent aussi ce filtre.

```ts
const current = $derived<SavedViewFiltersDto>({
  q: queryFilter,
  statuses,
  favorite: favoritesOnly,
  loan, // ← manquant
  types,
  platforms,
  albumTypes,
  freeToRead,
  onMyServices,
  sort,
  order: reversed ? "asc" : "desc",
});
```

#### BG-02 · 🐛 Inscription impossible sur une instance sans CGU ni politique

_P0 · impact fort · effort S · risque faible · lot L02_

- **Constat** : La case n'est affichée que si un texte existe (`W/routes/(auth)/register/+page.svelte:221`), mais le bouton reste désactivé tant qu'elle n'est pas cochée (`W/routes/(auth)/register/+page.svelte:66,278`). Hors instance hébergée, les deux adresses viennent de la configuration et peuvent être vides (`L/shell/legal-documents.ts:9-16`). L'API n'exige rien dans ce cas (`A/auth/auth.service.ts:172-180`). Le test existant vérifie l'absence de la case, pas l'état du bouton.
- **Proposition** : `const asksTerms = $derived(!!documents.terms || !!documents.privacy)`, puis `(asksTerms && !acceptedTerms)` dans `disabled`.
- **Bénéfice** : Débloque l'inscription en auto-hébergement, y compris par invitation.
- **Risques** : Aucun. Test rouge sur le bouton.

#### BG-03 · 🐛 Un commentaire marqué spoiler part en clair dans les notifications

_P0 · impact fort · effort S · risque faible · lot L03_

- **Constat** : `A/comments/comment.service.ts:1167` prend les 120 premiers caractères du texte sans regarder `spoilerTag`. L'extrait alimente la cloche et la notification push d'une réponse ou d'une mention. `A/chat/work-thread.service.ts:298` masque bien ce cas. `A/comments/comment.service.ts:394` renvoie aussi un extrait brut.
- **Proposition** : `commentExcerpt(row)` : renvoie `null` si `spoilerTag`, et un texte neutre traduit prend le relais.
- **Bénéfice** : Tient la promesse de la balise spoiler, là où elle compte le plus : l'écran verrouillé.
- **Risques** : Garder l'extrait brut pour la modération.

#### BG-04 · 🐛 Formulaires qui échouent sans rien dire

_P1 · impact fort · effort S · risque faible · lot L07_

- **Constat** : `coveredFields` fait taire le message général parce que le champ affiche le sien (`validation-messages.ts`, `bannerMessage`). Neuf fichiers le déclarent sans afficher aucune erreur de champ : `R/settings/components/SecuritySection.svelte:83,112,129,179`, `R/settings/content/+page.svelte:34`, `R/admin/communications/components/PushTab.svelte:66,124`, `R/lists/[id]/components/ListItemNoteModal.svelte:26`, `L/profile/EditProfileModal.svelte:29`, `L/reviews/ReviewFormModal.svelte:189`, `L/lists/ListFormModal.svelte:98`, `L/onboarding/OnboardingWizard.svelte:278`, `L/books/ReadingGoalEditModal.svelte:27`. Changer son e-mail pour `a@localhost` : refus 400, écran muet.
- **Proposition** : Retirer `coveredFields` là où rien ne l'affiche, ou rendre `FieldError`. Garde-fou : un test statique qui refuse `coveredFields` sans `fieldErrors` dans le même fichier.
- **Bénéfice** : Plus aucun refus invisible.
- **Risques** : Aucun.

#### BG-05 · 🐛 Actions dont l'échec n'est affiché nulle part

_P1 · impact moyen · effort M · risque faible · lot L07_

- **Constat** : `L/ui/ConfirmationModal.svelte:5-24` n'a pas de quoi afficher une erreur : la fenêtre reste ouverte, sans explication. Mutations sans `errorToast` ni lecture de `.error` : `R/settings/integrations/+page.svelte:56,62`, `R/lists/[id]/+page.svelte:239`, `R/reviews/+page.svelte:194`, `L/profile/ProfileView.svelte:169,182,188`, `L/onboarding/OnboardingWidget.svelte:42`, `L/onboarding/OnboardingCard.svelte:33`, `W/routes/components/LandingFooter.svelte:42`, `R/admin/users/components/UserAccount.svelte:296,301`.
- **Proposition** : Propriété `error` sur `ConfirmationModal` ; `errorToast: true` ailleurs. À terme, une règle : `createApiMutation` exige l'un des deux.
- **Bénéfice** : Révoquer une clé d'API ou bloquer quelqu'un ne peut plus échouer en silence.
- **Risques** : Aucun.

#### BG-06 · 🐛 Désinscription de la newsletter rejouée au retour sur l'onglet

_P1 · impact moyen · effort S · risque faible · lot L08_

- **Constat** : `W/routes/(verification)/unsubscribe/+page.svelte:11-18` fait l'écriture dans une **requête**, relancée au retour sur la fenêtre après 30 s (`L/api/query-client.ts:3-16`). Le jeton est réutilisable (`A/newsletter/newsletter.service.ts:236-252`). Se désinscrire, se réabonner ailleurs, revenir : désinscrit de nouveau, sans message.
- **Proposition** : Une mutation lancée une fois, comme `verify-email` et `cancel-deletion` l'ont déjà fait pour cette raison. Au passage, `lib/auth/token-action.svelte.ts` et `VerificationCard.svelte` pour les trois pages.
- **Bénéfice** : Le choix de l'utilisateur est respecté.
- **Risques** : Aucun.

#### BG-07 · 🐛 Statut d'une série lu tel que stocké, donc faux

_P1 · impact fort · effort S · risque moyen · lot L04_

- **Constat** : Une série est stockée PLANNED ou DROPPED quoi qu'on ait regardé (`A/media/status.util.ts:58-62`). Trois lecteurs l'ignorent. (1) Statistiques générales : `A/media/media-domain.adapter.ts:52`, une série finie est comptée « à voir » et le taux de complétion est sous-évalué. (2) Export du compte, JSON et CSV : `A/media/media-domain.adapter.ts:119,175`. (3) Import : `A/import/entry-status.util.ts:14-33` appelé par `A/import/sources/media/media-import.source.ts:931-935`, un import « abandonné » écrase une série terminée. Même confusion, mineure, dans `A/media/media-library.service.ts:415`.
- **Proposition** : Sélectionner les compteurs et passer par `materializedStatus(entry)`, qui existe. Pour l'empêcher de revenir : nommer le champ lu `storedStatus` dans les sélections.
- **Bénéfice** : Statistiques et exports justes pour les séries et les animes.
- **Risques** : L'export est un format public : entrée CHANGELOG. En profiter pour y ajouter possession et prêts, absents du JSON (`A/media/media-export.types.ts:10-31`).

#### BG-08 · 🐛 Jeux terminés importés sans partie terminée

_P1 · impact fort · effort S · risque moyen · lot L05_

- **Constat** : `A/games/game-entry-import.writer.ts:18-64` crée l'entrée COMPLETED sans `GamePlaythrough`. Or l'accueil compte les parties (`A/stats/home-stats.service.ts:127-134`) : 0 jeu fini après un import CSV ou Steam. Les livres créent bien leurs lectures.
- **Proposition** : Créer la partie dans l'écrivain, comme `book-entry-import.writer.ts`.
- **Bénéfice** : « Mon année » juste après un import.
- **Risques** : Les imports déjà faits restent faux : migration de rattrapage à décider (D4).

#### BG-09 · 🐛 Relectures importées toutes datées du même jour

_P1 · impact fort · effort S · risque faible · lot L05_

- **Constat** : `A/import/sources/books/book-csv.source.ts:347-371` donne la même date de fin aux `readCount` lectures. Un livre lu 5 fois compte pour 5 livres cette année-là et avance d'autant l'objectif (`A/stats/home-stats.service.ts:151-157`, `A/books/book-milestones.service.ts:61-72`).
- **Proposition** : Dater seulement la dernière lecture ; les autres sans date.
- **Bénéfice** : Objectif et bilan annuels justes.
- **Risques** : Même question de rattrapage que BG-08.

#### BG-10 · 🐛 Une œuvre non sortie interrompt un lot ou compte comme échec

_P1 · impact fort · effort S · risque faible · lot L05_

- **Constat** : Action groupée : `A/media/media-library.service.ts:404-427` lève une erreur au premier film non sorti, et le lot s'arrête à moitié écrit ; les jeux (`A/games/game-library.service.ts:512-533`) et la musique (`A/music/music-library.service.ts:449-467`) les sautent. Import CSV : `A/import/sources/csv/csv.source.ts:520-527` ne tolère que le cas « jeu », si bien qu'un album à venir est compté en échec alors que l'entrée est écrite ; `A/import/sources/csv/csv.source.ts:425-439,456-467` marque terminée une œuvre non sortie.
- **Proposition** : `isMediaItemUpcoming` (HL-14) dans l'action groupée ; `isUnreleasedError(err)` commun aux sources d'import.
- **Bénéfice** : Un lot passe en entier ou dit ce qu'il a sauté.
- **Risques** : Aucun notable.

#### BG-11 · 🐛 Écrans périmés après une écriture

_P1 · impact fort · effort M · risque faible · lot L08_

- **Constat** : `invalidate.libraryEntry` rafraîchit fiche, bibliothèque, accueil, statistiques et calendrier (`L/api/invalidations.ts:42-59`), mais beaucoup d'écritures ne l'emploient pas. Les épisodes : 8 mutations ne rechargent que la fiche (`R/media/[type]/[id]/components/EpisodesSection.svelte:99,112,120,128,136,146,175,189`). L'ajout depuis la recherche : `L/search/BookSearchPanel.svelte:120`, `L/search/GameSearchPanel.svelte:105`, `L/search/MusicSearchPanel.svelte:112`, `L/search/MediaSearchPanel.svelte:136`. L'accueil : `L/home/widgets/ToWatchWidget.svelte:78-98`, `L/home/widgets/ResumeWidget.svelte:52-61`. L'action groupée : `L/library/LibraryBrowser.svelte:631,656,684`. Les sagas, les messages (`L/chat/ChatWorkCard.svelte:23-28`) et la fin d'un import (`L/import/ImportWizard.svelte:116-129`), qui n'invalide rien.
- **Proposition** : `invalidate.libraryChanged()` pour tout ce qui touche une entrée sans fiche ouverte, `libraryEntry(detailKey)` sinon.
- **Bénéfice** : Plus de statistiques ni d'accueil en retard de 30 s ou plus.
- **Risques** : Cocher des épisodes en rafale : marquer périmé sans recharger les requêtes inactives (comportement par défaut de TanStack).

#### BG-12 · 🐛 Deux formes de données sous la même clé de cache

_P1 · impact fort · effort S · risque faible · lot L08_

- **Constat** : `keys.search.works` (`L/api/keys.ts:229-232`) reçoit un objet de résultats depuis `L/search/work-search.svelte.ts:22-33` et un **tableau** depuis `L/chat/ChatWorkPicker.svelte:46-57`. Chercher « dune », puis taper `#dune` dans un message dans les 30 s : le sélecteur lit un objet et appelle `.filter` dessus.
- **Proposition** : `ChatWorkPicker` stocke la réponse brute et transforme à la lecture.
- **Bénéfice** : Supprime une erreur d'affichage possible ; la recherche est réellement partagée.
- **Risques** : Aucun.

```ts
// ChatWorkPicker.svelte
const allQuery = createApiQuery(() => ({
  key: keys.search.works(searched, "all"),
  fetch: () => searchWorks(searched, "all"), // même forme que la recherche
}));
const works = $derived(toMessageWorks(allQuery.data ?? localQuery.data));
```

#### BG-13 · 🐛 Deux façons d'enregistrer une note, dont une sans verrou

_P1 · impact fort · effort M · risque moyen · lot L13_

- **Constat** : `A/reviews/review.service.ts:407-505` (`upsert`) écrit sous verrou et en transaction ; `A/reviews/review.service.ts:1193-1289` (`setRating`) fait le même travail sans l'un ni l'autre. Deux notes rapprochées peuvent créer une révision ou un événement en double.
- **Proposition** : `writeReview(tx, …)` privé, appelé par les deux.
- **Bénéfice** : Un seul chemin d'écriture, environ 80 lignes en moins.
- **Risques** : Les effets (activité, XP) doivent rester après la validation de la transaction.

#### BG-14 · 🐛 Pseudo sensible à la casse sur certaines routes

_P1 · impact moyen · effort S · risque faible · lot L10_

- **Constat** : `A/lists/list.service.ts:366-370,904-907` et `A/chat/chat.service.ts:296-299` cherchent le pseudo tel quel, alors que `A/social/profile.service.ts:59,272,301,322,368` et `A/social/follow.service.ts:48,350,410,426,482` le mettent en minuscules. `/app/u/Logan` affiche le profil sans ses listes.
- **Proposition** : `findUserByUsername(prisma, username, select)` dans `users/user.queries.ts`.
- **Bénéfice** : Une règle, une fonction.
- **Risques** : En profiter pour vérifier la suspension dans `listForUser`, que les autres contrôlent.

#### BG-15 · 🐛 Admin : le filtre « inactifs » écrasé par la plage d'activité

_P2 · impact moyen · effort S · risque faible · lot L14_

- **Constat** : `A/admin/admin-users.controller.ts:180-199` : deux clés `lastActiveAt` dans le même objet, la seconde remplace la première.
- **Proposition** : `adminUserWhere(filters)`, pure et testée, dans `admin/admin-user.queries.ts`, avec un tableau `AND`.
- **Bénéfice** : Filtres réellement cumulables.
- **Risques** : Aucun.

#### BG-16 · 🐛 Panne de TMDB présentée comme « titre introuvable »

_P2 · impact moyen · effort S · risque faible · lot L05_

- **Constat** : `A/import/sources/media/media-match-resolver.ts:30-91` et `A/import/sources/myanimelist/myanimelist-match-resolver.ts:21-33` avalent toute erreur ; le compteur `apiErrors` vaut 0 en dur (`A/import/sources/media/media-import.source.ts:293`).
- **Proposition** : Laisser remonter les erreurs réseau, les compter, et proposer de relancer.
- **Bénéfice** : L'utilisateur ne corrige plus à la main 300 titres pour une panne de deux minutes.
- **Risques** : Ne pas faire échouer tout l'import : compter et continuer.

#### BG-17 · 🐛 Bonus « déjà dans ma bibliothèque » jamais appliqué à la recherche

_P2 · impact moyen · effort S · risque faible · lot L16_

- **Constat** : `A/search/work-search.service.ts:235-242` classe les résultats avant d'y ajouter les statuts ; `A/search/work-search-ranking.ts:117` donne 3 points sur un statut toujours nul à cet instant.
- **Proposition** : Ajouter les statuts avant de classer.
- **Bénéfice** : Rend la recherche conforme à son intention.
- **Risques** : L'ordre change : comparer sur quelques requêtes.

#### BG-18 · 🐛 Page studio : animes sans statut personnel

_P2 · impact moyen · effort S · risque faible · lot L34_

- **Constat** : `A/creators/creator.service.ts:299-315` ne demande que les films et séries ; `A/creators/creator.service.ts:94-110` (personnes) gère les trois types.
- **Proposition** : Une seule fonction `trackedStatuses(userId, refs)`.
- **Bénéfice** : Pastilles présentes sur les studios d'animation, justement.
- **Risques** : Aucun.

#### BG-19 · 🐛 « En pause » absent hors de la vue en cartes

_P1 · impact moyen · effort S · risque faible · lot L08_

- **Constat** : `R/books/+page.svelte:103` met `paused: false` en dur et `R/games/+page.svelte:97` `progress: null`, alors que les cartes calculent la pause (`R/books/+page.svelte:251`, `R/games/+page.svelte:264`). `L/library/LibraryTable.svelte:93,402` ne lit que `progress.paused`.
- **Proposition** : Sortir `paused` de `progress` dans `LibraryItemView` (`L/library/library-view.ts:114`).
- **Bénéfice** : Le filtre « en pause » ne montre plus des lignes sans la mention.
- **Risques** : Aucun.

#### BG-20 · 🐛 Widget « vue enregistrée » : trois filtres ignorés

_P1 · impact moyen · effort S · risque faible · lot L08_

- **Constat** : `L/home/widgets/SavedViewWidget.svelte:54-118` ne transmet ni les plateformes, ni « lisible gratuitement », ni « sur mes services ». Le widget montre donc autre chose que la vue ouverte.
- **Proposition** : `loadersFor(domain)` commun à la page et au widget, prenant les filtres entiers.
- **Bénéfice** : Widget et page identiques, même après l'ajout d'un filtre.
- **Risques** : Aucun.

#### BG-21 · 🐛 Chargement ou erreur pris pour un état réel

_P2 · impact moyen · effort S · risque faible · lot L07_

- **Constat** : `R/settings/communications/+page.svelte:112-114` compare à `undefined` une valeur qui vaut `null` tant qu'elle charge (`L/api/query.svelte.ts:89-91`) : interrupteurs grisés. `R/admin/users/components/UserAccount.svelte:259-288,1270-1276` : une requête désactivée est « en attente », donc six lignes affichent « Chargement… » indéfiniment. `R/settings/components/MfaSection.svelte:279-296` : une panne affiche la double authentification comme désactivée. `R/reviews/+page.svelte:63-68,258` et `R/lists/+page.svelte:44-51` : une erreur s'affiche comme une liste vide.
- **Proposition** : Comparer à `null` ; distinguer « désactivée » de « en cours » (`isLoading` de TanStack plutôt que `isPending`) ; `QueryErrorBanner` (RF-12) sur les autres.
- **Bénéfice** : Plus d'information fausse, notamment sur la sécurité du compte.
- **Risques** : Aucun.

#### BG-22 · 🐛 Santé des services : trois définitions

_P2 · impact moyen · effort S · risque faible · lot L27_

- **Constat** : `R/admin/+page.svelte:75-86`, `R/admin/services/+page.svelte:64-66` et `L/admin/admin-attention.ts:13-17`. Un service facultatif sans clé est sain sur le tableau de bord et en panne sur la page des services : « 10/10 » contre « 9/10 ».
- **Proposition** : `isServiceDegraded(service)` dans `lib/admin/admin-services.ts`.
- **Bénéfice** : Un seul chiffre.
- **Risques** : Aucun.

#### BG-23 · 🐛 Rouvrir un livre ou un jeu laisse sa date de fin

_P2 · impact moyen · effort S · risque moyen · lot L19_

- **Constat** : `A/books/book-library.service.ts:638-643,983-991` et `A/games/game-library.service.ts:680-685,976-984` vident la date du cycle, pas celle de l'entrée ; `A/books/book-session.service.ts:444-454` fait les deux.
- **Proposition** : Une fonction `reopenEntry` par domaine.
- **Bénéfice** : Tri « terminé le » et exports justes.
- **Risques** : Vérifier que la date précédente n'est pas voulue pour une relecture.

#### BG-24 · 🐛 Temps de lecture du mois tronqué

_P2 · impact moyen · effort S · risque faible · lot L11_

- **Constat** : `A/books/book-session.service.ts:48,582-595` calcule le mois sur une fenêtre de 30 jours : le 31, le premier jour manque. Les jeux prennent 40 jours (`A/games/game-session.service.ts:270`). L'estimation de fin diffère aussi : `A/books/book-session.service.ts:636-649` refait le calcul, les jeux emploient `estimateCompletionDate` partagée (`A/games/game-session.service.ts:315-328`).
- **Proposition** : `sessionWindow(now)` et l'estimation partagée pour les deux.
- **Bénéfice** : Mêmes chiffres, même méthode.
- **Risques** : L'estimation des livres changera un peu.

#### BG-25 · 🐛 Calendrier : les séries restent quand le domaine est désactivé

_P2 · impact moyen · effort S · risque faible · lot L34_

- **Constat** : `A/library/calendar.service.ts:56-67,166-181` ne filtre pas MEDIA, alors que les jeux (`A/library/calendar.service.ts:202`) et les albums (`A/library/calendar.service.ts:239`) respectent les domaines activés.
- **Proposition** : Passer les trois par `DomainGateService`.
- **Bénéfice** : Cohérence avec le reste de l'app.
- **Risques** : À confirmer (D3).

#### BG-26 · 🐛 « Mon année » et les statistiques ne comptent pas pareil

_P2 · impact moyen · effort M · risque moyen · lot L34_

- **Constat** : `A/stats/home-stats.service.ts:170-176` ignore les réécoutes que `A/stats/stats.service.ts:700-710` compte ; `A/stats/home-stats.service.ts:63-182` prend les durées brutes et les épisodes spéciaux ; l'année y est en UTC, celle de l'objectif de lecture est locale.
- **Proposition** : Un module `stats/year-totals.queries.ts` appelé par les deux.
- **Bénéfice** : Deux écrans, un chiffre.
- **Risques** : Demande un choix (D2).

#### BG-27 · 🐛 Mobile : « Terminé » proposé pour une œuvre non sortie

_P2 · impact moyen · effort S · risque faible · lot L29_

- **Constat** : Le tableau retire ce choix (`L/library/LibraryTable.svelte:159`), la fiche mobile non (`L/library/LibraryBrowser.svelte:1363`, `L/library/LibraryEntrySheet.svelte:84`).
- **Proposition** : `statusOptionsFor(item)` dans `library-view.ts`.
- **Bénéfice** : Plus de choix qui échoue à coup sûr.
- **Risques** : Aucun.

#### BG-28 · 🐛 `/spoiler` accepté puis ignoré sur un album

_P2 · impact moyen · effort S · risque faible · lot L28_

- **Constat** : La balise est désactivée pour la musique (`L/comments/CommentThread.svelte:388`), mais le compositeur propose la commande (`L/comments/CommentComposer.svelte:143,294-300,415`) puis la jette (`L/comments/CommentComposer.svelte:258`). L'auteur croit son commentaire masqué.
- **Proposition** : Conditionner la commande à `allowSpoilerTag`, ou autoriser la balise partout.
- **Bénéfice** : Pas de fausse promesse.
- **Risques** : Aucun.

#### BG-29 · 🐛 403 au lieu de 404 pour la ressource d'un autre

_P3 · impact faible · effort S · risque faible · lot L19_

- **Constat** : `A/work/entry-lifecycle.util.ts:387-391` contredit la règle écrite au-dessus (`A/work/entry-lifecycle.util.ts:273-279`). Même écart dans `A/media/media-episodes.service.ts:817-822` et `A/import/import-job.service.ts:311-316,510-515`.
- **Proposition** : 404 partout.
- **Bénéfice** : Ne révèle plus l'existence d'une ressource.
- **Risques** : Vérifier qu'aucun client n'attend le 403.

#### BG-30 · 🐛 Date future acceptée pour un revisionnage ou une réécoute

_P3 · impact faible · effort S · risque faible · lot L19_

- **Constat** : `A/media/media-library.service.ts:888-893` et `A/music/music-library.service.ts:667-672` écrivent la date reçue sans contrôle.
- **Proposition** : Le décorateur de date passée des autres DTO.
- **Bénéfice** : Statistiques annuelles propres.
- **Risques** : Tolérer un jour, à cause des fuseaux.

#### BG-31 · 🐛 Deux incohérences de sources d'import

_P3 · impact faible · effort S · risque faible · lot L05_

- **Constat** : Steam annonce savoir écraser (`A/import/sources/steam/steam.source.ts:61`) puis ignore l'option. MyAnimeList range son identifiant dans `externalIds.anilist` (`A/import/sources/myanimelist/myanimelist.parser.ts:96`).
- **Proposition** : `supportsOverwrite = false`, ou l'appliquer ; un champ `mal`.
- **Bénéfice** : L'écran ne propose plus une option sans effet.
- **Risques** : Vérifier qui lit `anilist` avant de renommer.

#### BG-32 · 🐛 Langue italienne non détectée à l'inscription

_P2 · impact faible · effort S · risque faible · lot L18_

- **Constat** : `A/auth/auth.service.ts:1404-1408` ne connaît que le français et l'anglais, alors que l'italien est livré. Sert quand le formulaire n'envoie pas de langue.
- **Proposition** : Boucler sur la liste `Locale` partagée.
- **Bénéfice** : E-mail de bienvenue dans la bonne langue, et rien à retoucher pour la prochaine.
- **Risques** : Aucun.

#### BG-33 · 🐛 Flux de calendrier : lignes pliées en caractères et non en octets

_P3 · impact faible · effort S · risque faible · lot L20_

- **Constat** : `A/ee/calendar/ics.util.ts:9-23` coupe à 75 unités UTF-16, la norme (RFC 5545) dit 75 octets. `PRODID` est en français (`A/ee/calendar/ics.util.ts:69`).
- **Proposition** : Mesurer avec `Buffer.byteLength`, sans couper un caractère.
- **Bénéfice** : Titres accentués ou japonais acceptés par les agendas stricts.
- **Risques** : Aucun.

#### BG-34 · 🐛 Fuseau horaire invalide : silence ici, UTC ailleurs

_P3 · impact faible · effort S · risque faible · lot L33_

- **Constat** : `A/notifications/notification-digest.service.ts:156-157` et `A/notifications/paused-reminder.service.ts:42-44` n'envoient rien, les autres lecteurs replient sur UTC.
- **Proposition** : `safeTimezone(value)` dans `common/date.util.ts`.
- **Bénéfice** : Un compte mal réglé reçoit quand même son résumé.
- **Risques** : Aucun.

#### BG-35 · 🐛 Bloquer quelqu'un ne rafraîchit pas ses demandes d'ami

_P3 · impact faible · effort S · risque faible · lot L17_

- **Constat** : `A/social/follow.service.ts:345-403` solde la demande sans émettre l'événement que `A/social/follow.service.ts:230-233,502-505` émettent.
- **Proposition** : L'émettre dans `settle…`, pour les trois.
- **Bénéfice** : Le badge disparaît sans recharger.
- **Risques** : Aucun.

#### BG-36 · 🐛 API publique : titres de saisons et d'épisodes non traduits

_P3 · impact faible · effort S · risque faible · lot L33_

- **Constat** : `A/public-api/v1/work-titles.service.ts:40-56` ne traite que MEDIA.
- **Proposition** : Traduire le titre de la série parente pour SEASON et EPISODE.
- **Bénéfice** : Réponse cohérente avec le paramètre `lang`.
- **Risques** : Contrat public : ajout compatible.

#### BG-37 · 🐛 Album annoncé rafraîchi une fois par semaine au lieu de chaque jour

_P3 · impact faible · effort S · risque faible · lot L34_

- **Constat** : `A/music/music-item.service.ts:115-132` applique la limite de 7 jours même à la branche quotidienne.
- **Proposition** : Une date limite par branche.
- **Bénéfice** : Une sortie avancée est vue à temps.
- **Risques** : Quota MusicBrainz à surveiller.

#### BG-38 · 🐛 Recherches récentes conservées d'un compte à l'autre

_P2 · impact faible · effort S · risque faible · lot L30_

- **Constat** : `L/search/recent-searches.ts:3,41-49` écrit une clé globale ; rien ne l'efface à la déconnexion.
- **Proposition** : Suffixer par l'identifiant du compte, ou effacer à la déconnexion.
- **Bénéfice** : Respect de la vie privée sur un appareil partagé.
- **Risques** : Aucun.

#### BG-39 · 🐛 Paramètre d'année non contrôlé

_P2 · impact moyen · effort S · risque faible · lot L14_

- **Constat** : `A/books/books.controller.ts:295` fait `Number(year)` (NaN possible) et replie sur l'année du serveur. `parseYear` existe dans `A/stats/home-stats.controller.ts:101-105`.
- **Proposition** : Déplacer `parseYear` dans `common/` et l'employer.
- **Bénéfice** : 400 au lieu d'une erreur interne.
- **Risques** : Aucun.

#### BG-40 · 🐛 Adresse e-mail : trois règles

_P3 · impact faible · effort S · risque faible · lot L12_

- **Constat** : `R/admin/components/InstanceSurveyDialog.svelte:130` a sa propre expression, l'API `A/admin/dto/instance-survey-answers-request.dto.ts:22,92` et `A/instance-settings/dto/update-instance-settings.dto.ts:18,98` la leur.
- **Proposition** : Laisser l'API juger et afficher son erreur ; une constante côté API.
- **Bénéfice** : Une adresse acceptée l'est partout.
- **Risques** : Aucun.

#### BG-41 · 🐛 XP reprise tout de suite pour les livres et jeux, la nuit pour films et albums

_P3 · impact faible · effort S · risque faible · lot L19_

- **Constat** : Livres et jeux émettent un événement dans les deux sens (`A/books/book-library.service.ts:230-256`, `A/games/game-library.service.ts:210-236`). Films et albums n'émettent qu'à la complétion (`A/media/media-library.service.ts:798-817`, `A/music/music-library.service.ts:210-247`) ; la vérification nocturne corrige.
- **Proposition** : Le même événement symétrique (RB-02).
- **Bénéfice** : Niveau affiché juste immédiatement.
- **Risques** : Aucun.

#### BG-42 · 🐛 Une note de 0 compte comme 1 dans la répartition

_P3 · impact faible · effort S · risque faible · lot L13_

- **Constat** : `A/stats/rating-distribution.util.ts:14` la range dans la barre 1, `A/stats/stats.service.ts:66` compte autrement, `A/reviews/review.service.ts:1012` a 11 cases.
- **Proposition** : Une seule fonction, selon la décision D1.
- **Bénéfice** : Totaux cohérents.
- **Risques** : Arbitrage d'affichage.

#### 5.2 Front (RF)

#### RF-01 · Quatre panneaux de recherche presque identiques

_P1 · impact fort · effort M · risque moyen · lot L25_

- **Constat** : `BookSearchPanel.svelte` (217 l.), `GameSearchPanel.svelte` (218 l.), `MusicSearchPanel.svelte` (219 l.) et `MediaSearchPanel.svelte` (256 l.) : même saisie temporisée, même index « déjà suivi », même carte, même bouton d'ajout. Livres et jeux ne diffèrent que d'une centaine de lignes au `diff`. Petite divergence : en recherche limitée, une réponse musicale faite seulement de singles laisse une grille vide (`L/search/MusicSearchPanel.svelte:77-83,140-212`).
- **Proposition** : `search/catalog-search.svelte.ts` (saisie, requête, suivi, ajout) et `SearchResultCard.svelte` ; chaque panneau garde sa requête et ses métadonnées.
- **Bénéfice** : Environ 400 lignes en moins, et BG-11 corrigé une fois au lieu de quatre.
- **Risques** : Ne pas forcer dans le moule ce qui est propre à un domaine (ISBN, singles).

#### RF-02 · Découper `LibraryBrowser.svelte` (1467 l.)

_P2 · impact fort · effort L · risque moyen · lot L29_

- **Constat** : Filtres et adresse (`L/library/LibraryBrowser.svelte:208-330,345-368`), sélection et actions groupées (`L/library/LibraryBrowser.svelte:446-540,661-692`), édition en ligne (`L/library/LibraryBrowser.svelte:610-653`), barre d'outils (`L/library/LibraryBrowser.svelte:786-949`).
- **Proposition** : `library/library-filters.svelte.ts`, `library/library-selection.svelte.ts`, `LibraryToolbar.svelte`.
- **Bénéfice** : Les filtres deviennent un objet testable : BG-01 aurait été attrapé par un test unitaire.
- **Risques** : Fichier central et bien couvert : extraire un module par PR, sans toucher aux tests existants.

#### RF-03 · Deux compositeurs de texte riche

_P3 · impact moyen · effort L · risque moyen · lot L28_

- **Constat** : `ChatComposer.svelte` (1020 l.) et `CommentComposer.svelte` (495 l.) gèrent chacun la mise en forme, les mentions `#` et la barre de sélection (`L/comments/CommentComposer.svelte:227-252`, `L/chat/ChatComposer.svelte:120-170`).
- **Proposition** : `chat/rich-composer.svelte.ts` pour l'état commun ; les commandes propres aux messages restent dans `ChatComposer`.
- **Bénéfice** : Une correction de mention vaut pour les deux.
- **Risques** : Zone sensible (clavier mobile, IME). À faire seulement si l'un des deux évolue.

#### RF-04 · Alléger `CommentThread.svelte` (1036 l.)

_P3 · impact moyen · effort M · risque faible · lot L28_

- **Constat** : Deux alias sans effet (`L/comments/CommentThread.svelte:92,173`), six blocs `try/catch/toast` semblables (`L/comments/CommentThread.svelte:421-539`), la carte d'un commentaire en ligne (`L/comments/CommentThread.svelte:741-873`).
- **Proposition** : Supprimer les alias, `runOrToast(fn)`, extraire `CommentCard.svelte`.
- **Bénéfice** : Environ 200 lignes déplacées ou supprimées.
- **Risques** : L'emploi direct de TanStack est une exception documentée : la garder.

#### RF-05 · Trois coques de messagerie et trois fenêtres de partage

_P2 · impact moyen · effort M · risque faible · lot L28_

- **Constat** : Mêmes requêtes et mêmes calculs dans `L/chat/ChatSheet.svelte:46-68`, `L/chat/ChatFullscreen.svelte:42-67` et `L/chat/ChatRail.svelte:55-67`. Envoi à des amis réécrit dans `L/chat/ChatForwardModal.svelte:43-85`, `L/chat/CommentShareModal.svelte:52-94`, `L/work/ShareWorkModal.svelte:46-166`.
- **Proposition** : `chat/chat-inbox.svelte.ts` (conversations, non-lus, recherche) et `chat/share-to-friends.svelte.ts`.
- **Bénéfice** : Environ 150 lignes en moins ; recherche sans accent réglée une fois (HL-01).
- **Risques** : Garder trois mises en page distinctes.

#### RF-06 · Découper `ImportWizard.svelte` (945 l.)

_P3 · impact moyen · effort M · risque faible · lot L32_

- **Constat** : Suivi de la tâche (`L/import/ImportWizard.svelte:98-167`), lecture de fichier (`L/import/ImportWizard.svelte:227-275`), recherche de remplacement (`L/import/ImportWizard.svelte:348-437`), conditions par source (`L/import/ImportWizard.svelte:175-177,761,796`), groupe de lignes (`L/import/ImportWizard.svelte:819-945`).
- **Proposition** : `import/import-job.svelte.ts`, `ImportPlanGroup.svelte`, capacités de source dans `IMPORTS_DEFINITION`.
- **Bénéfice** : Ajouter une source ne touche plus l'assistant.
- **Risques** : Aucun notable.

#### RF-07 · Coquille commune des fiches livre, jeu et album

_P2 · impact fort · effort L · risque moyen · lot L26_

- **Constat** : Titre et erreur (`R/books/[id]/+page.svelte:218-227`, `R/games/[id]/+page.svelte:232-241`), bloc de suivi (`R/books/[id]/+page.svelte:375-390`, `R/games/[id]/+page.svelte:436-460`, `R/music/[id]/+page.svelte:660-672`), fenêtres de partage et de correction. Les fichiers font 558, 688 et 860 lignes. La fiche vidéo refait à la main `WorkTrackingFold` avec un `div role="button"` (`R/media/[type]/[id]/+page.svelte:524-552`), et son erreur n'a pas de lien retour (`R/media/[type]/[id]/+page.svelte:326-328`).
- **Proposition** : `work/WorkPage.svelte` (sections en snippets), `work/WorkTrackingFields.svelte` ; la fiche vidéo adopte seulement `WorkTrackingFold`.
- **Bénéfice** : Environ 300 lignes en moins, et une accessibilité corrigée.
- **Risques** : Ne pas y faire entrer la fiche vidéo.

#### RF-08 · Rappel de sortie écrit trois fois

_P2 · impact moyen · effort M · risque faible · lot L26_

- **Constat** : `R/games/[id]/+page.svelte:526-572`, `R/music/[id]/+page.svelte:301-315,742-785`, `R/media/[type]/[id]/components/ActionBar.svelte:87-97,163-186`.
- **Proposition** : `work/ReleaseReminder.svelte` et `createReleaseReminder()`.
- **Bénéfice** : Environ 100 lignes en moins.
- **Risques** : Conserver l'indication « date vague » propre aux jeux.

#### RF-09 · `ActionBar` copie `WorkActionBar`

_P2 · impact moyen · effort M · risque moyen · lot L26_

- **Constat** : Bouton favori et menu « … » identiques : `R/media/[type]/[id]/components/ActionBar.svelte:241-275` et `L/work/WorkActionBar.svelte:135-170`. Trois propriétés de `WorkActionBar` ne sont fournies par aucun appelant : `statusDetail`, `leading`, `actions[].separator` (`L/work/WorkActionBar.svelte:21,32,39,49,56,75,96`).
- **Proposition** : Supprimer ces propriétés, extraire `FavoriteButton.svelte` et le déclencheur de menu.
- **Bénéfice** : Environ 70 lignes en moins.
- **Risques** : Aucun notable.

#### RF-10 · Pages d'index des quatre domaines

_P3 · impact moyen · effort M · risque moyen · lot L29_

- **Constat** : `books/+page.svelte`, `games/+page.svelte`, `music/+page.svelte` et `media/+page.svelte` (255 à 295 l.) répètent colonnes, chargeurs et vue d'élément.
- **Proposition** : `entryColumns()` pour les colonnes communes ; typage par TY-05.
- **Bénéfice** : Modéré : ce qui reste est surtout de la configuration.
- **Risques** : S'arrêter avant la page générique.

#### RF-11 · Garde de domaine recopiée

_P3 · impact faible · effort S · risque faible · lot L24_

- **Constat** : Quatre fichiers de 19 lignes identiques au domaine près (`R/books/+layout.svelte:1-19` et ses jumeaux games, music, media), plus `calendar/+layout.svelte`.
- **Proposition** : `work/DomainGate.svelte`.
- **Bénéfice** : Cinq fichiers réduits à trois lignes.
- **Risques** : Aucun.

#### RF-12 · « Erreur, réessayer » : plusieurs versions

_P2 · impact moyen · effort S · risque faible · lot L07_

- **Constat** : `AdminQueryError.svelte` et `StatsSectionError.svelte` font la même chose ; refait à la main dans `R/admin/users/components/UserAccount.svelte:850-865,1006-1021`, `R/admin/users/components/UserActivityModal.svelte:58-66`, `R/admin/communications/components/EmailTab.svelte:391-403`.
- **Proposition** : `ui/QueryErrorBanner.svelte`, à la place des deux.
- **Bénéfice** : Prérequis de BG-21.
- **Risques** : Aucun.

#### RF-13 · Pastilles de couleur écrites en classes Tailwind

_P3 · impact moyen · effort M · risque faible · lot L24_

- **Constat** : `border-X/40 bg-X/10 text-X` : 24 fois dans `R/admin/security/+page.svelte:43-68`, et dans `R/admin/users/components/InvitationsPanel.svelte:128-146`, `R/admin/services/+page.svelte:131-162`, `R/admin/imports/+page.svelte:319-341`, `R/admin/users/components/UserAccount.svelte:484-508`. Même table `FILL` dans `R/achievements/components/AchievementLadder.svelte:32-36` et `R/achievements/components/TierPips.svelte:8-12`.
- **Proposition** : `ui/Pill.svelte` avec un ton ; la table de sécurité devient `Record<SecurityEventType, Tone>`.
- **Bénéfice** : Un thème change à un endroit.
- **Risques** : Aucun.

#### RF-14 · Page des raccourcis : 23 lignes de balisage copiées

_P2 · impact moyen · effort S · risque faible · lot L30_

- **Constat** : `R/settings/help/shortcuts/+page.svelte:121-370` répète le même bloc, alors que la fin du fichier boucle déjà sur une table.
- **Proposition** : Une table `{ icon, label, keys }[]` par section, avec `Kbd` (HL-20).
- **Bénéfice** : Environ 230 lignes en moins.
- **Risques** : Aucun.

#### RF-15 · Page d'accueil publique V1 et V2

_P3 · impact moyen · effort S · risque faible · lot L35_

- **Constat** : Boutons d'appel (`W/routes/components/LandingV1.svelte:106-123`, `W/routes/components/LandingV2.svelte:61-88`), navigation et questions fréquentes en double. Défaut d'accessibilité de la V1 (`W/routes/components/LandingV1.svelte:672,685`) corrigé dans la V2.
- **Proposition** : Si la V1 disparaît bientôt : ne rien factoriser et la supprimer. Sinon, `LandingCta.svelte` seulement.
- **Bénéfice** : Environ 700 lignes supprimées avec la V1.
- **Risques** : Dépend de la date de bascule (D8).

#### RF-16 · 🐛 Filtres des listes admin réécrits sept fois

_P2 · impact fort · effort M · risque moyen · lot L27_

- **Constat** : `R/admin/cache/+page.svelte:114-167`, `R/admin/users/+page.svelte:157-217`, `R/admin/security/+page.svelte:127-178`, `R/admin/imports/+page.svelte:79-135`, `R/admin/reports/+page.svelte:93-119`, `R/admin/newsletter/+page.svelte:42-69`, `R/admin/users/components/InvitationsPanel.svelte:62-70`. Écarts : trier moins de 300 ms après avoir tapé perd la recherche (`R/admin/users/+page.svelte:208-217`, à comparer à `R/admin/users/+page.svelte:172-181`) ; une requête par touche (`R/admin/users/components/InvitationsPanel.svelte:213-221`) ; statut d'adresse non contrôlé (`R/admin/imports/+page.svelte:67`, `R/admin/users/components/InvitationsPanel.svelte:57-59`).
- **Proposition** : `lib/admin/admin-list-filters.svelte.ts` → `createAdminFilters()`, avec `enumParam`, et `AdminEmptyState.svelte`.
- **Bénéfice** : Environ 250 lignes en moins et trois défauts corrigés.
- **Risques** : La newsletter filtre côté client : garder l'absence de temporisation.

#### RF-17 · Découper `UserAccount.svelte` (1506 l., le plus gros du web)

_P3 · impact moyen · effort L · risque faible · lot L32_

- **Constat** : Requêtes d'activité (`R/admin/users/components/UserAccount.svelte:259-288`), mutations (`R/admin/users/components/UserAccount.svelte:296-418`), sept sections (`R/admin/users/components/UserAccount.svelte:619-846,848-960,962-1161,1163-1252,1254-1304,1306-1367,1369-1414`).
- **Proposition** : `user-account-actions.svelte.ts` et un composant par section ; les six requêtes descendent dans `UserActivityModal`.
- **Bénéfice** : Fichier lisible ; règle un point de BG-21.
- **Risques** : Mécanique, long.

#### RF-18 · Découper `EpisodesSection.svelte` (1036 l.)

_P2 · impact moyen · effort M · risque moyen · lot L26_

- **Constat** : Mutations (`R/media/[type]/[id]/components/EpisodesSection.svelte:99-239`), sélection (`R/media/[type]/[id]/components/EpisodesSection.svelte:554-661`).
- **Proposition** : `episode-watch-mutations.svelte.ts` et `episode-selection.svelte.ts`.
- **Bénéfice** : Les huit mutations partagent rechargement, invalidation et annulation : BG-11 s'y règle d'un coup.
- **Risques** : À faire après BG-11.

#### RF-19 · Découper la page de recherche (1039 l.)

_P3 · impact moyen · effort M · risque faible · lot L32_

- **Constat** : Scan (`R/search/+page.svelte:335-431`), barre et son CSS (`R/search/+page.svelte:734-1039`), onglets sans rôle ARIA (`R/search/+page.svelte:446-485`).
- **Proposition** : `search/search-scan.svelte.ts` et `SearchBar.svelte`.
- **Bénéfice** : Page réduite de moitié.
- **Risques** : Aucun notable.

#### RF-20 · Découper signalements et cache admin

_P3 · impact moyen · effort M · risque faible · lot L27_

- **Constat** : Décision de modération (`R/admin/reports/+page.svelte:175-300,606-816`), panneau d'un élément (`R/admin/cache/+page.svelte:429-608`).
- **Proposition** : `report-decision.ts`, pur et testable, `ReportDecisionModal.svelte`, `CacheItemPanel.svelte`.
- **Bénéfice** : La logique de modération devient testable sans monter la page.
- **Risques** : « Supprimer le compte » enchaîne deux appels (`R/admin/reports/+page.svelte:229-236`) : si le second échoue, le signalement reste ouvert.

#### RF-21 · Découper sécurité et connexion

_P2 · impact moyen · effort M · risque moyen · lot L30_

- **Constat** : `R/settings/components/SecuritySection.svelte:46-199,351-580` (pseudo, e-mail, mot de passe) ; `W/routes/(auth)/login/+page.svelte:399-560` (choix et saisie du second facteur). `safeRedirect` (`W/routes/(auth)/login/+page.svelte:64-75`) protège d'une redirection vers un site tiers, mais n'est testable qu'en montant la page.
- **Proposition** : Trois fenêtres, deux étapes, et `lib/auth/safe-redirect.ts` avec son test. Commencer par ce dernier.
- **Bénéfice** : Une garde de sécurité testée directement.
- **Risques** : Aucun notable.

#### RF-22 · Formulaires d'authentification et de réglages

_P3 · impact moyen · effort M · risque faible · lot L30_

- **Constat** : Titre identique dans six écrans (`W/routes/(auth)/login/+page.svelte:284-287`), champ + `aria-invalid` + erreur recopiés (`W/routes/(auth)/login/+page.svelte:287-311`, `W/routes/(auth)/register/+page.svelte:143-196`, `W/routes/(auth)/forgot-password/+page.svelte:38-59`), code à six chiffres en champ simple dans `R/settings/components/SecuritySection.svelte:468-483` alors que `OtpInput.svelte` existe.
- **Proposition** : `AuthTitle.svelte`, propriété `error` sur `AuthField`, `ModalFormActions.svelte`.
- **Bénéfice** : Accessibilité des erreurs garantie par le composant.
- **Risques** : Aucun.

#### RF-23 · Cartes et tuiles du tableau de bord admin

_P3 · impact moyen · effort S · risque faible · lot L27_

- **Constat** : Carte + titre + description, 18 fois dans `admin/stats/components/` ; cinq tuiles à la main (`R/admin/+page.svelte:165-307`).
- **Proposition** : `StatsCard.svelte` et `DashboardTile.svelte`.
- **Bénéfice** : Environ 150 lignes en moins.
- **Risques** : Aucun.

#### RF-24 · Pages franchise et studio

_P2 · impact moyen · effort S · risque faible · lot L24_

- **Constat** : Même grille : `L/creators/FranchisePage.svelte:93-132` et `L/creators/StudioPage.svelte:128-169` ; même squelette : `L/creators/FranchisePage.svelte:144-162` et `L/creators/StudioPage.svelte:312-331`.
- **Proposition** : `CreatorWorksGrid.svelte` et `CreatorPageSkeleton.svelte`.
- **Bénéfice** : Environ 70 lignes en moins.
- **Risques** : Aucun.

#### RF-25 · Onglets et menus faits main, sans rôle

_P2 · impact moyen · effort M · risque faible · lot L32_

- **Constat** : `R/search/+page.svelte:446-485` et `R/admin/communications/components/EmailTab.svelte:344-360` : boutons sans `role="tab"` ni état annoncé ; menu de filtres maison (`R/search/+page.svelte:304-333,512-555`).
- **Proposition** : `Tabs` et `Dropdown` existants.
- **Bénéfice** : Lecteurs d'écran et clavier.
- **Risques** : L'habillage « guichet » de la recherche demande une variante de style.

#### RF-26 · Fenêtre de distribution inatteignable

_P2 · impact moyen · effort S · risque faible · lot L23_

- **Constat** : `R/media/[type]/[id]/components/CastSection.svelte:15-41,90-96,107-206` : seul appelant avec la source `tmdb`, pour laquelle `creatorHref` renvoie toujours une page (`L/creators/creator-href.ts:9-22`). La fenêtre, `getCastDetail` (`L/api/catalog.ts:70`) et sa clé (`L/api/keys.ts:321`) ne servent plus.
- **Proposition** : Supprimer, puis vérifier si la route API a encore un autre usage.
- **Bénéfice** : Environ 130 lignes en moins. Knip ne peut pas le voir.
- **Risques** : Confirmer que l'app mobile n'appelle pas la route.

#### RF-27 · Accueil et premiers pas

_P3 · impact moyen · effort M · risque faible · lot L32_

- **Constat** : Niveau d'XP calculé trois fois : `L/home/HomeStatPills.svelte:15-30`, `L/home/widgets/LevelStreakWidget.svelte:22-41`, `L/shell/sidebars/MenuSheet.svelte:81-90`. Périodes du classement : `L/home/WidgetConfigModal.svelte:102-106`, `L/home/widgets/FriendsPodiumWidget.svelte:28-32`, `R/leaderboard/+page.svelte:98-111`. Même script : `L/onboarding/OnboardingCard.svelte:15-40` et `L/onboarding/OnboardingWidget.svelte:26-49`.
- **Proposition** : `gamification/level-progress.svelte.ts`, `PERIOD_LABELS` commun, `onboarding/checklist.svelte.ts`.
- **Bénéfice** : Environ 80 lignes en moins.
- **Risques** : Aucun.

#### RF-28 · Deux tables de navigation

_P3 · impact moyen · effort M · risque faible · lot L32_

- **Constat** : `NAVIGATION` (`L/shell/navigation.ts:36-151`) et `MOBILE_DESTINATIONS` (`L/shell/navigation.ts:266-429`) redonnent lien, libellé, icône et condition.
- **Proposition** : Une table des destinations, deux listes d'identifiants.
- **Bénéfice** : Une nouvelle page se déclare une fois.
- **Risques** : Quelques entrées mobiles ne sont pas des pages.

#### RF-29 · Composants doublés dans social et critiques

_P2 · impact faible · effort S · risque faible · lot L24_

- **Constat** : Ligne d'activité : `L/profile/ProfileActivity.svelte:100-150` et `L/social/ActivityItem.svelte:28-73`. Texte dépliable : `L/reviews/ReviewCard.svelte:48-49,72-122` et `L/ui/ClampedText.svelte:19-67`, même animation recopiée.
- **Proposition** : `social/ActivityLine.svelte` ; `ReviewCard` emploie `ClampedText`.
- **Bénéfice** : Environ 90 lignes en moins.
- **Risques** : `ReviewCard` se déplie seule quand on arrive par un lien : ajouter cette option.

#### RF-30 · Phrases recollées par morceaux

_P2 · impact moyen · effort S · risque faible · lot L30_

- **Constat** : `R/admin/cache/+page.svelte:300,307,333-338` assemble des bouts de phrase traduits séparément, parenthèse fermante comprise. Toasts de succès avec un libellé de bouton : `R/settings/components/MfaSection.svelte:122,137` affiche « Désactiver » après avoir désactivé.
- **Proposition** : Des messages à paramètres.
- **Bénéfice** : Traduisible, et des confirmations qui disent ce qui s'est passé.
- **Risques** : Clés à créer dans les trois langues.

#### RF-31 · 🐛 Objectif de lecture chargé hors du cache

_P2 · impact moyen · effort S · risque faible · lot L08_

- **Constat** : `L/home/widgets/ReadingGoalWidget.svelte:19-21` et `L/books/ReadingGoalChip.svelte:13-15` appellent l'API dans un `$effect`, sans gestion d'erreur ni cache. Finir un livre ne met rien à jour.
- **Proposition** : `keys.books.readingGoal(year)` et `createApiQuery`.
- **Bénéfice** : Jauge à jour, une requête au lieu de deux.
- **Risques** : Aucun.

#### 5.3 Back (RB)

#### RB-01 · Résumé d'une œuvre à partir de sa cible : sept versions

_P1 · impact fort · effort M · risque moyen · lot L17_

> ✅ **Fait.** `resolveWorkSummaries` dans `apps/api/src/work/work-summary.queries.ts`, pour six des sept versions. L'export de compte garde la sienne : il passe par `DomainRegistry`, comme le demande l'ADR 0004.

- **Constat** : `A/lists/list.service.ts:1224-1353` et `A/reviews/review.service.ts:665-844` sont la même fonction, la seconde ajoutant saisons et épisodes. Variantes : `A/social/activity.service.ts:633-734`, `A/gamification/xp-subject.util.ts:302-417`, `A/chat/work-thread.service.ts:335-477`, `A/account/data-export.service.ts:751-776`, `A/work/work-href.util.ts:27-63`.
- **Proposition** : `apps/api/src/work/work-summary.queries.ts` → `resolveWorkSummaries(prisma, targets, { lang })`, renvoyant titre, image, année et chemin.
- **Bénéfice** : Environ 500 lignes en moins ; c'est aussi là que SH-01 rapporte le plus.
- **Risques** : Charger les saisons seulement si demandé, pour ne pas alourdir les listes. Commencer par listes et critiques.

#### RB-02 · Publication des événements d'une entrée : quatre copies

_P2 · impact moyen · effort M · risque faible · lot L19_

- **Constat** : `publishStatusChange` est identique au domaine près : `A/games/game-library.service.ts:266-289`, `A/books/book-library.service.ts:259-282`, `A/media/media-library.service.ts:768-791`, `A/music/music-library.service.ts:210-247`. Même chose pour la fin de cycle : `A/games/game-library.service.ts:210-236`, `A/books/book-library.service.ts:230-256`.
- **Proposition** : Fonctions libres dans `apps/api/src/work/entry-publish.util.ts`, sur le modèle d'`entry-lifecycle.util.ts`.
- **Bénéfice** : Environ 120 lignes en moins, et BG-41 réglé.
- **Risques** : Pas de classe de base (décision documentée).

#### RB-03 · Listes de sagas : trois copies

_P2 · impact moyen · effort M · risque faible · lot L19_

- **Constat** : `A/games/game-saga.service.ts:103-176`, `A/media/media-saga.service.ts:102-177`, `A/books/book-saga.service.ts:97-167`. Jeux et livres importent déjà `media/saga-progress.util.ts`.
- **Proposition** : `work/saga-list.util.ts` (regrouper, filtrer, trier) et déplacer `saga-progress.util.ts` dans `work/`.
- **Bénéfice** : Environ 150 lignes en moins ; un import inter-domaines supprimé.
- **Risques** : Garder les requêtes Prisma par domaine.

#### RB-04 · Notes, critiques et listes importées

_P2 · impact moyen · effort M · risque faible · lot L06_

- **Constat** : Notes : `A/import/sources/csv/csv.source.ts:511-557`, `A/import/sources/media/media-import.source.ts:706-735,780-790`, `A/import/sources/books/book-csv.source.ts:240-255,323-344`. Listes : `A/import/sources/csv/csv.source.ts:560-638` et `A/import/sources/media/media-import.source.ts:301-323,814-872`.
- **Proposition** : `import/import-review.writer.ts` et `import/import-list.writer.ts`.
- **Bénéfice** : Environ 180 lignes en moins.
- **Risques** : Conserver la règle « un titre de liste déjà pris est sauté ».

#### RB-05 · Révocation de session réécrite

_P2 · impact moyen · effort M · risque moyen · lot L18_

- **Constat** : `session-revocation.util.ts` existe, mais `A/auth/auth.service.ts:964-968,971-982,1014-1019,1023-1038,1042-1050,1147-1169` refait la même suite ; trois services reconstruisent ses dépendances (`A/auth/mfa.service.ts:46-52`, `A/auth/webauthn.service.ts:91-97`, `A/users/users.service.ts:102-108`).
- **Proposition** : Un `SessionRevocationService` injectable.
- **Bénéfice** : Impossible d'oublier de couper le temps réel ou le cache d'une session révoquée.
- **Risques** : Code de sécurité : test d'abord, PR isolée.

#### RB-06 · Contrôle Premium et jetons d'adresse dans `ee/`

_P2 · impact moyen · effort M · risque faible · lot L20_

- **Constat** : `requirePremium` identique quatre fois : `A/ee/arr/arr-feed.service.ts:178-187`, `A/ee/calendar/calendar-feed.service.ts:312-321`, `A/ee/social/activity-feed.service.ts:231-240`, `A/ee/subscriptions/subscriptions.service.ts:201-210`. Même cycle lire/créer/révoquer un jeton : `A/ee/arr/arr-feed.service.ts:128-176`, `A/ee/calendar/calendar-feed.service.ts:256-310`, `A/ee/social/activity-feed.service.ts:171-229`.
- **Proposition** : `EntitlementService.assertPremium(userId)` et `ee/url-token/url-token.service.ts`.
- **Bénéfice** : Environ 150 lignes en moins.
- **Risques** : `assertPremium` passe par `isEffectivelyPremium()`.

#### RB-07 · « Profil visible, sinon 404 » écrit cinq fois

_P2 · impact moyen · effort S · risque faible · lot L17_

- **Constat** : `A/social/profile.service.ts:58-82,271-283,300-312,321-331,367-379` et `A/social/follow.service.ts:46-66`. Seul `block` (`A/social/follow.service.ts:345-356`) saute la règle qui rend un compte fantôme introuvable.
- **Proposition** : `visibleTarget(viewerId, username)` dans `VisibilityService`.
- **Bénéfice** : Une règle de confidentialité, un endroit.
- **Risques** : Pour `block`, voir D7.

#### RB-08 · Relations demandées une par une

_P2 · impact moyen · effort M · risque moyen · lot L17_

- **Constat** : `getRelations` (`A/social/visibility.service.ts:161`) répond pour N auteurs en quatre requêtes, mais `A/lists/list.service.ts:412-422,480-494` et `A/reviews/review.service.ts:1110-1133` appellent `getRelation` en boucle.
- **Proposition** : Employer la version groupée.
- **Bénéfice** : Supprime un coût en N requêtes sur les listes d'une œuvre et d'un profil.
- **Risques** : Vérifier le mode « aperçu du profil », géré dans la version groupée.

#### RB-09 · « Est-ce dans ma bibliothèque ? » trois fois

_P2 · impact moyen · effort S · risque faible · lot L17_

- **Constat** : `A/chat/chat.service.ts:1161-1212`, `A/chat/work-thread.service.ts:480-514`, `A/comments/comment.service.ts:775-854` (pour une seule œuvre).
- **Proposition** : `work/owned-works.queries.ts` → `ownedTargets(prisma, userId, targets)`.
- **Bénéfice** : Environ 90 lignes en moins.
- **Risques** : La variante des messages évite les requêtes vides : garder ce comportement.

#### RB-10 · Modération dans un contrôleur

_P2 · impact fort · effort M · risque moyen · lot L21_

- **Constat** : `A/admin/admin-reports.controller.ts:173-285,289-438,445-605` : transactions, retraits et notifications. Deux chemins, `takeDown` et `decide`, lisent et valident le signalement séparément. Chiffres recalculés dans `A/admin/admin-social-stats.service.ts:140-180` et `A/admin/admin-reports.controller.ts:104-151`.
- **Proposition** : `admin/moderation-action.service.ts` et `reports/report-figures.queries.ts`.
- **Bénéfice** : Une seule façon de clore un signalement ; testable sans HTTP.
- **Risques** : Actes à portée juridique : aucune modification des traces écrites.

#### RB-11 · Autres contrôleurs admin qui parlent à la base

_P3 · impact moyen · effort M · risque faible · lot L21_

- **Constat** : `A/admin/admin-users.controller.ts:127-251,265-289,431-458,468-560,665-704` (718 l.), `A/admin/admin-push.controller.ts:54-73,122-211`, `A/admin/admin-imports.controller.ts:96-224`, `A/admin/public-stats.controller.ts:29-75`.
- **Proposition** : Déplacer dans les services, en commençant par la liste des comptes (BG-15).
- **Bénéfice** : Contrôleurs minces, comme dans les autres modules.
- **Risques** : Aucun ; mécanique.

#### RB-12 · Vérification de jeton : HTTP et temps réel

_P2 · impact moyen · effort S · risque moyen · lot L18_

- **Constat** : `A/auth/guards/jwt-auth.guard.ts:89-116` et `A/events/events.gateway.ts:162-178` vérifient séparément signature, session et suspension. Deux gardes par jeton fixe sont jumeaux : `A/admin/public-stats.guard.ts:17-41` et `A/metrics/metrics.guard.ts:20-37`.
- **Proposition** : `AccessTokenService.verify(token)` et une fabrique `bearerSecretGuard(settingName)`.
- **Bénéfice** : Une règle d'accès ajoutée vaut aussi pour le temps réel.
- **Risques** : Sécurité : même exigence que RB-05.

#### RB-13 · Détection des sorties : jeux et albums jumeaux

_P2 · impact moyen · effort M · risque faible · lot L33_

- **Constat** : `A/notifications/notification.service.ts:635-696` et `A/notifications/notification.service.ts:702-764` ; les scans d'épisodes de tous et d'un seul compte (`A/notifications/notification.service.ts:201-341,790-904`).
- **Proposition** : `notifications/release-scan.service.ts`, un scan paramétré.
- **Bénéfice** : Le plus gros morceau de `notification.service.ts` (1303 l.) sort du fichier.
- **Risques** : Avec CT-06.

#### RB-14 · Avancement d'une série : version unitaire et version groupée

_P2 · impact moyen · effort S · risque faible · lot L19_

- **Constat** : `A/media/media-progress.service.ts:491-539` refait `A/media/media-progress.service.ts:372-485` pour une entrée ; `A/media/media-entries.util.ts:100-111` et `A/media/status.util.ts:72-80` refont le même calcul de base.
- **Proposition** : L'unitaire appelle le groupé avec un seul identifiant.
- **Bénéfice** : Environ 50 lignes en moins sur un calcul central.
- **Risques** : Aucun.

#### RB-15 · Dépendances entre couches invisibles au test

_P2 · impact moyen · effort S · risque faible · lot L19_

- **Constat** : Quatre bibliothèques importent `stats/pile.util` (`A/games/game-library.service.ts:54-59`, `A/books/book-library.service.ts:54-59`, `A/music/music-library.service.ts:34-35`, `A/media/media-library.service.ts:53`), et `A/work/dto/bulk-entries.dto.ts:15` importe `saved-views`. `module-layers.spec` ne lit que les `*.module.ts`.
- **Proposition** : Déplacer `pile.util.ts` et `SavedViewFiltersBody` dans `work/`, puis étendre le test aux imports de fichiers.
- **Bénéfice** : La règle de couches devient vraie, pas seulement pour les modules.
- **Risques** : L'extension du test peut révéler d'autres écarts : la faire en second.

#### RB-16 · Conversions en DTO au bas des services

_P3 · impact faible · effort S · risque faible · lot L31_

- **Constat** : `A/books/book-library.service.ts:1101-1140`, `A/music/music-library.service.ts:920-959`, `A/games/game-library.service.ts:1020-1047`, `A/books/book-session.service.ts:881-899`, `A/media/media-progress.service.ts:553-594`.
- **Proposition** : `<sujet>.mapper.ts`, convention déjà suivie ailleurs.
- **Bénéfice** : Services raccourcis, conventions homogènes.
- **Risques** : Aucun.

#### RB-17 · Découper `auth.service.ts` (1470 l.)

_P2 · impact fort · effort L · risque moyen · lot L31_

- **Constat** : Sessions (`A/auth/auth.service.ts:851-957,964-1050`), second facteur (`A/auth/auth.service.ts:504-788`), jetons (`A/auth/auth.service.ts:341-407,1059-1180`), conversion (`A/auth/auth.service.ts:1411-1470`).
- **Proposition** : `session.service.ts`, `mfa-login.service.ts`, `auth-token.service.ts`.
- **Bénéfice** : Chaque parcours se relit seul.
- **Risques** : Après RB-05.

#### RB-18 · Découper `chat.service.ts` (1752 l., le plus gros de l'API)

_P3 · impact moyen · effort L · risque faible · lot L31_

- **Constat** : Requêtes et conversions (`A/chat/chat.service.ts:55-233,1617-1751`), conversations (`A/chat/chat.service.ts:253-371,903-997`), cartes d'un message (`A/chat/chat.service.ts:1228-1374`).
- **Proposition** : `chat.queries.ts`, `message.mapper.ts`, `conversation.service.ts`, `message-card.service.ts`.
- **Bénéfice** : Lisibilité.
- **Risques** : Mécanique ; éviter en parallèle d'une évolution des messages.

#### RB-19 · Découper les services sociaux

_P3 · impact moyen · effort L · risque faible · lot L31_

- **Constat** : `review.service` (1391 l. ; votes 173-340), `list.service` (1368 l. ; membres 851-1061), `comment.service` (1241 l. ; mentions et notifications 1033-1198), `users.service` (1100 l. ; `deletionSummary` 829-1022, 48 comptages dans un tuple).
- **Proposition** : `review-vote.service.ts`, `list-member.service.ts`, `comment-notifier.service.ts`, `account-deletion-summary.service.ts` (un objet nommé, pas un tuple).
- **Bénéfice** : `deletionSummary` est le plus fragile : une ligne insérée décale tout. Commencer par lui.
- **Risques** : Après RB-01, qui retire déjà 300 lignes.

#### RB-20 · Découper les bibliothèques

_P3 · impact moyen · effort L · risque faible · lot L31_

- **Constat** : `A/books/book-library.service.ts:875-1098` (lectures, objectif), `A/games/game-library.service.ts:935-1017` (parties), `A/media/media-episodes.service.ts:676-935` (lots), `A/music/music-library.service.ts:652-773` (réécoutes).
- **Proposition** : `book-reading.service.ts`, `reading-goal.service.ts`, `playthrough.service.ts`, `media-watch-batch.service.ts`, `relisten.service.ts`.
- **Bénéfice** : Même découpage dans les quatre domaines.
- **Risques** : Après RB-02.

#### RB-21 · Découper les fournisseurs

_P3 · impact moyen · effort L · risque faible · lot L31_

- **Constat** : `A/games/providers/igdb.provider.ts:362-546,914-1139` (1530 l.), `A/media/providers/tmdb.provider.ts:680-770,774-1040` (1120 l.), `A/media/providers/tmdb.mapper.ts:605-945,1020-1078` (1106 l.).
- **Proposition** : Conversion dans `igdb.mapper.ts`, créateurs dans `tmdb-creator.provider.ts` et `tmdb-creator.mapper.ts`.
- **Bénéfice** : Conversions testables sans réseau.
- **Risques** : Après HL-09.

#### RB-22 · Export du compte et sources d'import

_P3 · impact moyen · effort L · risque faible · lot L31_

- **Constat** : `buildExport` fait 717 lignes à lui seul (`A/account/data-export.service.ts:28-744`). `media-import.source` (1087 l. ; écriture 491-959), `csv.source` (1033 l. ; conversion 703-1033), `A/import/import-job.service.ts:160-230,556-636`.
- **Proposition** : Une fonction par section d'export ; `media-import.writer.ts`, `csv-row.mapper.ts`, `import-run.service.ts`.
- **Bénéfice** : Ajouter une donnée à l'export (obligation RGPD) devient simple.
- **Risques** : Comparer un export complet avant et après.

#### RB-23 · Découper statistiques et accueil

_P3 · impact moyen · effort M · risque faible · lot L31_

- **Constat** : `onThisDay` (`A/stats/home-stats.service.ts:184-450`, 267 l.), `getVideoStats` (`A/stats/stats.service.ts:223-382`).
- **Proposition** : `on-this-day.service.ts` et `video-stats.service.ts`.
- **Bénéfice** : Fonctions relisibles.
- **Risques** : Après BG-26.

#### RB-24 · Branches jumelles dans la minuterie et le paquet de départ

_P3 · impact faible · effort S · risque faible · lot L19_

- **Constat** : `A/session-timer/session-timer.service.ts:170-198` refait deux fois le contrôle de propriété ; `A/starter/starter.service.ts:235-264,351-393` répète la même requête pour trois domaines.
- **Proposition** : `assertEntryOwnership` existant ; une table par type de carte.
- **Bénéfice** : Environ 60 lignes en moins.
- **Risques** : Rester en requêtes typées : si les delegates imposent des transtypages, ne pas le faire.

#### RB-25 · Code mort et gardes sans objet dans l'API

_P2 · impact faible · effort S · risque faible · lot L23_

- **Constat** : `pagesRead` et `trackedMinutes` calculés par `A/common/session-aggregate.util.ts:11-48`, alors que ses appelants (`A/books/book-library.service.ts:906-910`, `A/books/book-session.service.ts:419-431,491-517`) ne lisent que `currentPage` et `completionSuggested`. Second test « ce n'est pas un film » dans `A/stats/stats.service.ts:464,502`. Paramètre `source` jamais lu dans `A/games/game-item.service.ts:172`, `A/books/book-item.service.ts:164,204`, `A/music/music-item.service.ts:308,336,362`.
- **Proposition** : Retirer les deux premiers. Pour `source`, trancher : un commentaire de `game-item.service.ts` le présente comme un emplacement réservé à une seconde source.
- **Bénéfice** : Moins de fausses pistes.
- **Risques** : Vérifier chaque appelant : Knip ne voit pas ces cas.

#### RB-26 · 25 méthodes `sendX` de même forme

_P3 · impact moyen · effort M · risque faible · lot L33_

- **Constat** : `A/mail/mail.service.ts:263-675`. Les modèles répètent leurs styles en ligne (`A/mail/templates/account.ts:333-353,355-375`), et `A/mail/mail-gallery.ts:7-48` reprend les imports de `A/mail/mail.service.ts:29-70`.
- **Proposition** : Un registre `template → { subject, render }` et `send(to, name, params)`, que la galerie parcourt.
- **Bénéfice** : Un nouvel e-mail apparaît dans la galerie sans y penser.
- **Risques** : Garder le typage des paramètres par modèle.

#### RB-27 · Rang d'un revisionnage ou d'une réécoute

_P3 · impact faible · effort S · risque faible · lot L33_

- **Constat** : `A/public-api/v1/history-v1.service.ts:314-330` et `A/public-api/v1/history-v1.service.ts:587-603` sont identiques au nom de table près.
- **Proposition** : `rankWithin(rows, key)` dans le même fichier.
- **Bénéfice** : Environ 15 lignes en moins.
- **Risques** : Aucun.

#### 5.4 Transverse (RT)

#### RT-01 · Renvois vers des ADR qui n'existent plus sous ce numéro

_P1 · impact moyen · effort S · risque faible · lot L23_

- **Constat** : « 0007 » au lieu de 0005 : `.github/workflows/ci.yml:186`, `.github/workflows/docs.yml:49`, `apps/docs/astro.config.mjs:26`, `apps/web/tsconfig.json:6`, `apps/web/vite.config.ts:90`, `packages/shared/tsconfig.json:8`. « 0013 » au lieu de 0005 : `A/common/shared-contracts.spec.ts:5`, `apps/web/scripts/generate-contracts.mjs:3`. « 0010 » : `A/music/music-library.service.ts:207`.
- **Proposition** : Corriger les numéros. Laisser les migrations déjà appliquées telles quelles.
- **Bénéfice** : Le CLAUDE.md demande de lire l'ADR concerné avant d'agir : encore faut-il tomber sur le bon.
- **Risques** : Aucun.

#### RT-02 · Commentaires faux ou détachés de leur code

_P2 · impact faible · effort S · risque faible · lot L23_

- **Constat** : `A/media/airing-status.util.ts:10-14` et `A/media/status.util.ts:6-10` parlent d'un dossier `catalog/` disparu ; deux blocs de documentation empilés dans `A/media/media-saga.service.ts:36-41` ; le commentaire de `A/media/media-progress.service.ts:98-102` décrit une autre méthode ; `A/books/book-library.service.ts:93-95` précède une ligne vide ; français dans `L/shell/navigation.ts:19-27`.
- **Proposition** : Corriger ou supprimer.
- **Bénéfice** : Un commentaire faux coûte plus qu'un commentaire absent.
- **Risques** : Aucun.

#### RT-03 · Compétences d'agent en double et divergentes

_P2 · impact faible · effort S · risque faible · lot L23_

- **Constat** : `.agents/skills` et `.claude/skills` contiennent les six mêmes dossiers ; `add-locale`, `quackback-ticket` et `version-bump` ont divergé.
- **Proposition** : Garder `.claude/skills` et faire de l'autre un lien symbolique, ou le supprimer si aucun outil ne le lit.
- **Bénéfice** : Un agent ne suit plus une procédure de version périmée.
- **Risques** : Vérifier d'abord quel outil lit `.agents`.

#### RT-04 · Le barrel `lib/api/client.ts`

_P3 · impact faible · effort M · risque faible · lot L23_

- **Constat** : 22 lignes de réexport, importées par 162 fichiers.
- **Proposition** : Importer le module du domaine, avec une règle ESLint et une transformation automatique.
- **Bénéfice** : Dépendances lisibles. Gain technique faible : l'élagage fait déjà le travail.
- **Risques** : Gros diff, aucun effet pour l'utilisateur : le faire un jour calme ou pas du tout.

#### RT-05 · Règle ESLint `no-unused-vars` de sévérité différente

_P3 · impact faible · effort S · risque faible · lot L23_

- **Constat** : Avertissement dans `eslint.config.base.mjs:56`, erreur dans `apps/web/eslint.config.mjs:151`.
- **Proposition** : Erreur dans la base, et retirer la surcharge du web.
- **Bénéfice** : Une règle.
- **Risques** : Quelques corrections possibles côté API.

#### RT-06 · Motif redondant dans la configuration de Knip

_P3 · impact faible · effort S · risque faible · lot L23_

- **Constat** : `.knip.json:18` déclare `src/main.ts`, que Knip trouve seul : c'est le seul conseil qu'il émet.
- **Proposition** : Retirer la ligne.
- **Bénéfice** : Sortie de Knip vide.
- **Risques** : Aucun.

#### RT-07 · Versions répétées des outils de test

_P3 · impact faible · effort S · risque faible · lot L23_

- **Constat** : `vitest` et `@vitest/coverage-v8` déclarés dans trois paquets : `apps/api/package.json:86,91`, `apps/web/package.json:73,83`, `packages/shared/package.json:58-59`.
- **Proposition** : `catalog:` de pnpm.
- **Bénéfice** : Montée de version en une ligne. Préventif : les versions concordent.
- **Risques** : Vérifier que Dependabot suit les catalogues.

## 5. Quick wins

Effort S et risque faible, sauf mention. Dans l'ordre conseillé :

| Piste        | Ce que ça règle                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------- |
| BG-01        | Suppression de masse hors de la sélection affichée                                                |
| BG-02        | Inscription bloquée en auto-hébergement                                                           |
| BG-03        | Spoiler sur l'écran verrouillé                                                                    |
| BG-12        | Sélecteur d'œuvre cassé après une recherche                                                       |
| BG-04        | Neuf écrans qui échouent en silence                                                               |
| BG-07        | Statut des séries faux dans les statistiques, l'export et l'import (risque moyen : export public) |
| BG-10        | Lot interrompu par une œuvre non sortie                                                           |
| BG-09        | Relectures importées qui gonflent l'objectif annuel                                               |
| CT-02        | Seuils d'XP écrits deux fois                                                                      |
| HL-01        | Recherches sensibles aux accents                                                                  |
| BG-06        | Désinscription rejouée                                                                            |
| BG-19, BG-20 | Pause et filtres manquants à l'écran                                                              |
| HL-08        | Erreur 500 sur un filtre inconnu                                                                  |
| RT-01        | Renvois vers des ADR inexistants                                                                  |

## 6. Plan d'exécution

Chaque lot est une PR fusionnable seule. Un lot marqué « ≥ 2 PR » se découpe par fichier ou par domaine, sans ordre imposé entre ses morceaux.

| Lot | Contenu                                              | Pistes                                                                                                  | Dépend de                      |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------ |
| L01 | Filtre de prêt dans les actions groupées et les vues | BG-01                                                                                                   | —                              |
| L02 | Inscription sans textes juridiques                   | BG-02                                                                                                   | —                              |
| L03 | Extrait de commentaire et spoiler                    | BG-03                                                                                                   | —                              |
| L04 | Statut calculé des séries                            | BG-07                                                                                                   | —                              |
| L05 | Imports et lots : résultats justes                   | HL-14, BG-08, BG-09, BG-10, BG-16, BG-31                                                                | —                              |
| L06 | Imports : code commun (≥ 2 PR)                       | HL-12, HL-13, RB-04                                                                                     | L05                            |
| L07 | Erreurs toujours visibles                            | BG-04, BG-05, BG-21, RF-12                                                                              | —                              |
| L08 | Cache et invalidations                               | BG-06, BG-11, BG-12, BG-19, BG-20, RF-31                                                                | —                              |
| L09 | Règles d'XP et de note                               | SH-05, CT-02                                                                                            | —                              |
| L10 | Chemins, pseudos, lecture d'adresses (≥ 2 PR)        | SH-01, SH-03, TY-04, BG-14                                                                              | D5                             |
| L11 | Progression et séances de lecture                    | SH-02, BG-24                                                                                            | —                              |
| L12 | Limites de saisie                                    | SH-04, SH-08, BG-40                                                                                     | L10 pour SH-08                 |
| L13 | Écriture des notes                                   | BG-13, BG-42                                                                                            | D1 pour BG-42                  |
| L14 | Paramètres de requête de l'API                       | HL-07, HL-08, CT-08, BG-15, BG-39                                                                       | —                              |
| L15 | Dates, durées et pluriels du web (≥ 2 PR)            | HL-02, HL-03, HL-04, HL-05, CT-01                                                                       | —                              |
| L16 | Recherche                                            | HL-01, BG-17                                                                                            | —                              |
| L17 | Résumé d'œuvre et visibilité (≥ 2 PR)                | BG-35, RB-01, RB-07, RB-08, RB-09                                                                       | L10 conseillé, D7 pour `block` |
| L18 | Sessions et appareils (≥ 2 PR)                       | SH-13, CT-04, BG-32, RB-05, RB-12                                                                       | D6 pour SH-13                  |
| L19 | Bibliothèques côté API (≥ 2 PR)                      | HL-11, TY-06, TY-07, BG-23, BG-29, BG-30, BG-41, RB-02, RB-03, RB-14, RB-15, RB-24                      | L09 pour TY-06, L14 pour TY-07 |
| L20 | Jetons et flux                                       | HL-10, BG-33, RB-06                                                                                     | —                              |
| L21 | Modération et administration API (≥ 2 PR)            | HL-15, HL-23, TY-09, RB-10, RB-11                                                                       | L14                            |
| L22 | Contenu de `packages/shared`                         | SH-06, SH-07, SH-09, SH-10, SH-11, SH-12, SH-14, SH-15, SH-16                                           | L12                            |
| L23 | Documentation, configuration, code mort (≥ 2 PR)     | RF-26, RB-25, RT-01, RT-02, RT-03, RT-04, RT-05, RT-06, RT-07                                           | —                              |
| L24 | Briques communes du web (≥ 2 PR)                     | HL-06, HL-16, HL-17, HL-18, HL-19, HL-21, HL-22, CT-05, CT-09, TY-03, TY-08, RF-11, RF-13, RF-24, RF-29 | L01 pour HL-21, L15            |
| L25 | Panneaux de recherche                                | RF-01                                                                                                   | L08                            |
| L26 | Fiches d'œuvre (≥ 2 PR)                              | CT-11, RF-07, RF-08, RF-09, RF-18                                                                       | L08, L23 pour CT-11            |
| L27 | Listes admin                                         | CT-07, BG-22, RF-16, RF-20, RF-23                                                                       | —                              |
| L28 | Messages et commentaires (≥ 2 PR)                    | BG-28, RF-03, RF-04, RF-05                                                                              | L16                            |
| L29 | Bibliothèque web (≥ 2 PR)                            | TY-05, BG-27, RF-02, RF-10                                                                              | L01                            |
| L30 | Connexion et réglages (≥ 2 PR)                       | HL-20, CT-10, BG-38, RF-14, RF-21, RF-22, RF-30                                                         | —                              |
| L31 | Découpe des services API (une PR par fichier)        | HL-09, CT-03, TY-01, TY-02, RB-16, RB-17, RB-18, RB-19, RB-20, RB-21, RB-22, RB-23                      | L17, L18, L19                  |
| L32 | Découpe des écrans web (une PR par fichier)          | RF-06, RF-17, RF-19, RF-25, RF-27, RF-28                                                                | L07, L24                       |
| L33 | Notifications et e-mails                             | CT-06, BG-34, BG-36, RB-13, RB-26, RB-27                                                                | —                              |
| L34 | Statistiques et calendrier                           | BG-18, BG-25, BG-26, BG-37                                                                              | D2, D3                         |
| L35 | Page d'accueil publique                              | RF-15                                                                                                   | D8                             |

**Ordre conseillé** : L01 à L03 tout de suite, puis L04, L05, L07 à L09. Ensuite L10, qui simplifie L12, L17 et L26. Les découpes (L31, L32) en dernier.

### Décisions à prendre

|     | Question                                                                   | Recommandation                                                                                                                                          |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Une note de 0 est-elle une barre à part ? (BG-42)                          | Oui : 11 barres, comme les critiques.                                                                                                                   |
| D2  | « Mon année » : réécoutes, épisodes spéciaux, fuseau ? (BG-26)             | Réécoutes comptées, spéciaux exclus, année dans le fuseau du compte.                                                                                    |
| D3  | Le calendrier masque-t-il les séries si le domaine est désactivé ? (BG-25) | Oui, comme les jeux et les albums.                                                                                                                      |
| D4  | Rattraper les imports passés ? (BG-08, BG-09)                              | Oui pour les jeux : créer une partie par entrée terminée qui n'en a pas. Non pour les livres : une date importée ne se distingue pas d'une date saisie. |
| D5  | Quels caractères dans un pseudo ? (SH-03)                                  | Lettres, chiffres, `.`, `_`, `-` pour les nouveaux choix ; les anciens restent valides.                                                                 |
| D6  | Changer la clé d'appareil ? (SH-13)                                        | Oui, en reconnaissant l'ancienne clé pendant quelques mois.                                                                                             |
| D7  | Bloquer un compte fantôme répond-il 404 ? (RB-07)                          | Oui, sauf si une relation ou un échange existe déjà.                                                                                                    |
| D8  | La V1 de la page d'accueil disparaît-elle bientôt ? (RF-15)                | Si oui, la supprimer sans rien factoriser.                                                                                                              |

Autre choix produit, sans piste associée : une critique Goodreads ou StoryGraph est importée en **note privée** (`A/import/sources/books/goodreads.parser.ts:49,102-110`), alors que celles de Letterboxd et du CSV deviennent des critiques. C'est documenté dans le code ; à confirmer.

## 7. Points écartés

| Sujet                                                                              | Pourquoi ne rien faire                                                                                                  |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Classe de base pour les quatre bibliothèques, ou repository générique              | Refusé par les ADR : les delegates Prisma imposeraient des transtypages. Des fonctions libres suffisent (RB-02, RB-03). |
| Schémas zod ou DTO dans `packages/shared`                                          | Contraire à l'ADR 0005 : la classe Nest est le contrat, l'OpenAPI type le web.                                          |
| Partager le repli d'accents                                                        | Celui de l'API suit le `translate()` SQL. Une fonction par app (HL-01).                                                 |
| `DAY_MS` dans `packages/shared`                                                    | Ce n'est pas une règle métier. Une constante par app (CT-01).                                                           |
| Fusionner `utcDateKey` (API) et `localDateInput` (web)                             | Deux notions : jour UTC et jour de l'utilisateur.                                                                       |
| Les 9 `as unknown as` restants                                                     | Isolés et bornés : WebAuthn, clés typées, lecture d'images. Aucun ne masque un désaccord constaté.                      |
| Quatre `bucketize…` séparés par domaine                                            | Des `switch` exhaustifs, vérifiés par le compilateur. SH-09 seulement si un statut change.                              |
| Écrivains d'import fusionnés                                                       | Les tables et les règles diffèrent. Seuls notes et listes se partagent (RB-04).                                         |
| Relation d'amitié calculée de deux façons                                          | Voulu : l'une lit la base, l'autre une relation déjà chargée.                                                           |
| Formats de chiffrement AES-GCM distincts                                           | Données déjà écrites ; unifier demanderait une migration sans bénéfice.                                                 |
| Limiteurs d'export et copies de messages d'alerte                                  | Ressemblance de forme, règles différentes.                                                                              |
| Table d'erreurs `api/errors.ts`, `settings/nav.ts` (1 178 l.), `enums.ts` (914 l.) | Longs mais déclaratifs : les découper ne rend rien plus clair.                                                          |
| `HomeWidget.svelte` et ses 21 branches                                             | Correspondance type → composant, bien typée. Une table dynamique perdrait ce typage.                                    |
| Textes juridiques et vitrine de composants admin                                   | Texte versionné ; duplication voulue.                                                                                   |
| Libellés d'événements de sécurité, côté compte et côté admin                       | Formulations volontairement différentes, deux tables exhaustives.                                                       |
| Coque unique pour les trois vues de messagerie                                     | Trois mises en page réelles ; seules les données se partagent (RF-05).                                                  |
| Migrer les 342 durées d'animation d'un coup                                        | Diff énorme, gain nul par ligne. Corriger les 6 oublis et bloquer les nouveaux (HL-06).                                 |
| Copies d'ADR dans les migrations appliquées                                        | Une migration appliquée ne se modifie pas.                                                                              |
| Bibliothèques navigateur déclarées en `dependencies` du web                        | Sans effet : l'app est construite en fichiers statiques.                                                                |

### Suites de l'audit d'octobre

- **Fait depuis** : préfixe `/app` manquant dans des liens, `prisma-error` et pagination communes, sessions livre et jeu regroupées dans un dock, `packages/shared` découpé en quatre entrées, version de la documentation alignée.
- **Toujours ouvert et repris ici** : chemins (SH-01), progression des livres (SH-02), accents (HL-01), dates (HL-02), pluriels (HL-05), animations (HL-06), barrel de l'API (RT-04), découpes (L31, L32).

### Limites de cet audit

- Aucun défaut n'a été reproduit dans une application lancée.
- Les textes juridiques n'ont été que survolés ; `InstanceSurveyDialog.svelte` et la fin de la page « Ce que nous savons de vous » n'ont pas été lus en entier.
- `apps/docs`, `apps/mobile` et `docker/` ont été vus pour la cartographie et la configuration, pas audités ligne à ligne.

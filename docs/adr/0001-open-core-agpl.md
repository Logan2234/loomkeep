# ADR 0001 — Open-core sous AGPL, premium dans `ee/`

- **Statut :** Acceptée
- **Date :** 24/09/2026
- **Décideurs :** @Logan2234
- **Origine :** [loomkeep-roadmap#7 (LK-X10)](https://github.com/Logan2234/loomkeep-roadmap/issues/7)

## Décision

**Le cœur est sous AGPLv3, et les fonctionnalités premium entières vivent
dans un dossier `ee/` du même dépôt, sous licence commerciale
([LICENSE-EE](../../LICENSE-EE)).** Le premium se vend comme un service
géré, et reste installable en auto-hébergement avec une clé de licence
annuelle vérifiée hors ligne. Ce que ça implique pour l'offre et les CGV :
[docs/premium-positioning.md](../premium-positioning.md).

### Ce qui va dans `ee/`

- **Dans `ee/`** (`apps/api/src/ee`, `apps/web/src/lib/ee`) : les
  fonctionnalités premium entières. À ce jour : l'abonnement iCal, le flux
  RSS/Atom des épisodes sortis, les styles de navigation Dock et Board, les
  stats avancées.
- **Les stats avancées passent par un point d'extension** : le cœur calcule
  les champs gratuits ; `ee/stats` calcule les autres et se transmet à
  `AdvancedStatsHolder` au démarrage. Mêmes routes, mêmes DTO : sans `ee/`, le web reçoit la forme verrouillée.
- **Dans le cœur** : les quotas et paliers des fonctionnalités gratuites, les
  domaines en accès anticipé, et la table `UserEntitlement` (le schéma n'est
  pas la valeur).

### Règles techniques

- **Le cœur n'importe jamais `ee/`** (ESLint côté API) : seul `app.module.ts`
  enregistre `EeModule`, et le cœur fonctionne seul.
- **Chaque contrôleur `ee/` porte `EeLicenseGuard`** : sans licence, ses
  routes répondent 404. Seul `EeStatusController` (`GET /api/ee/status`) n'en
  a pas : c'est par lui que le web apprend que l'instance n'a pas de licence.
- **Le web** verrouille un écran `ee/` avec `useEeLock()` : pour un compte non
  premium, et sur une instance sans licence.
- **Sur l'instance hébergée, le premium est par compte**
  (`isEffectivelyPremium`). **Une clé auto-hébergée rend premium toute
  l'instance** (`instanceWide`, option `--instance`) : un foyer n'achète pas
  des sièges. `ee/` transmet cette vérification à `EntitlementService` au
  démarrage (`setInstancePremiumSource`).

### La clé de licence

- Une charge JSON (`licensee`, `expiresAt`) signée en Ed25519, vérifiée hors
  ligne au démarrage avec la clé publique embarquée (`LICENSE_PUBLIC_KEY`).
  Variable : `LOOMKEEP_LICENSE_KEY`. Pas de contrôle en ligne.
- Annuelle, réémise à chaque paiement, avec 14 jours de grâce. À expiration,
  `ee/` se désactive sans toucher aux données.
- Tant que le premium n'est pas appliqué (`isPremiumEnforced`, faux jusqu'au
  lancement ; la variable `PREMIUM_FEATURES_ENABLED` ne sert qu'au
  développement), `ee/` reste actif partout
  sans clé : personne ne peut encore en acheter.
- La clé privée ne quitte jamais la machine de Logan
  (`~/.loomkeep/license-signing-key.pem`, sauvegardée hors ligne : la perdre
  invalide toutes les clés émises). Signer :
  `pnpm --filter @loomkeep/api ee:license sign <clé privée> <titulaire> <expiration>`.
- L'instance hébergée et le développement local suivent le même chemin, avec
  une clé longue que Logan se signe ; les tests n'en ont pas besoin (premium
  non appliqué).

## Contexte

Développé dans un dépôt AGPL, le code premium serait distribué comme le
reste. Trois emplacements ont été comparés :

- **Tout AGPL**, avec un garde sur les droits : le code premium est libre
  de droit pour tous.
- **Un module dans un dépôt privé** (façon Grafana Enterprise) : un
  non-payeur n'a pas le code, mais il faut deux dépôts, deux builds, un
  registre d'images privé et une génération OpenAPI séparée, pour un
  développeur seul. Et le code du front se télécharge de toute façon.
- **Un dossier `ee/` sous licence commerciale** (façon Cal.com, GitLab) :
  retenu. Le vrai frein au contournement, maintenir un fork à chaque version,
  vaut autant qu'avec un module privé, et la protection juridique est réelle.

## Conséquences

- Un CLA ([CLA.md](../../CLA.md)) est demandé avant toute contribution
  extérieure : sans lui, une contribution reçue sous AGPL seulement ne
  pourrait pas être combinée avec `ee/`.
- Le code `ee/` est visible de tous : la protection est juridique et la
  friction de maintenance, pas technique.
- Une fonctionnalité premium entière va dans `ee/` ; un quota d'une
  fonctionnalité gratuite reste dans le cœur.

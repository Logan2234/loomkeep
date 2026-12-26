# ADR 0009 — Les feature flags vivent dans Loomkeep, sans Unleash

- **Statut :** Acceptée
- **Date :** 25/12/2026
- **Décideurs :** @Logan2234

## Décision

**Un feature flag est un réglage temporaire de la page Admin › Feature flags,
enregistré dans `InstanceSettings` et supprimé une fois le déploiement
progressif terminé.** C'est l'admin qui décide. La configuration permanente
reste dans Admin › Réglages.

- Un flag a sa colonne, sa route (`admin/feature-flags`, authentification
  récente pour écrire) et son champ sur la page. Pas de moteur générique, ni de
  variable d'environnement.
- Le premier, l'interface V2 (les e-mails des comptes qui l'avaient), est parti
  avec la V1. Sans flag en cours, la page reste et le dit ; la route de l'API
  revient avec le prochain.
- L'ancien flag `premium-features` n'en est pas un : la production ne l'a
  jamais activé. `PREMIUM_FEATURES_ENABLED` sert à voir les écrans verrouillés
  en développement. Au lancement du premium, la variable et
  `isPremiumEnforced` disparaissent : le premium est toujours appliqué.

## Contexte

Unleash ne portait plus que ces deux flags, pour un serveur, une base, un
sous-domaine exposé à chaque navigateur et deux SDK.

## Conséquences

- Plus de stratégies Unleash (pourcentage, contraintes) ni de coupe-circuit à
  chaud générique. Couper le site passe par la page de maintenance.
- La liste se lit en mémoire, comme les autres réglages : elle suppose le
  processus unique de l'[ADR 0002](0002-one-api-process.md).
- Un e-mail qui change sort le compte de la liste.

# Backend de démonstration retenu

Ce périmètre est gelé pour la première présentation de SIPER. Le frontend devra consommer uniquement ces contrats stables ; les extensions non listées restent hors démonstration.

## Inclus

- plateforme : santé, corrélation, permissions, audit, idempotence, pagination et erreurs publiques ;
- authentification locale : comptes humains/service, sessions opaques, révocation, verrouillage anti-brute-force et administration ;
- organisation : organisation, établissements, départements, postes et adhésions ;
- RH cœur : employés, contrats, présence, congés, dépendants et rapport d'effectif ;
- parcours SIRH démontrables : recrutement, onboarding, documents, offboarding, temps/congés, performance, formation, frais et planification ;
- contrôle opérationnel : workflows, notifications in-app, bulk CSV pris en charge, webhooks signés, rétention, legal holds et demandes de conformité ;
- paie : uniquement la fondation neutre et le registre de règlement RDC, jamais un calcul légal.

## Hors périmètre de la présentation

- calcul de paie, fiscalité ou cotisations RDC ;
- fournisseurs externes réels : email, SMS, push, S3, antivirus, signature électronique, comptabilité ou paie ;
- données réelles, secrets de production et appels bancaires ;
- procédures VPS de production, sauvegardes et restauration live.

## Critère d'acceptation

```bash
npm run build
npm run lint
npm run api:lint
npm run demo:verify
```

`npm run dev:demo` démarre une base PGlite isolée, charge les fixtures synthétiques et écrit les sessions temporaires dans `.siper-demo/`. `demo:verify` couvre les parcours positifs et négatifs, les transitions d'état, l'isolation tenant, les permissions, l'idempotence et les workers simulés.

# F93 Quiz

Quiz de révision clinique en français (module F93), utilisable hors ligne une fois ouvert.

En ligne : https://f93-quiz.vercel.app

## État actuel

- **Questions :** 10 questions intégrées (`client/src/lib/quizSeed.ts`). On peut en ajouter depuis l'application en important un paquet JSON.
- **Classement en ligne :** inactif. Le projet Supabase d'origine n'est plus accessible, donc les scores restent sur l'appareil.

## Lancer le projet

```bash
pnpm install
pnpm dev            # http://localhost:3000, ouvert seulement sur cet ordinateur
pnpm check          # vérification TypeScript
pnpm test           # tests
pnpm build:client   # fichiers du site dans dist/public
```

## Réactiver le classement

1. Créer un projet Supabase et exécuter `supabase/001`, `002` puis `003` dans l'ordre. `003` est nécessaire : `001` seul laisse n'importe quel visiteur modifier les parties des autres.
2. Dans Vercel, mettre à jour `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` (clé `sb_publishable_...`, jamais une clé secrète).

## Sécurité

Les en-têtes de sécurité sont dans `vercel.json`. Tout nouveau service externe doit y être ajouté, sinon le navigateur le bloque.

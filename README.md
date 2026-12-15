# ELECTRO-MEN

Catalogue e-commerce responsive de matériel informatique, électronique et
électrotechnique. L’application permet de rechercher et filtrer les produits,
consulter leurs fiches techniques, composer un panier et préparer une commande
via WhatsApp.

## Démarrage

```sh
npm install
npm run dev
```

Les commandes validées sont enregistrées dans Supabase avant l’ouverture de
WhatsApp au `+22650656417`.

## Supabase

Configurez uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans `.env`
(ignoré par Git). N’ajoutez jamais de clé `service_role`, `DATABASE_URL` ou autre
secret dans `.env` ni dans le code du navigateur.

Collez `supabase/complete_schema.sql` en entier dans le SQL Editor Supabase et
exécutez-le pour créer ou compléter les tables, contraintes, fonctions et
politiques RLS. Le script pré-enregistre l’adresse administrateur
`franckkabore0121@gmail.com`; le compte correspondant doit aussi exister dans
Supabase Auth. Sur une base existante, appliquez également
`supabase/migrations/20261215_super_admin_access.sql`. La gestion des comptes
administrateurs est réservée au propriétaire; un accès délégué doit être actif
et porter le rôle `super_admin`.

Le script de chargement des produits de démonstration a besoin de
`SUPABASE_SERVICE_ROLE_KEY` dans l’environnement serveur uniquement (jamais dans
`.env` ni dans le navigateur) :

```sh
node scripts/setup-supabase.mjs
```

L’application lit les produits actifs avec la clé anon et utilise son catalogue
local si Supabase n’est pas configuré ou inaccessible. Le panier est conservé
localement sur l’appareil. Les tentatives de connexion administrateur sont
verrouillées temporairement après cinq échecs; configurez également les limites
de connexion Supabase Auth dans les paramètres du projet pour une protection
côté serveur.

## Production

```sh
npm run build
npm run preview
```

Le projet utilise Vite, React, TypeScript et Tailwind CSS v4 via
`@tailwindcss/vite`.

### Déploiement Vercel

Le fichier `vercel.json` configure la compilation et le repli SPA de `/admin`.
L’espace d’administration est accessible directement à `https://<domaine>/admin`
et n’est pas lié depuis les pages publiques.

Configurez dans les variables d’environnement Vercel :

- `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour l’application web.
- `NEON_DATABASE_URL` et `NEON_SYNC_SECRET` comme variables **serveur uniquement**.
  Utilisez un secret aléatoire d’au moins 32 caractères; ne préfixez aucune
  variable Neon par `VITE_`.

`POST /api/neon-sync` exige `Authorization: Bearer <NEON_SYNC_SECRET>` et vérifie
la connectivité Neon sans exposer l’URL ni exécuter de synchronisation de données.
Ce pont pourra recevoir la synchronisation métier une fois son schéma cible défini.
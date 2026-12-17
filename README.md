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

Configurez uniquement `VITE_SITE_SUPABASE_URL` et
`VITE_SITE_SUPABASE_ANON_KEY` dans `.env` (ignoré par Git). Ces variables
définissent explicitement le projet Supabase du site. N’ajoutez jamais de clé
`service_role`, `DATABASE_URL` ou autre secret dans `.env` ni dans le code du
navigateur.

Collez `supabase/complete_schema.sql` en entier dans le SQL Editor Supabase et
exécutez-le pour créer ou compléter les tables, contraintes, fonctions et
politiques RLS. Le script pré-enregistre l’adresse administrateur
`franckkabore0121@gmail.com`; le compte correspondant doit aussi exister dans
Supabase Auth. Sur une base existante, appliquez également
`supabase/migrations/20261215_super_admin_access.sql`. La gestion des comptes
administrateurs est réservée au propriétaire; un accès délégué doit être actif
et porter le rôle `super_admin`.

Pour que `public.products` expose les colonnes utilisées par le site, exécutez
aussi `supabase/sync_products_schema.sql` dans le SQL Editor Supabase.

Pour alimenter les espaces publics, appliquez aussi
`supabase/migrations/20261216_public_spaces.sql`. Les tables `stores`,
`academic_resources` et `investment_axes` sont lisibles publiquement uniquement
pour leurs lignes publiées; elles ne modifient pas la configuration
d’authentification. Si elles sont vides ou indisponibles, l’interface utilise
des contenus éditoriaux de repli.

Le catalogue public lit uniquement les produits publiés de `public.products`.
Les fiches techniques, prix, descriptions, caractéristiques et médias ne sont
pas générés localement : un champ absent de Supabase reste masqué. Aucun produit
de démonstration ou catalogue de repli n’est créé.

```sh
node scripts/setup-supabase.mjs
```

Cette commande vérifie en lecture seule l’accès à `public.products`. Le panier,
lui, est conservé localement sur l’appareil.

## Production

```sh
npm run build
npm run preview
```

Le projet utilise Vite, React, TypeScript et Tailwind CSS v4 via
`@tailwindcss/vite`.

### Déploiement Vercel

Le fichier `vercel.json` configure la compilation et le dossier de sortie.

Configurez dans les variables d’environnement Vercel :

- `VITE_SITE_SUPABASE_URL` et `VITE_SITE_SUPABASE_ANON_KEY` pour l’application web.
- `NEON_DATABASE_URL` et `NEON_SYNC_SECRET` comme variables **serveur uniquement**.
  Utilisez un secret aléatoire d’au moins 32 caractères; ne préfixez aucune
  variable Neon par `VITE_`.

`POST /api/neon-sync` exige `Authorization: Bearer <NEON_SYNC_SECRET>` et vérifie
la connectivité Neon sans exposer l’URL ni exécuter de synchronisation de données.
Ce pont pourra recevoir la synchronisation métier une fois son schéma cible défini.
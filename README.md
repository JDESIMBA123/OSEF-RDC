# OSEF-RDC — Plateforme Institutionnelle & Back-Office

Plateforme web officielle de l’**Observatoire de la Situation des Enfants et des Femmes (OSEF-RDC)** — *Protéger – Défendre – Accompagner*, basée à Uvira (Sud-Kivu, RDC).

## Identité institutionnelle intégrée
- **Organisation** : Observatoire de la Situation des Enfants et des Femmes (`OSEF-RDC`)
- **Date de création** : 15 août 2018
- **Siège social** : Uvira, Sud-Kivu, République Démocratique du Congo
- **Direction Exécutive** : Mme KAJURU KASISI Alice
- **Contact** : `osefbukavu.rdc18@gmail.com` · `+243 999 864 008`
- **Zones d’intervention** : Est de la RDC (Sud-Kivu et Nord-Kivu)

> **Rigueur documentaire** : Aucun faux partenaire, aucune statistique inventée ni aucun faux témoignage n’est pré-rempli. Les projets, articles, partenaires, médias et documents s’administrent exclusivement depuis le back-office sécurisé.

---

## Architecture technique

- **Frontend** : React 19, TypeScript, React Router (architecture véritablement multipage), Tailwind CSS v4.
- **Backend** : Node.js / Express (`server.ts`) exposant l’API publique (`/api/public/*`), l’API d’administration protégée par RBAC (`/api/admin/*`), `/sitemap.xml` et `/robots.txt`.
- **Persistance** :
  - Adaptateur **Supabase PostgreSQL** intégré dans `server/db.ts` dès que `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont configurés.
  - Persistance locale atomique sur disque (`data/osef-db.json`) en absence de clés externes afin que tous les formulaires et opérations CRUD restent fonctionnels immédiatement.

### Routes principales
- `/` : Accueil institutionnel
- `/a-propos` : Présentation institutionnelle complète (12 rubriques administrables)
- `/domaines-intervention` et `/domaines-intervention/:slug` : Vue générale et 7 pages sectorielles individuelles
- `/projets` et `/projets/:slug` : Portefeuille filtrable et fiches détaillées
- `/publications` et `/publications/:slug` : Blog, communiqués, rapports, recherche, partage social et PDF
- `/partenaires` : Réseau de partenaires filtrable
- `/galerie` : Galerie photos/vidéos filtrable par activité et projet
- `/zones-intervention` : Carte interactive de la RDC (Sud-Kivu, Uvira, Bukavu, Nord-Kivu)
- `/contact` : Formulaire antispam enregistré en base
- `/newsletter/desinscription` : Gestion du désabonnement
- `/admin/login` et `/admin/dashboard` : Back-office sécurisé (4 rôles : `super_admin`, `admin`, `comm_manager`, `editor`)

---

## Configuration Supabase (Optionnel / Production externe)

1. Créez un projet sur [Supabase](https://supabase.com).
2. Dans l’éditeur SQL de Supabase, exécutez le fichier `supabase/schema.sql` pour créer les tables, activer **Row Level Security (RLS)** et préparer les tables de la Phase 2 (ERP).
3. Configurez les variables d’environnement suivantes :
   - `SUPABASE_URL` : URL de votre projet Supabase
   - `SUPABASE_ANON_KEY` : Clé publique anonyme Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` : Clé secrète de service (côté serveur uniquement, ne jamais exposer côté client)
   - `APP_URL` : URL publique du site
   - `ADMIN_PASSCODE` *(optionnel)* : Mot de passe maître serveur. Si laissé vide, la première visite sur `/admin/login` permet de créer le compte Super Administrateur initial.

---

## Déploiement

### Exécution locale / Cloud Run / Serveur Node.js
```bash
npm install
npm run build
npm start
```

### Déploiement Netlify
Le fichier `netlify.toml` est inclus pour le build frontend (`npm run build` -> `dist`) avec redirection SPA et en-têtes de sécurité HTTP. Pour déployer également les routes `/api/*` côté Netlify, configurez `server.ts` comme fonction serverless (ou hébergez le serveur Node.js sur Cloud Run / Render / Railway et pointez les variables d’environnement vers Supabase).

---

## Préparation Phase 2 — ERP Institutionnel

Le module `server/erp.ts` et la seconde section de `supabase/schema.sql` définissent déjà les structures pour :
- Gestion du personnel et fiches des agents (`erp_staff_profiles`)
- Organigramme institutionnel (`erp_org_units`)
- Réunions, calendrier et planification des équipes (`erp_meetings_schedules`)
- Tâches et suivi des projets (`erp_project_tasks`)
- Rapports mensuels, trimestriels et GED interne (`erp_internal_reports`)

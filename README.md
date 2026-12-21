# Mémoire d'Aïn El Beïda — Geo-Cimitier (`ذاكرة عين البيضاء`)

Application web progressive (**PWA**) gratuite et bilingue (**Français / العربية**, LTR/RTL) dédiée à la cartographie interactive, la recherche phonétique et le guidage GPS piéton des sépultures du **cimetière d'Aïn El Beïda** (~130 ha, 103 carrés) ainsi que de **7 autres cimetières musulmans d'Oran** (Algérie).

> **Production :** [`https://www.geocimetiere.org`](https://www.geocimetiere.org) · **Conformité :** Loi algérienne n° 18-07 (protection des données personnelles)

---

## Fonctionnalités principales

- **Recherche bilingue & phonétique FR/AR** : association automatique des graphies latines et arabes (`BENALI` ↔ `بن علي`, `KADDOUR` ↔ `قدور`, `DAHMANE` ↔ `دحمان`), gestion du **nom du conjoint / d'épouse**, clavier virtuel arabe intégré, filtres par **année de décès (`± 2 ans`)** et **carré (`1–103`)**.
- **Carte interactive & guidage GPS hors-ligne** : Leaflet + OpenStreetMap avec mise en cache Workbox, repères clés, allées praticables/fermées, **boussole magnétique temps réel** (iOS/Android) et arrêt automatique du suivi GPS.
- **Contributions citoyennes & modération** : ajout/identification de sépulture avec calibration GPS continue (`≤ 5 m`), propositions de modification ciblées, file d'attente hors-ligne (`localStorage`), détection de doublons, corbeille 30 jours et journal d'audit.
- **Partage & exports hors-ligne** : « Mes proches sauvegardés » (10 fiches locales), QR code de l'application et des fiches, affiche HD (PNG), carte autonome (`.html`), lien `geo:lat,lng` et export CSV.
- **Administration sécurisée** : connexion Google via Firebase Auth avec vérification serveur RS256 en PHP et gestion des comptes administrateurs délégués.

---

## Architecture technique

| Couche | Technologies |
| --- | --- |
| **Frontend (SPA / PWA)** | React 19, TypeScript, Vite 8, Tailwind CSS 4, `vite-plugin-pwa` (Workbox) |
| **Cartographie** | Leaflet 1.9, OpenStreetMap (`CacheFirst`) |
| **API Backend** | PHP **7.4.33+ / 8.x** (PDO, requêtes préparées, JSON strict, **sans Node.js ni Supabase**) |
| **Base de données** | MySQL / MariaDB (`geocimet_db`, `utf8mb4_unicode_ci`, 10 tables) |
| **Stockage médias** | `/httpdocs/uploads/` (JPG/PNG/WebP ≤ 5 Mo, noms UUID v4, exécution de scripts désactivée) |
| **Authentification Admin** | Firebase Auth (Google Sign-In) + vérification RS256 côté PHP (`cURL` / `file_get_contents`) |
| **Déploiement CI/CD** | GitHub Actions → build `dist/` publié sur la branche `production` pour Plesk |

---

## Structure du projet

```text
├── .github/workflows/deploy.yml   # Build Vite et publication de dist/ sur la branche production
├── public/
│   ├── .htaccess                  # Réécriture SPA Apache, en-têtes sécurité, exclusion /api/ et /uploads/
│   ├── CAHIER_DES_CHARGES.md      # Cahier des charges complet (v4.0)
│   ├── api/
│   │   ├── .htaccess              # Blocage HTTP direct de config.php / config.local.php + Authorization Bearer
│   │   ├── config.php             # Paramètres domaine, CORS, Firebase et chargement sécurisé des secrets MySQL
│   │   ├── index.php              # API REST PDO (10 tables, upload, auth RS256, diagnostic) — PHP 7.4+
│   │   ├── upload.php             # Alias vers index.php?action=upload
│   │   └── diagnostic.php         # Alias vers index.php?action=diagnostic
│   └── uploads/
│       └── .htaccess              # Désactive l'exécution de tout script dans /uploads/
├── src/
│   ├── components/                # Vues publiques, carte, formulaires, QR code, administration
│   ├── data/                      # Catalogue des cimetières d'Oran et repères par défaut
│   └── lib/                       # Client API PHP (phpApi.ts), Firebase, phonétique, file hors-ligne, géo
├── mysql_schema.sql               # Schéma idempotent des 10 tables + 58 wilayas + 8 cimetières d'Oran
├── nginx.conf.example             # Directives Nginx pour Plesk (si Nginx actif)
└── DEPLOY_PLESK_ICOSNET.md        # Guide pas-à-pas de mise en ligne Plesk Icosnet
```

---

## Base de données MySQL (`geocimet_db`)

Importez `mysql_schema.sql` dans phpMyAdmin pour créer les **10 tables InnoDB** :

- `wilayas` *(58 wilayas préchargées)*
- `cimetieres` *(8 cimetières musulmans d'Oran préchargés)*
- `tombes` *(fiches bilingues FR/AR, coordonnées GPS, précision, photo, statut)*
- `admin_accounts` *(comptes administrateurs délégués)*
- `admin_audit_logs` *(journal d'audit et actions Loi n° 18-07)*
- `admin_messages` *(messages, réclamations, demandes de rectification/suppression)*
- `cemetery_landmarks` & `landmarks` *(repères et état praticable/fermé des allées)*
- `signalements` *(signalements rapides sur les fiches)*
- `trashed_tombes` *(corbeille 30 jours et instantanés pré-fusion)*

---

## Développement local

```bash
# 1. Installer les dépendances
npm install --legacy-peer-deps

# 2. Lancer le serveur de développement Vite (port 3000)
npm run dev

# 3. Vérifier les types TypeScript
npm run lint

# 4. Compiler le build de production prêt pour /httpdocs/
npm run build
```

> **Note :** `vite` ne dispose pas d'interpréteur PHP en local. Le frontend s'affiche normalement (avec catalogue et carte par défaut), tandis que l'API `/api/index.php` et MySQL s'exécutent sur votre hébergement PHP (Plesk ou serveur PHP 7.4+/8.x local).

---

## Déploiement sur Plesk (Icosnet)

Le projet génère dans `dist/` un dossier statique + PHP prêt à être déployé directement dans `/httpdocs/`.

1. **Base de données** : créez la base `geocimet_db` avec un utilisateur MySQL dédié dans *Plesk > Bases de données*, puis importez `mysql_schema.sql`.
2. **Identifiants MySQL (hors dépôt Git)** : créez sur Plesk soit `/geocimet_secrets.php` (un niveau au-dessus de `/httpdocs/`, **recommandé**), soit `/httpdocs/api/config.local.php` :

   ```php
   <?php
   define('DB_HOST', 'localhost');
   define('DB_NAME', 'geocimet_db');
   define('DB_USER', 'VOTRE_UTILISATEUR_MYSQL');
   define('DB_PASS', 'VOTRE_MOT_DE_PASSE_MYSQL');
   ```

3. **Déploiement automatique (CI/CD)** : chaque `push` sur `main` déclenche `.github/workflows/deploy.yml`, qui compile `dist/` et le publie sur la branche `production`.
4. **Permissions & serveur web** : vérifiez que `/httpdocs/uploads/` est accessible en écriture (`755`), que les fichiers `.htaccess` sont bien déployés (ou appliquez `nginx.conf.example` sous Nginx), et activez **Let's Encrypt** sur `geocimetiere.org` et `www.geocimetiere.org`.
5. **Firebase Auth** : ajoutez `geocimetiere.org` et `www.geocimetiere.org` dans *Firebase Console > Authentication > Settings > Authorized domains*.
6. **Diagnostic** : ouvrez `https://www.geocimetiere.org/api/diagnostic.php` pour vérifier la version PHP, les extensions (`pdo_mysql`, `json`, `openssl`, `fileinfo`, `cURL`), la connexion PDO, les 10 tables et le dossier `/uploads/`.

---

## Sécurité

- **Aucun secret dans le dépôt** : ne commitez jamais de mots de passe MySQL, FTP ou clés privées.
- **Protection SQL** : requêtes préparées PDO (`ATTR_EMULATE_PREPARES => false`) et liste blanche stricte des tables et colonnes autorisées.
- **Protection des fichiers sensibles** : accès HTTP bloqué à `config.php` et `config.local.php`, exclusion automatique de `dist/assets/aistudio/` du build, et exécution de scripts désactivée dans `/uploads/`.
- **Confidentialité & modération** : toute contribution anonyme est forcée côté serveur en `statut = 'en_attente'` et masquée du registre public jusqu'à validation administrateur.

---

## Documentation complémentaire

- [`public/CAHIER_DES_CHARGES.md`](public/CAHIER_DES_CHARGES.md) — Cahier des charges fonctionnel et technique (v4.0)
- [`DEPLOY_PLESK_ICOSNET.md`](DEPLOY_PLESK_ICOSNET.md) — Guide détaillé de déploiement Plesk Icosnet
- [`nginx.conf.example`](nginx.conf.example) — Exemple de configuration Nginx pour Plesk

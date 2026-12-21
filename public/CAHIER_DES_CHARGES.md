# Cahier des Charges & Spécifications Techniques — Version 4.0

**Application Web (PWA) :** « Mémoire d'Aïn El Beïda » / « Geo-Cimitier » (`ذاكرة عين البيضاء`)  
**Domaine de production :** `https://www.geocimetiere.org` (URL temporaire Icosnet : `https://197.140.11.9/~geocimet/`)  
**Cible :** Cimetière d'Aïn El Beïda (~130 ha, 103 carrés) et 7 autres cimetières musulmans d'Oran (Algérie)  
**Conformité légale :** Loi algérienne n° 18-07 relative à la protection des données à caractère personnel  
**Architecture actuelle :** SPA React 19 + Vite 8 + PWA + **API REST PHP 7.4.33+ / 8.x (PDO)** + **MySQL / MariaDB** (hébergement Plesk classique **sans Node.js ni Supabase**)  
**Dernière mise à jour :** Décembre 2026

---

## Journal des Modifications (Changelog)

- **Version 4.0 (Décembre 2026) — Migration complète Plesk PHP 7.4+ / MySQL (`geocimetiere.org`)** :
  - **Abandon de Node.js et de Supabase** : suppression de `server.ts`, des modules `@supabase/supabase-js`, `firebase-admin`, `supabaseStore.ts`, `phpApiBridge.ts`, des flux SSE (`/api/tombes/stream`), du générateur local de tuiles SVG (`/api/tiles/:z/:x/:y.svg`) et du bot keep-alive 24h (inutile sur MySQL Plesk).
  - **Nouvelle API REST PDO PHP (`public/api/`)** : création de `index.php`, `config.php`, `diagnostic.php`, `upload.php` et `.htaccess`, gérant le CRUD complet des 10 tables MySQL, les filtres de requête, l'upload sécurisé dans `/uploads/`, le diagnostic système complet et la vérification serveur des jetons Firebase Auth (RS256).
  - **Compatibilité stricte PHP 7.4.33 et PHP 8.x** : suppression de toutes les syntaxes PHP 8+ (`string|false`, `mixed`, `never`, `match`, `str_contains`, `str_starts_with`, fonctions fléchées `fn`, virgules finales dans les appels/paramètres) ; libération sécurisée des ressources OpenSSL/cURL sous PHP < 8.0.
  - **Durcissement Plesk & gestion d'erreurs JSON** : désactivation de `display_errors`, tampon de sortie vidé avant chaque réponse JSON, gestionnaire d'erreur fatale retournant du JSON, tolérance `open_basedir` lors de la recherche de `/geocimet_secrets.php`, support de `cURL` (avec repli `file_get_contents`) pour récupérer les certificats publics Google Firebase.
  - **Migration complète du frontend (`src/lib/phpApi.ts`)** : tous les appels de données pointent vers `/api/index.php` avec détection automatique du préfixe `/~geocimet/` sur l'URL temporaire Icosnet, validation stricte du type JSON des réponses, et garde-fou anti-débordement `photo_url` (max 60 Ko en repli base64).
  - **Cartographie OpenStreetMap & PWA** : bascule des tuiles sur `tile.openstreetmap.org` avec mise en cache Workbox (`CacheFirst`), exclusion des routes `/api/`, `/uploads/`, `/~geocimet/api/` et `/~geocimet/uploads/` du repli de navigation SPA.
  - **Configuration Icosnet Plesk & sécurité des identifiants** : préconfiguration pour `geocimetiere.org` (`SSL4`, `197.140.11.9`, `geocimet_db` sur `localhost`, `mail.geocimetiere.org`). Aucun mot de passe n'est stocké dans le dépôt : chargement dynamique depuis `/geocimet_secrets.php` (hors `/httpdocs/`, recommandé), `/httpdocs/api/config.local.php` ou variables d'environnement.
  - **Exclusion automatique des pièces jointes privées** : le build Vite retire systématiquement `dist/assets/aistudio/` afin de ne jamais publier de captures privées dans `/httpdocs/`.
  - **Intégration continue GitHub Actions** : `.github/workflows/deploy.yml` compile l'application sur `push` vers `main` et publie `dist/` sur la branche `production` pour déploiement sur Plesk.
  - **Cahier des charges statique** : servi directement depuis `/CAHIER_DES_CHARGES.md` dans `/httpdocs/`.
- **Version 3.5 (Décembre 2026)** : sécurisation de la file hors-ligne (`en_attente` strict via `cibleTombeId`), arrêt automatique `watchPosition` (`clearWatch`), recherche combinée année (`± 2 ans`) & carré (`1–103`), boussole magnétique temps réel (`DeviceOrientationEvent` iOS/Android).
- **Version 3.4 (Décembre 2026)** : modèle bilingue explicite (`nom_fr`, `nom_ar`, `prenom_fr`, `prenom_ar`, `nom_conjoint_fr`, `nom_conjoint_ar`, `notes_fr`, `notes_ar`, `langue_reference`), formulaires bilingues simultanés FR/AR avec translittération en temps réel, affichage prioritaire selon la langue du contributeur.
- **Version 3.3 (Décembre 2026)** : clavier virtuel arabe intégré, obstacles / allées fermées (`est_praticable`) et accès piétons (`pedestrian_access`), calibration GPS continue (`accuracy ≤ 5 m`).
- **Version 3.2 (Décembre 2026)** : nom du conjoint (`nom_conjoint`), garde-fous Leaflet (`leafletSafe.ts` + `ResizeObserver`), fusion des doublons.
- **Version 3.0 (Décembre 2026)** : séparation des statuts (`valide`, `en_attente`, `non_identifiee`), corbeille 30 jours (et anonymisation Loi 18-07 à 7 jours), PWA hors-ligne et exports QR/PNG/HTML/CSV.

---

## 1. Architecture Technique & Infrastructure

### 1.1 Pile logicielle (Stack)

| Couche | Technologie | Rôle |
| --- | --- | --- |
| **Frontend SPA / PWA** | React 19, TypeScript, Vite 8, Tailwind CSS 4 | Interface bilingue FR/AR (LTR/RTL), recherche phonétique, administration |
| **Cartographie** | Leaflet 1.9 + OpenStreetMap (`CacheFirst`) | Carte interactive, 103 carrés, repères, allées praticables/fermées, guidage GPS |
| **Hors-ligne & Cache** | `vite-plugin-pwa` (Workbox) | Cache des assets, tuiles OSM, requêtes API publiques (`NetworkFirst`), file de contributions `localStorage` |
| **Exports & QR** | `qrcode`, Canvas HTML5 | QR code de l'application et des fiches, affiche PNG HD, carte HTML autonome, CSV |
| **API Backend** | PHP **7.4.33+** (compatible PHP 8.x) + PDO | API REST JSON sans framework, requêtes préparées, liste blanche stricte des tables/colonnes |
| **Base de données** | MySQL / MariaDB (`utf8mb4_unicode_ci`) | Base `geocimet_db` — 10 tables relationnelles documentées dans `mysql_schema.sql` |
| **Stockage médias** | Dossier serveur `/httpdocs/uploads/` | Photos JPG/PNG/WebP validées (max 5 Mo), noms UUID v4, exécution de scripts désactivée |
| **Authentification Admin** | Firebase Auth (Google Sign-In) + RS256 côté PHP | Jeton Bearer vérifié côté serveur via les certificats publics x509 de Google |
| **CI/CD** | GitHub Actions (`.github/workflows/deploy.yml`) | Build `npm run build` sur `main` → publication de `./dist` vers la branche `production` |

### 1.2 Paramètres d'hébergement Plesk Icosnet *(sans aucun secret)*

| Paramètre | Valeur |
| --- | --- |
| Offre | `STANDARD 5Go Plesk` |
| Domaine | `geocimetiere.org` (`https://www.geocimetiere.org`) |
| URL temporaire | `https://197.140.11.9/~geocimet/` |
| Panneau Plesk | `https://ssl4.icosnethosting.com:8443/` (puis `https://www.geocimetiere.org:8443/`) |
| Serveur / IP | `SSL4` — `197.140.11.9` |
| Version PHP | PHP `7.4.33` (code compatible PHP `7.4+` et `8.x`) |
| Serveurs DNS | `ssl4.icosnethosting.com` (`197.140.11.9`) · `dns3.icosnethosting.com` (`197.140.10.152`) |
| Hôte FTP | `geocimetiere.org` (temporaire : `197.140.11.9`) — utilisateur `geocimet` |
| Messagerie POP3 / SMTP | `mail.geocimetiere.org` (ports 995 / 465) |
| Base MySQL cible | `geocimet_db` sur `localhost` *(utilisateur/mot de passe créés dans Plesk > Bases de données)* |
| Projet Firebase Auth | `project-cadebca4-608c-453e-9d3` *(ajouter `geocimetiere.org` et `www.geocimetiere.org` aux domaines autorisés)* |
| Administrateur principal | `fellatarik@gmail.com` *(modifiable via `OWNER_ADMIN_EMAIL` / comptes délégués en `admin_accounts`)* |

### 1.3 Arborescence de production (`/httpdocs/`)

Tout le contenu généré dans `dist/` par `npm run build` est déployable tel quel dans `/httpdocs/` :

```text
/geocimet_secrets.php          ← Recommandé (hors /httpdocs/) : DB_USER / DB_PASS
/httpdocs/
├── .htaccess                  ← Réécriture SPA (excluant /api/ et /uploads/), MIME, en-têtes sécurité, blocage /assets/aistudio/
├── index.html                 ← Point d'entrée SPA (meta canonical https://www.geocimetiere.org/)
├── manifest.webmanifest       ← Manifeste PWA installable
├── sw.js & workbox-*.js       ← Service Worker (Workbox)
├── CAHIER_DES_CHARGES.md      ← Présent document téléchargeable depuis l'administration
├── assets/                    ← Bundles JS/CSS générés par Vite (assets/aistudio/ automatiquement exclu)
├── api/
│   ├── .htaccess              ← Bloque config.php & config.local.php, transmet Authorization Bearer
│   ├── config.php             ← Paramètres domaine, CORS, Firebase, mail, chargement sécurisé des secrets MySQL
│   ├── config.local.php       ← Alternative locale (créée directement sur Plesk, non versionnée)
│   ├── index.php              ← API REST PDO complète (PHP 7.4+ / 8.x), upload, auth RS256, diagnostic
│   ├── upload.php             ← Alias vers index.php?action=upload
│   └── diagnostic.php         ← Alias vers index.php?action=diagnostic
└── uploads/
    ├── .htaccess              ← Désactive l'exécution de tout script (.php, .phtml, .phar, .sh, etc.)
    └── .gitkeep               ← Dossier d'écriture pour les photos (chmod 755)
```

*(Pour les environnements où Nginx sert de frontal, le fichier `nginx.conf.example` à la racine du dépôt fournit les directives équivalentes déjà préconfigurées pour `geocimetiere.org`.)*

---

## 2. Schéma de la Base de Données MySQL (`geocimet_db`)

Le script idempotent **`mysql_schema.sql`** crée les **10 tables InnoDB** en `utf8mb4_unicode_ci` avec horodatage UTC (`SET time_zone = '+00:00'`) :

| # | Table | Clé primaire | Lecture publique | Insertion publique | Données initiales / Rôle |
| --- | --- | --- | :---: | :---: | :--- |
| 1 | `wilayas` | `code` (`VARCHAR(10)`) | Oui | Non | **58 wilayas** préchargées (`01` à `58`, FR/AR) |
| 2 | `cimetieres` | `id` (`VARCHAR(64)`) | Oui | Non | **8 cimetières musulmans d'Oran** préchargés (Aïn El Beïda, Sidi El Houari, Sidi Chami, Bir El Djir, El Kerma, Es Sénia, Mers El Kébir, Sidi El Bachir) |
| 3 | `tombes` | `id` (`VARCHAR(64)` UUID v4) | Oui *(hors `en_attente`)* | Oui *(forcée `en_attente`)* | Sépultures bilingues FR/AR (`nom`, `prenom`, `nom_conjoint`, `notes`, variantes `*_fr`/`*_ar`, `langue_reference`, `carre`, `region_carre`, `latitude`, `longitude`, `gps_accuracy`, `photo_url`, `statut`, `cible_tombe_id`, `cimetiere_id`, `wilaya_code`, `date_ajout`) |
| 4 | `admin_accounts` | `id` (`VARCHAR(64)` UUID v4) | Non (Admin) | Non (Admin) | Comptes administrateurs Google délégués (`email` unique `VARCHAR(191)`, `nom`, `added_by`, `date_ajout`) |
| 5 | `admin_audit_logs` | `id` (`VARCHAR(64)` UUID v4) | Non (Admin) | Non (Admin) | Journal d'audit (`action`, `summary`, `admin_email`, `target_id`, `target_label`, `is_loi_18_07`, `timestamp`) |
| 6 | `admin_messages` | `id` (`VARCHAR(64)` UUID v4) | Non (Admin) | Oui *(forcée `nouveau`)* | Messages, réclamations et demandes Loi n° 18-07 (`motif`, `nom_demandeur`, `contact`, `tombe_id`, `tombe_label`, `message`, `statut`, `date_creation`) |
| 7 | `cemetery_landmarks` | `id` (`VARCHAR(100)`) | Oui | Non | Repères du cimetière (`kind`, `name_fr/ar`, `description_fr/ar`, `latitude`, `longitude`, `near_carre`, `est_praticable`, `coordinates_json`) |
| 8 | `landmarks` | `id` (`VARCHAR(100)`) | Oui | Non | Table active des repères et allées (`kind = 'alley'` pour l'état praticable/fermé des passages) |
| 9 | `signalements` | `id` (`VARCHAR(64)` UUID v4) | Non (Admin) | Oui *(forcée `nouveau`)* | Signalements rapides d'anomalies sur une fiche (`tombe_id`, `tombe_label`, `motif`, `commentaire`, `statut`, `date_creation`) |
| 10 | `trashed_tombes` | `id` (`VARCHAR(64)` UUID v4) | Non (Admin) | Non (Admin) | Corbeille 30 jours et historique pré-fusion (`tombe` JSON, `deleted_by`, `reason`, `merged_into_id`, `original_primary_snapshot` JSON, `deleted_at`, `expires_at`) |

---

## 3. Spécification de l'API REST PHP (`/api/index.php`)

### 3.1 Endpoints CRUD

- `GET /api/index.php?table=<nom>&<filtres>&q=<texte>&order=<col>.asc|desc&limit=1..1000&offset=0..`
  - Filtres supportés : `eq.<val>` (ou valeur directe), `neq.<val>`, `ilike.<motif>`, `gte.<val>`, `lte.<val>`.
  - Recherche plein texte `?q=` / `?search=` sur les colonnes autorisées de la table.
  - Masquage automatique : pour `tombes`, les fiches `statut = 'en_attente'` sont exclues pour les visiteurs anonymes (sauf requête ciblée par `?id=`).
- `POST /api/index.php?table=<nom>` *(JSON ou `multipart/form-data` avec fichier image)*
  - Règles serveur forcées pour les visiteurs anonymes : `tombes` → `statut = 'en_attente'` ; `admin_messages` & `signalements` → `statut = 'nouveau'`.
  - Génération automatique d'UUID v4 pour les tables `auto_uuid = true`.
- `PUT | PATCH /api/index.php?table=<nom>&id=<id>` *(Administrateur requis)*
- `DELETE /api/index.php?table=<nom>&id=<id>` *(Administrateur requis ; le compte propriétaire principal ne peut pas être supprimé)*

### 3.2 Actions dédiées

| Endpoint | Méthode | Accès | Description |
| --- | :---: | :---: | --- |
| `/api/upload.php` *(ou `?action=upload`)* | `POST` | Public / Admin | Envoi `multipart/form-data` (champ `image` ou `file`). Vérifie MIME réel (`finfo`), `getimagesize()`, taille ≤ 5 Mo, formats JPG/PNG/WebP, renomme en UUID v4 dans `/uploads/`. |
| `/api/index.php?action=me` | `GET` | Admin (Bearer) | Vérifie le jeton Firebase ID (RS256) et retourne `{ id, uid, email, displayName, role }`. |
| `/api/diagnostic.php` *(ou `?action=diagnostic`)* | `GET` | Public | Contrôle la version PHP et ses extensions (`pdo_mysql`, `json`, `openssl`, `fileinfo`, `cURL`/`allow_url_fopen`), la présence des identifiants MySQL (sans les exposer), la connexion PDO, la présence des 10 tables, les compteurs (`tombes` / `cimetieres` si présents) et les droits d'écriture sur `/uploads/`. |

---

## 4. Exigences Fonctionnelles (REQ-01 à REQ-27)

### Module 1 : Recherche, Translittération, Conjoint et Consultation (REQ-01 à REQ-08)
- **REQ-01** : Interface bilingue instantanée `FR ↔ العربية` (LTR/RTL), traduction des carrés/secteurs, **clavier virtuel arabe intégré** (`بن`, `ولد`, `ال`, `عبد`, `بو`, `أبو`) et préservation de la langue d'origine (`langue_reference`).
- **REQ-02** : Recherche phonétique bidirectionnelle FR/AR sur `nom`, `prenom`, `nom_conjoint` et leurs variantes `*_fr`/`*_ar` (neutralisation des voyelles brèves et particules), suggestions de translittération en temps réel et moteur unifié en ligne / hors-ligne.
- **REQ-03** : Recherche publique protégée (minimum 2 caractères sur le nom ou lien UUID direct), excluant `en_attente`, `non_identifiee` et propositions ciblées (`cibleTombeId`).
- **REQ-04** : Champ facultatif **nom du conjoint / d'épouse** (`nom_conjoint`), recherchable seul ou combiné, affiché selon la langue de référence avec badge « Correspondance via nom d'époux ».
- **REQ-05** : Conservation distincte des homonymes (dates naissance/décès, conjoint) et filtres facultatifs repliables sur mobile : **année de décès (`± 2 ans`)** et **carré (`1` à `103`)**.
- **REQ-06** : Résultats publics plafonnés à **1000 fiches** avec regroupement par carrés.
- **REQ-07** : « Mes proches sauvegardés » stocké localement (`localStorage`, jusqu'à 10 fiches consultables 100 % hors-ligne).
- **REQ-08** : Exports hors-ligne autonomes : affiche HD (PNG) avec QR code, QR code de l'application, carte HTML autonome, `geo:lat,lng`, partage `#carte=...` et CSV.

### Module 2 : Carte Interactive, Obstacles, Accès Piétons et Guidage (REQ-09 à REQ-13)
- **REQ-09** : Carte Leaflet OpenStreetMap couvrant le cimetière d'Aïn El Beïda (103 carrés) et 7 autres cimetières d'Oran, protégée par `leafletSafe.ts` + `ResizeObserver`.
- **REQ-10** : Repères clés (entrées, mosquée, parkings, points d'eau, accès piétons `pedestrian_access`) et allées persistés dans `landmarks` avec `est_praticable` (bascule admin en 1 clic « Praticable » / « Fermée / Obstacle »).
- **REQ-11** : Guidage piéton GPS temps réel évitant les allées fermées, **boussole magnétique temps réel** (`DeviceOrientationEvent` iOS/Android + bouton d'autorisation iOS Safari + bascule cap GPS) et arrêt garanti de `watchPosition` (`clearWatch`).
- **REQ-12** : Tuiles OpenStreetMap mises en cache localement par le Service Worker Workbox (`CacheFirst`, jusqu'à 600 tuiles / 30 jours) pour consultation résiliente sur le terrain.
- **REQ-13** : File d'attente hors-ligne (`src/lib/offlineQueue.ts`) poussant automatiquement les contributions dès le retour du réseau exclusivement vers l'API PHP avec statut forcé `en_attente`.

### Module 3 : Contributions Publiques, Calibration Terrain et Modération (REQ-14 à REQ-18)
- **REQ-14** : Pointage de tombe dans le périmètre, identification de tombe « sans nom » (zoom ≥ 18) et proposition de modification ciblée (`cibleTombeId`). Saisie bilingue simultanée FR/AR et **calibration GPS assistée continue** (jauge `> 10 m` rouge, `5–10 m` orange, `≤ 5 m` vert, forçage contrôlé `5–12 m` après 15 s) avec enregistrement de `gps_accuracy`.
- **REQ-15** : Modération administrateur avec rafraîchissement périodique automatique remplaçant l'ancien flux SSE Node.js.
- **REQ-16** : Détection spatiale et phonétique des doublons (noms normalisés FR/AR, dates de décès, proximité GPS).
- **REQ-17** : Tableau de bord administrateur complet : validation/édition bilingue, comparaison des propositions, gestion des cimetières (visibilité publique), gestion des repères et allées (`AdminLandmarksEditor`), fusion des doublons, gestion des messages/signalements et des comptes administrateurs délégués.
- **REQ-18** : Corbeille 30 jours (`trashed_tombes`) conservant l'instantané pré-fusion (`original_primary_snapshot`) et permettant la restauration en un clic ou la purge définitive.

### Module 4 : Sécurité, Vie Privée, Photos et Audit (REQ-19 à REQ-27)
- **REQ-19** : **Conformité Loi n° 18-07** : collecte minimale de données, traitement des demandes de rectification/suppression via `admin_messages`, anonymisation et masquage des fiches `en_attente` au public.
- **REQ-20** : **Gestion sécurisée des photos** : upload optionnel dans `/uploads/` (JPG/PNG/WebP ≤ 5 Mo, vérification MIME réelle `finfo` + `getimagesize()`, nom UUID v4, scripts désactivés par `.htaccess` et Nginx). En cas d'indisponibilité de `/uploads/`, aucun base64 supérieur à 60 Ko n'est envoyé en colonne MySQL `TEXT`.
- **REQ-21** : **Protection SQL & entrées** : toutes les requêtes PDO utilisent des requêtes préparées (`ATTR_EMULATE_PREPARES => false`) et une liste blanche stricte des 10 tables et de leurs colonnes.
- **REQ-22** : **Authentification administrateur** : Google Sign-In via Firebase Auth côté client ; vérification RS256 côté serveur PHP (certificats x509 Google avec cache temporaire, appel `cURL` + repli `file_get_contents`), validation `iss`/`aud`/`sub`/`exp`/`iat`/`email_verified`, et contrôle contre `OWNER_ADMIN_EMAIL` / table `admin_accounts`.
- **REQ-23** : **Source de vérité MySQL (`geocimet_db`)** : les données de production vivent exclusivement dans MySQL sur Plesk ; les fichiers JSON locaux ne servent qu'à la file hors-ligne et aux favoris.
- **REQ-24** : **Protection des secrets** : aucun mot de passe réel n'est stocké dans le dépôt ni dans `dist/`. `config.php` charge `/geocimet_secrets.php` (hors `/httpdocs/`), `/httpdocs/api/config.local.php` (bloqué par `.htaccess`/Nginx) ou les variables d'environnement. Le build Vite exclut automatiquement `dist/assets/aistudio/`.
- **REQ-25** : **CORS strict & en-têtes HTTP** : origines explicitement listées (`https://www.geocimetiere.org`, `https://geocimetiere.org`, `https://197.140.11.9` + local), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Options -Indexes`.
- **REQ-26** : **Journal d'audit (`admin_audit_logs`)** : traçabilité des validations, modifications, fusions, restaurations, gestions de cimetières, ajouts/révocations d'administrateurs et demandes Loi n° 18-07.
- **REQ-27** : **Diagnostic en direct (`/api/diagnostic.php`)** : contrôle PHP 7.4+/extensions, présence des identifiants MySQL, connexion PDO, présence des 10 tables et écriture dans `/uploads/`, sans jamais planter sur une base vide ni exposer de secrets.

---

## 5. Procédure de Déploiement Plesk Icosnet

1. **Sécurité initiale** : se connecter à `https://ssl4.icosnethosting.com:8443/` (`geocimet`), renouveler le mot de passe Plesk/FTP si nécessaire, et vérifier la version PHP du domaine (`7.4.33` ou `8.x`).
2. **Base de données** : créer `geocimet_db` avec un utilisateur MySQL dédié dans *Plesk > Bases de données*, puis importer `mysql_schema.sql` via phpMyAdmin.
3. **Secrets MySQL** : créer `/geocimet_secrets.php` (un niveau au-dessus de `/httpdocs/`, recommandé) ou `/httpdocs/api/config.local.php` définissant `DB_HOST` (`localhost`), `DB_NAME` (`geocimet_db`), `DB_USER` et `DB_PASS`.
4. **Déploiement des fichiers** : synchroniser `main` sur GitHub (`.github/workflows/deploy.yml` publie `dist/` sur `production`) ou transférer le contenu de `dist/` dans `/httpdocs/` (incluant les fichiers cachés `.htaccess`) ; vérifier les droits d'écriture (`755`) sur `/httpdocs/uploads/`.
5. **DNS, SSL & Nginx** : configurer les DNS Icosnet, activer Let's Encrypt pour `geocimetiere.org` et `www.geocimetiere.org`, appliquer `nginx.conf.example` si Nginx est actif, puis décommenter la redirection HTTPS/www dans `/httpdocs/.htaccess`.
6. **Firebase Auth** : ajouter `geocimetiere.org` et `www.geocimetiere.org` dans *Firebase Console > Authentication > Settings > Authorized domains*.
7. **Recette** : ouvrir `https://www.geocimetiere.org/api/diagnostic.php` (réponse JSON avec tous les tests `passed: true`), tester la recherche publique, l'ajout de contribution et la connexion administrateur.

---

## 6. Critères d'Acceptation (AC-01 à AC-16)

| ID | Critère de Validation | Statut |
| :--- | :--- | :---: |
| **AC-01** | Recherche publique plafonnée à 1000 fiches, ≥ 2 caractères, excluant `en_attente`, `non_identifiee` et propositions ciblées. | Validé |
| **AC-02** | Recherche phonétique `nom OR nom_conjoint` FR/AR (en ligne et hors-ligne) avec badge « Correspondance via nom d'époux ». | Validé |
| **AC-03** | Gestion complète de la corbeille 30 jours et fusion des doublons avec instantané de restauration (`trashed_tombes`). | Validé |
| **AC-04** | Stabilité Leaflet sur mobile/bureau sans erreur `Invalid LatLng (NaN, NaN)`. | Validé |
| **AC-05** | Téléchargement direct du Cahier des Charges à jour depuis l'administration (`/CAHIER_DES_CHARGES.md`). | Validé |
| **AC-06** | Interface bilingue RTL (arabe) / LTR (français) responsive mobile et bureau. | Validé |
| **AC-07** | Clavier virtuel arabe et suggestions phonétiques temps réel fonctionnels dans recherche et formulaires. | Validé |
| **AC-08** | Bascule admin d'une allée en « Fermée / Obstacle » persistée dans MySQL (`landmarks`) et prise en compte dans le guidage. | Validé |
| **AC-09** | Calibration GPS assistée (`accuracy ≤ 5 m`, forçage `5–12 m` après 15 s) et arrêt garanti via `clearWatch`. | Validé |
| **AC-10** | Saisie bilingue simultanée FR/AR, enregistrement de `langue_reference` et affichage prioritaire de la langue d'origine. | Validé |
| **AC-11** | File hors-ligne poussant toute contribution avec `statut = 'en_attente'` (forcé côté serveur PHP). | Validé |
| **AC-12** | Filtres combinés année de décès (`± 2 ans`) et numéro de carré (`1–103`). | Validé |
| **AC-13** | Boussole magnétique temps réel avec autorisation iOS Safari et bascule cap GPS. | Validé |
| **AC-14** | Build Vite 100 % statique dans `dist/` sans Node.js ni Supabase, excluant automatiquement `dist/assets/aistudio/`. | Validé |
| **AC-15** | API REST PDO (`public/api/*.php`) 100 % compatible **PHP 7.4.33** et **PHP 8.x** (aucune syntaxe PHP 8+, JSON propre même avec `open_basedir`/`display_errors`). | Validé |
| **AC-16** | Diagnostic `/api/diagnostic.php` opérationnel sans planter sur base vide et workflow CI/CD `.github/workflows/deploy.yml` publié vers la branche `production`. | Validé |

---
*Fin du Cahier des Charges v4.0 — Mémoire d'Aïn El Beïda (`geocimetiere.org`)*

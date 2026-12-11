# Cahier des Charges — Application Web « Mémoire d'Aïn El Beïda » (`ذاكرة عين البيضاء`)

**Version :** 2.5  
**Objet :** Cartographie interactive hors-ligne, recherche privée bilingue FR/AR, guidage par points de repère & GPS, contribution citoyenne modérée et gestion multi-administrateurs pour le **Cimetière d'Aïn El Beïda (Oran, Algérie)**  
**Conformité :** Loi algérienne n° 18-07 relative à la protection des données à caractère personnel  
**Modèle économique :** 100 % gratuit (zéro abonnement, infrastructure Free Tier & Open Source)

---

## 1. Contexte, Initiative Citoyenne et Objectifs

### 1.1 Contexte et Mission
Le cimetière d'Aïn El Beïda à Oran s'étend sur environ **130 hectares** organisés en **103 carrés délimités** par les allées piétonnes existantes (périmètre géographique réel centré autour de `35.6608, -0.6612`).  
**Mémoire d'Aïn El Beïda** est une **initiative citoyenne gratuite** conçue pour aider les familles et les visiteurs à localiser facilement les sépultures de leurs proches, même sans connexion Internet sur place.

### 1.2 Principes Fondamentaux et Protection de la Vie Privée (Loi n° 18-07)
- **Données strictement limitées aux défunts** : seuls le nom, le prénom, les dates (naissance/décès), l'emplacement (carré, secteur/allée, coordonnées GPS) et un éventuel repère visuel textuel sont affichés.
- **Aucune donnée personnelle de personnes vivantes** : aucun numéro de téléphone, adresse privée ou exploitation commerciale.
- **Zéro photo dans l'application** : la fonctionnalité photo est définitivement désactivée côté interface et côté serveur (`photo_url = null`) afin de garantir le respect des lieux et éviter toute présence involontaire de visiteurs sur une image.
- **Protection stricte du registre** : aucun accès direct du navigateur à la base de données ; toute recherche passe exclusivement par le serveur, exige un nom de famille (2 caractères minimum), limite les résultats à **20 fiches maximum** et applique une **limitation du nombre de requêtes** par adresse IP.
- **Droit de rectification et de suppression** : un formulaire dédié dans la section *À propos & Contact* permet à tout membre d'une famille de signaler une erreur, une anomalie ou de demander la suppression d'une fiche, traitée en priorité par les administrateurs.

---

## 2. Profils Utilisateurs, Rôles et Permissions

| Rôle | Accès | Permissions détaillées |
| :--- | :--- | :--- |
| **Visiteur / Famille** | Public (sans compte) | Lancer une recherche phonétique FR/AR par nom de famille (20 résultats max, uniquement les fiches validées), distinguer les homonymes grâce aux dates de naissance et de décès, consulter la fiche et l'itinéraire par points de repère, activer le guidage GPS piéton, enregistrer jusqu'à **10 proches en favoris privés hors-ligne** sur son téléphone, télécharger la carte HD (PNG), la carte interactive autonome (.html) ou un **QR Code lisible hors-ligne**, et envoyer un signalement / demande Loi 18-07. |
| **Contributeur / Bénévole** | Public (sans compte) | Pointer une tombe sur la carte (en cliquant sur un carré, sur un croissant, sur une tombe « sans nom » visible au zoom fort dans le carré, ou partout dans le périmètre géographique du cimetière — les tombes hors carré étant rattachées automatiquement *"À côté du Carré XX"*), remplir la fiche ou proposer une modification. **Toute contribution est enregistrée immédiatement en temps réel, puis publiée immédiatement sur la carte publique dès validation par un administrateur.** |
| **Administrateur délégué** | Authentifié (Compte Google autorisé via Firebase Auth) | Accéder à l'espace Administration verrouillé : valider/publier en un clic les nouvelles fiches, identifications et modifications (comparatif côte à côte), modifier ou supprimer une fiche (archivage automatique 30 jours en Corbeille), fusionner des doublons avec annulation possible, restaurer depuis la Corbeille, consulter l'historique d'actions (filtre Loi 18-07), traiter les messages/signalements, déclencher ou suivre la synchronisation Supabase, et exporter le registre CSV. |
| **Administrateur principal (Propriétaire)** | Authentifié (`fellatarik@gmail.com`) | Toutes les permissions d'un administrateur délégué **plus** la gestion des comptes administrateurs autorisés (ajout par adresse e-mail Google et révocation). Le compte propriétaire principal est protégé contre toute suppression ou auto-révocation. |

---

## 3. Fonctionnalités Détaillées par Module

### 3.1 Recherche Privée Bilingue FR / عربي (RTL)
- **Interface bilingue complète** avec bascule instantanée `FR ↔ العربية` et adaptation automatique de la direction de lecture (LTR / RTL).
- **Recherche phonétique tolérante** : associe automatiquement les écritures arabes et françaises (`بن علي` ↔ `BENALI` ↔ `Ben Ali`, `قدور` ↔ `KADDOUR`, etc.).
- **Filtres combinables** : Nom de famille (obligatoire, ≥ 2 caractères), Prénom (facultatif), Carré (`Carré 01` à `Carré 103`), Secteur/Zone, Année de décès.
- **Homonymes conservés et distingués** : les personnes portant le même nom et prénom sont conservées ; leurs **dates de naissance et de décès** sont mises en évidence comme critère clé de distinction dans la liste des résultats et dans l'espace administrateur.
- **Protection anti-extraction du registre** :
  - Seules les tombes `statut = 'valide'` sont retournées au public.
  - Plafond strict de **20 résultats maximum** par recherche (avec bandeau invitant à préciser le prénom, le carré ou l'année si plus de 20 concordances existent).
  - Limitation serveur stricte (`25` recherches par minute et par IP).

### 3.2 Carte Interactive Auto-Hébergée, Points de Repère & Guidage
- **Fond de carte hors-ligne conforme et auto-hébergé** :
  - La vue **Plan local** est servie directement par notre propre serveur (`GET /api/tiles/:z/:x/:y.svg`) : tuiles vectorielles SVG ultra-légères dessinant le périmètre réel du cimetière, les 103 carrés numérotés, les grandes allées et les points de repère.
  - **Aucune collecte massive de tuiles tierces** : le préchargement hors-ligne PWA ne télécharge que nos propres tuiles `/api/tiles/...`. La vue **Satellite** reste disponible en option en ligne uniquement.
- **Grands points de repère du cimetière (carte + guidage)** :
  - Affichés sur la carte (activables/désactivables via le bouton **Repères**) avec des libellés fonctionnels clairs sans noms inventés : **Entrée principale (Nord-Ouest)**, **Accès Est**, **Accès Sud**, **Mosquée / Salle de prière**, **Parkings (Principal et Est)**, **Points d'eau (Ouest, Centre, Sud, Est)** et **Grandes allées internes**.
  - **Guidage par points de repère** intégré sur chaque fiche défunt et dans la bannière de guidage (ex. : *« Entrez par Entrée principale (Nord-Ouest), puis suivez la Grande allée centrale vers Carré 05 · Repère proche : Point d'eau Ouest à 65 m »*), idéal pour les personnes âgées ou sans GPS.
- **Guidage piéton GPS temps réel (« M'y conduire »)** : suivi continu de la position, distance restante, temps de marche estimé, cap cardinal, tracé OSRM avec repli ligne directe hors-ligne, et ouverture directe dans Google Maps.

### 3.3 Section « Mes Proches Sauvegardés » (Favoris Privés Hors-Ligne)
- Chaque famille peut sauvegarder jusqu'à **10 proches maximum** directement dans la mémoire privée de son téléphone (`localStorage`), **sans créer de compte** et sans aucun envoi au serveur.
- Les fiches sauvegardées apparaissent dans un encart dédié **« Mes proches sauvegardés (X/10) »** accessible en un clic pour rouvrir la fiche, la localisation sur la carte et le guidage, **même sans réseau**.

### 3.4 Export Hors-Ligne & Génération de QR Code
- **Image HD de la carte + résultats (PNG)** : plan complet des 103 carrés, marqueurs numérotés et QR Code intégré, prêt à partager sur WhatsApp ou à imprimer.
- **Carte interactive autonome (`.html`)** : fichier autonome ouvrable hors-ligne dans n'importe quel navigateur sans lancer l'application.
- **QR Code 100 % hors-ligne** (mode texte GPS lisible directement par la caméra sans Internet ni application, ou mode lien autonome `#carte=...`).

### 3.5 Contribution Citoyenne, Périmètre Géographique & Tombes « Sans Nom »
- **Tous les symboles de croissant (`☪`) sont des tombes renseignables** dans les limites géographiques du cimetière d'Aïn El Beïda.
- **Gestion hors carré dans le périmètre** : tout point situé à l'intérieur du périmètre géographique du cimetière mais en dehors d'un carré numéroté est accepté et automatiquement désigné **« À côté du Carré XX »** (carré le plus proche). Tout point hors du périmètre du cimetière est bloqué.
- **Tombes « sans nom » visibles uniquement au zoom dans un carré précis** : en mode contribution, lorsqu'un visiteur zoome fortement (`zoom ≥ 18`) à l'intérieur d'un carré précis, les tombes `non_identifiee` déjà recensées dans ce carré apparaissent en marqueurs gris cliquables (via `GET /api/tombes/unnamed?carre=...`, qui ne divulgue jamais de tombes identifiées). Le visiteur peut cliquer dessus pour l'identifier directement au lieu de créer un doublon.
- **Publication immédiate dès validation administrateur** :
  - Toute nouvelle tombe, tombe sans nom, identification ou proposition de modification soumise par le public est enregistrée immédiatement en temps réel avec le statut `en_attente`.
  - Elle n'apparaît pas dans la recherche publique tant qu'un administrateur ne l'a pas vérifiée.
  - Dès que l'administrateur clique sur **Valider**, la fiche est publiée et synchronisée **immédiatement en temps réel** (flux SSE) avec message de confirmation sur les écrans connectés.

### 3.6 Sauvegarde de Secours Automatique & Synchronisation Temps Réel
- **Double résilience des données** :
  - Base principale : **Supabase (PostgreSQL)** via l'API serveur sécurisée (zéro clé côté navigateur).
  - **Sauvegarde de secours locale automatique** (`data/tombes.json` + `data/sync_state.json`) : chaque écriture réussie sur Supabase est automatiquement mise en miroir localement ; si Supabase n'est pas encore connecté ou est temporairement inaccessible, l'application bascule automatiquement sur la sauvegarde de secours locale sans aucune perte de données.
- **Resynchronisation automatique & manuelle** : dès le démarrage du serveur, à la reconnexion ou via le bouton **« Synchroniser maintenant »** dans l'espace Administration, les fiches en attente de synchronisation sont envoyées vers Supabase (`upsert`) avec confirmation visuelle et diffusion temps réel (SSE).
- **Bot automatique 24h (Anti-mise en pause Supabase)** :
  - Un bot serveur intégré (`supabaseKeepAliveBot`) se connecte automatiquement à la base Supabase **toutes les 24 heures**, vérifie et synchronise les données locales et distantes, et effectue une **opération d'écriture SQL idempotente (sans modifier aucune donnée)** même lorsque les données sont strictement identiques.
  - Cette activité régulière (lecture + écriture toutes les 24h) garantit que le projet **Supabase Free Tier reste toujours actif** et n'est jamais mis en pause automatiquement pour inactivité.
  - Pilotable à tout moment depuis l'espace Administrateur (*Lancer le bot 24h*, horodatage du dernier et du prochain passage) et compatible avec un planificateur externe via la route sécurisée `POST /api/cron/keepalive` (`KEEPALIVE_CRON_SECRET`).
- **File hors-ligne navigateur** : si le téléphone du contributeur n'a pas de réseau au cimetière, sa contribution est mise en file d'attente locale et envoyée automatiquement dès le retour de la connexion.

### 3.7 Espace Administrateur Verrouillé, Corbeille (30 jours) & Historique
- **Accès strictement verrouillé** : connexion Google obligatoire (Firebase Auth) + vérification serveur du jeton JWT et de la liste blanche multi-administrateurs (`fellatarik@gmail.com` + comptes délégués).
- **Onglets d'administration** :
  1. **À valider** : file des nouvelles fiches, identifications de tombes sans nom et propositions de modifications (comparatif côte à côte) avec validation et publication immédiate en un clic.
  2. **Toutes les fiches** : recherche complète, édition (y compris coordonnées GPS et statut), export CSV UTF-8.
  3. **Doublons** : détection automatique (proximité < 4 m ou noms similaires, en préservant les homonymes ayant des dates de naissance/décès distinctes) avec fusion en un clic.
  4. **Messages** : traitement des signalements d'erreurs, anomalies et demandes de rectification/suppression (Loi n° 18-07).
  5. **Corbeille & Historique (30 jours)** :
     - **Corbeille (rétention 30 jours)** : toute suppression ou fusion d'une tombe archive la fiche d'origine (et l'état avant fusion de la fiche principale). Un bouton **Restaurer** (ou **Annuler la fusion**) rétablit la fiche exacte en un clic.
     - **Historique chronologique des actions** : trace complète (qui a validé, modifié, supprimé, fusionné, restauré ou traité une demande Loi 18-07) avec filtre dédié *Loi 18-07*.
  6. **Administrateurs** *(réservé au propriétaire)* : ajout et révocation d'administrateurs par adresse e-mail Google.

---

## 4. Architecture Technique et Tables Supabase (PostgreSQL)

### 4.1 Architecture Générale
- **Frontend** : React 19, TypeScript, Vite 8 (`vite-plugin-pwa` + Workbox), Tailwind CSS v4, Leaflet (`preferCanvas: true`).
- **Backend** : Express (`server.ts`, port `3000`) servant l'API REST `/api/*`, le flux temps réel SSE `/api/tombes/stream` et le serveur de tuiles cartographiques auto-hébergées `/api/tiles/:z/:x/:y.svg`.
- **Sécurité** : en-têtes HTTP durcis (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), limitation de débit par IP sur recherche / contributions / signalements / admin, validation stricte de tous les paramètres côté serveur, zéro clé privée dans le code client.

### 4.2 Tables Nécessaires dans Supabase

#### 1. `public.tombes` *(table principale — déjà créée)*
| Colonne | Type SQL | Contraintes | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY`, défaut `gen_random_uuid()` | Identifiant unique de la sépulture |
| `nom` | `TEXT` | `NOT NULL`, indexé | Nom de famille (majuscules) ou `NON IDENTIFIÉE` |
| `prenom` | `TEXT` | `NOT NULL`, indexé | Prénom ou `Tombe sans nom` |
| `date_naissance` | `DATE` | Nullable | Date de naissance (`AAAA-MM-JJ`) — clé homonymes |
| `date_deces` | `DATE` | Nullable, indexé | Date de décès (`AAAA-MM-JJ`) — clé homonymes |
| `carre` | `TEXT` | `NOT NULL`, indexé | `Carré 01`–`Carré 103` ou `À côté du Carré XX` |
| `region_carre` | `TEXT` | `NOT NULL` | Secteur / Allée |
| `latitude` | `DOUBLE PRECISION` | `NOT NULL` | Latitude WGS84 (dans le périmètre du cimetière) |
| `longitude` | `DOUBLE PRECISION` | `NOT NULL` | Longitude WGS84 (dans le périmètre du cimetière) |
| `photo_url` | `TEXT` | Toujours `NULL` | Désactivé définitivement (zéro photo) |
| `notes` | `TEXT` | Nullable | Repère visuel textuel (et lien technique `cibleTombeId` en attente) |
| `statut` | `TEXT` | `valide` / `en_attente` / `non_identifiee` | Statut éditorial |
| `date_ajout` | `TIMESTAMPTZ` | `NOT NULL`, défaut `NOW()` | Date de création |

#### 2. `public.signalements` *(messages & requêtes Loi n° 18-07)*
`id (UUID PK)`, `type (erreur | anomalie | suppression | autre)`, `tombe_id (UUID nullable)`, `tombe_label (TEXT)`, `nom_expediteur (TEXT)`, `contact (TEXT nullable)`, `lien_parente (TEXT nullable)`, `message (TEXT NOT NULL)`, `statut (nouveau | traite)`, `date_creation (TIMESTAMPTZ)`.

#### 3. `public.admin_users` *(comptes administrateurs autorisés)*
`id (UUID PK)`, `email (TEXT UNIQUE NOT NULL)`, `nom (TEXT)`, `role (owner | admin)`, `added_by (TEXT)`, `date_ajout (TIMESTAMPTZ)`.

#### 4. `public.tombes_corbeille` *(corbeille 30 jours — restauration en un clic)*
`id (UUID PK)`, `tombe_id (UUID NOT NULL)`, `tombe_snapshot (JSONB NOT NULL)`, `reason (admin_delete | merge_absorbed | loi_18_07_delete | rejected_submission)`, `deleted_by (TEXT NOT NULL)`, `deleted_at (TIMESTAMPTZ NOT NULL)`, `expires_at (TIMESTAMPTZ NOT NULL)`, `note (TEXT)`, `merged_into_id (UUID nullable)`, `primary_before_merge (JSONB nullable)`.

#### 5. `public.admin_audit_logs` *(historique des actions administrateur)*
`id (UUID PK)`, `action (TEXT NOT NULL)`, `actor_email (TEXT NOT NULL)`, `target_id (TEXT)`, `target_label (TEXT NOT NULL)`, `details (TEXT)`, `loi_18_07 (BOOLEAN DEFAULT FALSE)`, `created_at (TIMESTAMPTZ NOT NULL)`.

> **Note :** Si certaines tables annexes (`admin_users`, `tombes_corbeille`, `admin_audit_logs`, `signalements`) ne sont pas encore créées dans Supabase, le serveur les sauvegarde automatiquement en local (`data/*.json`) sans jamais bloquer l'application.

---

## 5. Routes API Principales

| Méthode & Route | Accès | Rôle |
| :--- | :--- | :--- |
| `GET /api/tombes` | Public (limité `25 req/min`) | Recherche phonétique FR/AR par nom (`≥ 2` car.), retourne uniquement `valide`, **20 résultats max** |
| `GET /api/tombes/unnamed?carre=...` | Public (limité `25 req/min`) | Retourne uniquement les tombes `non_identifiee` d'un carré précis (utilisé au zoom `≥ 18` en mode contribution) |
| `GET /api/tombes/stream` | Public (SSE) | Synchronisation temps réel des validations, modifications, restaurations et suppressions |
| `GET /api/tiles/:z/:x/:y.svg` | Public (cache 7 jours) | Tuiles cartographiques SVG auto-hébergées du cimetière (100 % conformes hors-ligne) |
| `POST /api/tombes` | Public (limité `15 req/5 min`) | Soumission d'une tombe, identification ou modification (`statut = en_attente`, `photoUrl = null`, contrôle périmètre) |
| `POST /api/reports` | Public (limité `8 req/10 min`) | Envoi d'un signalement ou d'une demande de rectification / suppression (Loi n° 18-07) |
| `GET /api/cahier-des-charges` | Public | Téléchargement du présent cahier des charges (`CAHIER_DES_CHARGES.md`) |
| `GET/PATCH/DELETE /api/admin/tombes*` | Admin Google (JWT) | Modération complète, validation immédiate, fusion de doublons et archivage Corbeille 30 jours |
| `GET/POST /api/admin/sync-status` & `sync-now` | Admin Google (JWT) | Suivi de l'état Supabase / sauvegarde de secours locale et synchronisation manuelle |
| `GET/POST /api/admin/bot-status` & `bot-run` | Admin Google (JWT) | État et lancement à la demande du Bot automatique 24h (anti-pause Supabase) |
| `POST /api/cron/keepalive` | Jeton `KEEPALIVE_CRON_SECRET` | Déclencheur externe sécurisé (optionnel) pour exécuter le Bot 24h sur hébergement *scale-to-zero* |
| `GET/POST/DELETE /api/admin/trash*` & `audit` | Admin Google (JWT) | Restauration depuis la Corbeille (30 j), annulation de fusion, purge définitive et journal d'actions |
| `GET/POST/DELETE /api/admin/users*` | Admin Google (JWT) | Liste et gestion des comptes administrateurs (ajout/révocation réservés au propriétaire) |

---

## 6. Parcours Utilisateur Étape par Étape

1. **Retrouver un proche** : l'utilisateur ouvre l'application (en français ou en arabe), saisit le nom de famille (≥ 2 lettres), distingue si besoin les homonymes via les dates de naissance/décès, clique sur la fiche -> voit aussitôt la localisation, les repères d'accès (*Entrée + Grande allée + Point d'eau*), peut lancer **M'y conduire**, **Sauvegarder dans Mes proches** (jusqu'à 10 fiches hors-ligne) ou **Télécharger la carte & QR hors-ligne**.
2. **Enrichir le registre sur place** : le visiteur clique sur **Ajouter sur la carte**, choisit un carré (ou sa position GPS), zoome (`≥ 18`) pour voir les éventuelles tombes sans nom existantes (marqueurs gris) et les croissants disponibles, clique sur l'emplacement (même hors carré dans le périmètre) et enregistre -> confirmation immédiate en temps réel, puis publication immédiate dès qu'un administrateur valide.
3. **Administrer et sécuriser** : l'administrateur se connecte via Google, valide les fiches en attente (publication temps réel immédiate), traite les demandes Loi 18-07, vérifie l'état de synchronisation Supabase/sauvegarde de secours et dispose à tout moment de la **Corbeille 30 jours** et de l'**Historique d'actions** pour éviter toute perte accidentelle.

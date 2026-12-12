# Cahier des Charges & Spécifications Techniques — Version 3.4
**Application Web :** « Mémoire d'Aïn El Beïda » (`ذاكرة عين البيضاء`)  
**Cible :** Cimetière d'Aïn El Beïda (Oran, Algérie — ~130 hectares, 103 carrés délimités)  
**Conformité légale :** Loi algérienne n° 18-07 relative à la protection des données à caractère personnel  
**Licence & Modèle :** 100 % gratuit, non commercial, résilient (Supabase PostgreSQL + Sauvegarde locale de secours)

---

## Journal des Modifications (Changelog)
- **Version 3.4 (Décembre 2026)** :
  - **Modèle de données bilingue & Langue de référence (`REQ-01, REQ-14, REQ-27`)** : ajout sur `tombes` des variantes explicites `nom_fr`, `nom_ar`, `prenom_fr`, `prenom_ar`, `nom_conjoint_fr`, `nom_conjoint_ar`, `notes_fr`, `notes_ar` et `langue_reference` (`'fr'` ou `'ar'`), avec rétrocompatibilité totale sur `nom`, `prenom`, `nom_conjoint`, `notes` et repli silencieux avant migration SQL.
  - **Formulaires de contribution bilingues simultanés FR/AR (`REQ-01, REQ-02, REQ-14`)** : les 5 formulaires (ajout complet, ajout rapide sur carte, identification de tombe sans nom, proposition de modification et modération/édition administrateur) proposent la saisie simultanée en Français et en Arabe (avec clavier virtuel arabe intégré). La saisie dans une langue génère automatiquement en temps réel une proposition de translittération dans l’autre champ (« Traduction suggérée — modifiable ») avec respect des retouches manuelles et détection/bascule de la `langue_reference`.
  - **Affichage prioritaire selon la langue du contributeur (`REQ-04, REQ-07, REQ-08`)** : sur les cartes de résultats, la fiche détaillée, les infobulles cartographiques, le bandeau de guidage, « Mes proches sauvegardés » et les exports hors-ligne (PNG, HTML autonome, QR code, CSV), la langue d’origine (`langue_reference`) apparaît en titre principal (`dir="rtl"` si arabe, `dir="ltr"` si français) suivie de la traduction secondaire plus discrète dessous.
- **Version 3.3 (Décembre 2026)** :
  - **Aide à la translittération & Clavier virtuel arabe (`REQ-01, REQ-02, REQ-04`)** : ajout d'un bouton clavier discret dans les champs de saisie (recherche publique et formulaires d'ajout/contribution/modification) ouvrant un clavier virtuel arabe compact avec particules usuelles (`بن`, `ولد`, `ال`, `عبد`, `بو`, `أبو`), complété par des suggestions phonétiques dynamiques en temps réel depuis la saisie latine (ex. `Benali` → `بن علي`, `Kaddour` → `قدور`, `Dahmane` → `دحمان`).
  - **Obstacles, Allées fermées & Points d'accès piétons (`REQ-10, REQ-11`)** : ajout de l'attribut `est_praticable` (`estPraticable`, défaut `true`) sur les allées et repères, création du type de repère « Accès piéton carré » (`pedestrian_access`), bascule administrateur en 1 clic entre allée « Praticable » et « Fermée / Obstacle » (tracé rouge pointillé + alerte), et calcul d'itinéraire piéton priorisant les points d'accès et allées praticables sans traverser les obstacles ni murets.
  - **Calibration GPS assistée sur le terrain (`REQ-14`)** : suivi GPS continu via `navigator.geolocation.watchPosition` (`enableHighAccuracy: true, maximumAge: 0`) avec jauge visuelle à 3 états (`> 10 m` rouge, `5–10 m` orange, `≤ 5 m` vert), blocage de validation tant que `accuracy > 5 m` (avec option de forçage contrôlée entre `5 m` et `12 m` après `15 s` d'attente) et enregistrement de la précision `gps_accuracy` pour la modération administrateur.
- **Version 3.2 (Décembre 2026)** :
  - **Nom de famille du conjoint / Nom d'épouse (`nom_conjoint`)** : ajout du champ facultatif sur l'ensemble des formulaires (ajout direct, contribution, proposition de modification, fiche détaillée, administration), prise en compte dans la recherche phonétique FR/AR en ligne et hors-ligne (y compris requêtes combinées), et affichage explicite dans les résultats de recherche, la fiche détaillée, « Mes proches sauvegardés », les infobulles cartographiques, les exports hors-ligne (PNG, HTML, QR code, CSV) et l'espace de modération.
  - **Fusion en masse atomique & source de vérité Supabase** : création de la route atomique `POST /api/admin/tombes/bulk-merge` gérant la résolution des chaînes de doublons en une seule requête (évitant tout dépassement de quota), et sécurisation de la synchronisation au démarrage pour que Supabase reste l'unique source de vérité sans jamais recréer de fiches supprimées ou fusionnées.
  - **Sécurité cartographique Leaflet** : ajout de garde-fous de coordonnées finies et de visibilité de conteneur (`leafletSafe.ts` + `ResizeObserver`) éliminant les erreurs `Invalid LatLng (NaN, NaN)` lors des bascules liste/carte sur mobile.
  - **Téléchargement direct du Cahier des Charges** : exposition de la route `/api/cahier-des-charges` depuis l'espace administrateur.
- **Version 3.0 (Décembre 2026)** :
  - Séparation des statuts (`valide`, `en_attente`, `non_identifiee`) et propositions de modification ciblées (`cibleTombeId`), détection spatiale des doublons et normalisation phonétique FR/AR avec gestion des particules.
  - Renforcement vie privée (hachage IP HMAC-SHA256, corbeille 30 jours et anonymisation Loi 18-07 à 7 jours, suppression définitive des photos).
  - Résilience PWA hors-ligne, tuiles locales SVG auto-hébergées, exports carte HD + QR code autonome, bot keep-alive Supabase 24h et vérification d'intégrité SHA-256.

---

## 1. Exigences Fonctionnelles et Numérotées (REQ-01 à REQ-27)

### Module 1 : Recherche, Translittération, Conjoint et Consultation (REQ-01 à REQ-08)
- **REQ-01** : Interface bilingue instantanée `FR ↔ العربية` avec bascule automatique de direction (LTR / RTL), traduction des carrés/secteurs, **clavier virtuel arabe compact intégré** dans les champs de saisie (incluant les particules `بن`, `ولد`, `ال`, `عبد`, `بو`, `أبو`) et **préservation de la langue d'origine (`langue_reference`)** saisie par chaque contributeur.
- **REQ-02** : La recherche phonétique associe automatiquement les graphies françaises et arabes (`بن علي` ↔ `BENALI`, `قدور` ↔ `KADDOUR`, `دحمان` ↔ `DAHMANE`, etc.) sur l'ensemble des variantes (`nom`, `nomFr`, `nomAr`, `prenom`, `prenomFr`, `prenomAr`, `nomConjoint`, `nomConjointFr`, `nomConjointAr`) en neutralisant voyelles brèves et particules (`ben`, `ould`, `el`, `ابن`, `بن`, `ولد`, `ال`), propose **en temps réel des suggestions cliquables / translittérations modifiables** et applique un **moteur unifié en ligne et hors-ligne** évaluant `(nom ≈ requête OR nom_conjoint ≈ requête) AND (prénom ≈ prénom_saisi)`.
- **REQ-03** : La recherche nécessite au moins 2 caractères sur le nom (ou un lien UUID direct) afin de protéger la vie privée des familles et d'interdire l'affichage complet du registre. Les sépultures non identifiées (`non_identifiee`) et les propositions de modification en attente (`cibleTombeId`) sont strictement exclues de la recherche publique.
- **REQ-04** : **Nom du conjoint / Nom d'épouse (`nomConjoint` / `nomConjointFr` / `nomConjointAr`)** : champ facultatif facilitant la recherche des femmes mariées connues sous le nom marital (ex. défunte `BENCHERIF`, nom du conjoint `DAHMANE`). Saisir uniquement `DAHMANE` ou `دحمان` dans le champ Nom suffit à retrouver la fiche (en ligne comme en mode hors-ligne). Les résultats et la fiche détaillée affichent en priorité la langue de référence (« **Prénom NOM** (épouse **CONJOINT**) » ou « **الاسم اللقب** (زوجة **لقب الزوج**) ») avec la traduction secondaire dessous, ainsi qu’un badge discret « Correspondance via nom d'époux / مطابقة عبر لقب الزوج » lorsqu’une fiche est trouvée via le nom marital.
- **REQ-05** : Les homonymes (personnes ayant les mêmes noms et prénoms) sont conservés distinctement et identifiables grâce à leurs dates de naissance, dates de décès et nom du conjoint.
- **REQ-06** : La recherche publique est plafonnée à **1000 résultats maximum** (`MAX_PUBLIC_SEARCH_RESULTS = 1000`) avec regroupement par carrés correspondants.
- **REQ-07** : La section « Mes proches sauvegardés » permet de stocker jusqu'à 10 fiches dans le navigateur (`localStorage`) consultables à 100 % hors-ligne, avec respect strict de la langue prioritaire d'affichage (`langueReference`).
- **REQ-08** : Génération instantanée d'exports hors-ligne autonomes : affiche HD (PNG) avec QR code intégré, carte interactive autonome (`.html`), résumé texte QR `geo:lat,lng` et lien de partage autonome (`#carte=...`), intégrant tous la ligne principale et la traduction secondaire bilingues.

### Module 2 : Carte Interactive, Obstacles, Accès Piétons et Guidage (REQ-09 à REQ-13)
- **REQ-09** : La carte interactive Leaflet modélise le périmètre réel du cimetière d'Aïn El Beïda (Oran) et ses 103 carrés numérotés, avec sécurisation des opérations de centrage sur conteneurs masqués (`leafletSafe.ts` + `ResizeObserver`).
- **REQ-10** : Les repères clés (Entrées, Mosquée, Parkings, Points d'eau, **Accès piétons carrés**, **Allées / Passages**) disposent de l'attribut `est_praticable` (`estPraticable`, défaut `true`) persistant dans Supabase (`landmarks`) et sauvegarde locale. L'administrateur peut basculer en 1 clic une allée entre « Praticable » et « Fermée / Obstacle » (tracé rouge pointillé et badge d'alerte).
- **REQ-11** : Le guidage piéton GPS en temps réel évite les allées ou accès marqués comme fermés (`est_praticable = false`), priorise le point d'« Accès piéton carré » ou l'allée praticable la plus proche du carré cible avant le tronçon final vers la sépulture, et calcule distance, orientation et temps de marche estimé (avec lien de secours Google Maps).
- **REQ-12** : Les tuiles locales SVG auto-hébergées (`/api/tiles/:z/:x/:y.svg`) assurent la cartographie sans dépendance critique (incluant le rendu des allées fermées et accès piétons), complétées par une vue satellite optionnelle et un préchargement hors-ligne.
- **REQ-13** : En mode hors-ligne, un indicateur dédié informe l'utilisateur et les contributions saisies sont mises en file d'attente locale puis synchronisées automatiquement dès le retour de la connexion.

### Module 3 : Contributions Publiques, Calibration Terrain et Modération (REQ-14 à REQ-18)
- **REQ-14** : Tout visiteur peut pointer une tombe dans les limites du cimetière, identifier une tombe « sans nom » (visible au zoom $\ge 18$ dans un carré ciblé) ou proposer une modification/déplacement GPS sur une fiche existante. Tous les formulaires offrent la **saisie bilingue simultanée Français / Arabe** (avec proposition de translittération modifiable en temps réel et choix explicite/automatique de `langue_reference`). Lors des pointages terrain, la **calibration GPS assistée continue** (`watchPosition`, haute précision) affiche une jauge à 3 états (`> 10 m` rouge, `5–10 m` orange, `≤ 5 m` vert), bloque la validation tant que `accuracy > 5 m` (avec option de forçage entre `5 m` et `12 m` après `15 s`) et enregistre `gps_accuracy`.
- **REQ-15** : Les propositions de modification et nouvelles fiches sont modérées par un administrateur ; les actualisations temps réel sont diffusées via Server-Sent Events (`/api/tombes/stream`).
- **REQ-16** : L'analyse des doublons croise noms normalisés (toutes graphies FR/AR), dates de naissance/décès (préservant les homonymes aux dates distinctes) et proximité GPS (`< 3,5 m` ou `< 8 m` à nom identique), avec alerte en amont lors des ajouts publics.
- **REQ-17** : L'espace administrateur offre la validation/modification bilingue complète en un clic, la comparaison côte à côte des propositions (incluant `langue_reference`, variantes FR/AR et alerte sur `gps_accuracy`), la fusion individuelle et la **fusion en masse atomique** (`/api/admin/tombes/bulk-merge`) avec résolution des chaînes de doublons.
- **REQ-18** : Toute suppression ou fusion archive la fiche d'origine (et l'instantané pré-fusion) dans la Corbeille pendant 30 jours (ou 7 jours avec anonymisation pour motif Loi 18-07), avec restauration en un clic.

### Module 4 : Sécurité, Vie Privée, Synchronisation et Anti-Abus (REQ-19 à REQ-27)
- **REQ-19** : **Conformité Loi n° 18-07** : aucune photo n'est collectée ni stockée (`photo_url` désactivé). Seules les coordonnées strictement nécessaires aux signalements (purgés après traitement) et aux comptes administrateurs sont conservées.
- **REQ-20** : Les adresses IP sont hachées cryptographiquement côté serveur (HMAC-SHA256 avec sel éphémère en mémoire) uniquement pour la limitation de débit en fenêtre glissante.
- **REQ-21** : Limitation de débit stricte par route (`searchRateLimit` : 25/min, `contributionRateLimit` : 30/15 min, `messageRateLimit` : 10/15 min, `adminRateLimit` : 120/5 min) et validation stricte des champs côté serveur.
- **REQ-22** : Authentification administrateur exclusive via Firebase Auth (vérification JWT côté serveur) couplée à une liste blanche d'administrateurs gérée par le propriétaire.
- **REQ-23** : **Source de vérité Supabase** : les sauvegardes locales (`data/tombes.json`, `data/landmarks.json`, `data/alleys_status.json`) servent uniquement de miroir de secours ; seules les modifications explicitement effectuées hors-ligne (`pendingUpsertIds` / `pendingDeleteIds`) sont poussées lors de la reconnexion, empêchant toute réapparition de fiches supprimées ou fusionnées.
- **REQ-24** : Export complet JSON avec contrôle d'intégrité SHA-256, test de restauration vérifié, export CSV (incluant `langueReference` et colonnes FR/AR) et téléchargement direct du Cahier des Charges (`/api/cahier-des-charges`).
- **REQ-25** : Bot anti-pause Supabase automatique toutes les 24h (plus déclencheur webhook sécurisé `POST /api/cron/keepalive` protégé par `KEEPALIVE_CRON_SECRET`) afin de maintenir le projet Free Tier actif.
- **REQ-26** : Journal d'audit administrateur traçant chaque action de modération, fusion, restauration, gestion de repères/allées, synchronisation et demande Loi n° 18-07.
- **REQ-27** : **Schéma SQL Supabase v3.4** : la table `tombes` inclut les colonnes facultatives `gps_accuracy NUMERIC`, `nom_fr TEXT`, `nom_ar TEXT`, `prenom_fr TEXT`, `prenom_ar TEXT`, `nom_conjoint_fr TEXT`, `nom_conjoint_ar TEXT`, `notes_fr TEXT`, `notes_ar TEXT` et `langue_reference TEXT DEFAULT 'fr'` (avec repli automatique sans perte tant que la migration n'est pas exécutée) ; la table `landmarks` inclut `est_praticable BOOLEAN NOT NULL DEFAULT TRUE`.

---

## 2. Critères d'Acceptation (Acceptance Criteria)

| Exigence | Critère de Validation | Statut |
| :--- | :--- | :--- |
| **AC-01** | La recherche publique retourne au maximum 1000 fiches, exige au moins 2 caractères sur le nom, et exclut les fiches sans nom ou propositions ciblées. | Validé |
| **AC-02** | La recherche phonétique applique `nom OR nom_conjoint` en FR/AR (en ligne et hors-ligne), retourne la fiche sur saisie seule du nom d'époux et affiche le lien marital + le badge `Correspondance via nom d'époux`. | Validé |
| **AC-03** | La fusion en masse des doublons s'exécute atomiquement via `/api/admin/tombes/bulk-merge` et reste définitivement persistée après redémarrage ou reconnexion. | Validé |
| **AC-04** | La carte Leaflet gère sans erreur `Invalid LatLng (NaN, NaN)` les changements d'onglet mobile, le zoom, les allées fermées et les coordonnées invalides. | Validé |
| **AC-05** | Le déclencheur `/api/cron/keepalive` répond `200 OK` uniquement avec un jeton `KEEPALIVE_CRON_SECRET` valide et la route `/api/cahier-des-charges` fournit la documentation à jour. | Validé |
| **AC-06** | L'interface s'affiche correctement en mode RTL (arabe) et LTR (français) sur mobile et bureau. | Validé |
| **AC-07** | Le bouton clavier virtuel arabe et les suggestions phonétiques latines → arabes fonctionnent sur la recherche et les formulaires sans perturber la saisie clavier normale. | Validé |
| **AC-08** | La bascule administrateur d'une allée en « Fermée / Obstacle » met à jour la carte, les tuiles SVG et dévie le guidage piéton via un accès piéton praticable. | Validé |
| **AC-09** | La calibration GPS bloque l'enregistrement lorsque `accuracy > 5 m`, n'autorise le forçage qu'entre `5 m` et `12 m` après `15 s` et transmet `gps_accuracy` à la modération admin. | Validé |
| **AC-10** | La saisie bilingue simultanée FR/AR propose en temps réel la translittération modifiable dans l'autre langue, enregistre `langue_reference` et affiche en priorité la langue choisie par le contributeur (fiches, carte, favoris et exports PNG/HTML/QR/CSV). | Validé |

---
*Fin du Cahier des Charges v3.4 — Mémoire d'Aïn El Beïda*

# Cahier des Charges & Spécifications Techniques — Version 3.2
**Application Web :** « Mémoire d'Aïn El Beïda » (`ذاكرة عين البيضاء`)  
**Cible :** Cimetière d'Aïn El Beïda (Oran, Algérie — ~130 hectares, 103 carrés délimités)  
**Conformité légale :** Loi algérienne n° 18-07 relative à la protection des données à caractère personnel  
**Licence & Modèle :** 100 % gratuit, non commercial, résilient (Supabase PostgreSQL + Sauvegarde locale de secours)

---

## Journal des Modifications (Changelog)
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

## 1. Exigences Fonctionnelles et Numérotées (REQ-01 à REQ-26)

### Module 1 : Recherche, Conjoint et Consultation (REQ-01 à REQ-08)
- **REQ-01** : Interface bilingue instantanée `FR ↔ العربية` avec bascule automatique de direction (LTR / RTL) et traduction des carrés et secteurs.
- **REQ-02** : La recherche phonétique associe automatiquement les graphies françaises et arabes (`بن علي` ↔ `BENALI`, `قدور` ↔ `KADDOUR`, etc.) en neutralisant les voyelles brèves et les particules (`ben`, `ould`, `el`, `ابن`, `بن`, `ولد`, `ال`).
- **REQ-03** : La recherche nécessite au moins 2 caractères sur le nom (ou un lien UUID direct) afin de protéger la vie privée des familles et d'interdire l'affichage complet du registre. Les sépultures non identifiées (`non_identifiee`) et les propositions de modification en attente (`cibleTombeId`) sont strictement exclues de la recherche publique.
- **REQ-04** : **Nom du conjoint / Nom d'épouse (`nomConjoint`)** : champ facultatif facilitant la recherche des femmes mariées connues sous le nom marital (ex. défunte `BENCHERIF`, nom du conjoint `DAHMANE`). Ce champ est recherché phonétiquement (en ligne comme en mode hors-ligne) et affiché dans les résultats de recherche, la fiche détaillée, les favoris, les infobulles de la carte et les exports.
- **REQ-05** : Les homonymes (personnes ayant les mêmes noms et prénoms) sont conservés distinctement et identifiables grâce à leurs dates de naissance, dates de décès et nom du conjoint.
- **REQ-06** : La recherche publique est plafonnée à **1000 résultats maximum** (`MAX_PUBLIC_SEARCH_RESULTS = 1000`) avec regroupement par carrés correspondants.
- **REQ-07** : La section « Mes proches sauvegardés » permet de stocker jusqu'à 10 fiches dans le navigateur (`localStorage`) consultables à 100 % hors-ligne.
- **REQ-08** : Génération instantanée d'exports hors-ligne autonomes : affiche HD (PNG) avec QR code intégré, carte interactive autonome (`.html`), résumé texte QR `geo:lat,lng` et lien de partage autonome (`#carte=...`).

### Module 2 : Carte Interactive, Repères et Guidage (REQ-09 à REQ-13)
- **REQ-09** : La carte interactive Leaflet modélise le périmètre réel du cimetière d'Aïn El Beïda (Oran) et ses 103 carrés numérotés, avec sécurisation des opérations de centrage sur conteneurs masqués (`leafletSafe.ts` + `ResizeObserver`).
- **REQ-10** : Les repères clés (Entrées, Mosquée, Parkings, Points d'eau, Allées principales) sont administrables sur la carte et intégrés aux instructions d'orientation textuelles.
- **REQ-11** : Le guidage piéton GPS en temps réel calcule la distance, l'orientation et le temps de marche estimé vers la sépulture, avec lien de secours Google Maps.
- **REQ-12** : Les tuiles locales SVG auto-hébergées (`/api/tiles/:z/:x/:y.svg`) assurent la cartographie sans dépendance critique, complétées par une vue satellite optionnelle pour le calage terrain et un préchargement hors-ligne.
- **REQ-13** : En mode hors-ligne, un indicateur dédié informe l'utilisateur et les contributions saisies sont mises en file d'attente locale puis synchronisées automatiquement dès le retour de la connexion.

### Module 3 : Contributions Publiques et Modération (REQ-14 à REQ-18)
- **REQ-14** : Tout visiteur peut pointer une tombe dans les limites du cimetière, identifier une tombe « sans nom » (visible au zoom $\ge 18$ dans un carré ciblé) ou proposer une modification sur une fiche existante (y compris ajout/correction du nom du conjoint).
- **REQ-15** : Les propositions de modification et nouvelles fiches sont modérées par un administrateur ; les actualisations temps réel sont diffusées via Server-Sent Events (`/api/tombes/stream`).
- **REQ-16** : L'analyse des doublons croise noms normalisés, dates de naissance/décès (préservant les homonymes aux dates distinctes) et proximité GPS (`< 3,5 m` ou `< 8 m` à nom identique), avec alerte en amont lors des ajouts publics.
- **REQ-17** : L'espace administrateur offre la validation/modification en un clic, la comparaison côte à côte des propositions, la fusion individuelle et la **fusion en masse atomique** (`/api/admin/tombes/bulk-merge`) avec résolution des chaînes de doublons.
- **REQ-18** : Toute suppression ou fusion archive la fiche d'origine (et l'instantané pré-fusion) dans la Corbeille pendant 30 jours (ou 7 jours avec anonymisation pour motif Loi 18-07), avec restauration en un clic.

### Module 4 : Sécurité, Vie Privée, Synchronisation et Anti-Abus (REQ-19 à REQ-26)
- **REQ-19** : **Conformité Loi n° 18-07** : aucune photo n'est collectée ni stockée (`photo_url` désactivé). Seules les coordonnées strictement nécessaires aux signalements (purgés après traitement) et aux comptes administrateurs sont conservées.
- **REQ-20** : Les adresses IP sont hachées cryptographiquement côté serveur (HMAC-SHA256 avec sel éphémère en mémoire) uniquement pour la limitation de débit en fenêtre glissante.
- **REQ-21** : Limitation de débit stricte par route (`searchRateLimit` : 25/min, `contributionRateLimit` : 30/15 min, `messageRateLimit` : 10/15 min, `adminRateLimit` : 120/5 min) et validation stricte des champs côté serveur.
- **REQ-22** : Authentification administrateur exclusive via Firebase Auth (vérification JWT côté serveur) couplée à une liste blanche d'administrateurs gérée par le propriétaire.
- **REQ-23** : **Source de vérité Supabase** : les sauvegardes locales (`data/tombes.json`) servent uniquement de miroir de secours ; seules les modifications explicitement effectuées hors-ligne (`pendingUpsertIds` / `pendingDeleteIds`) sont poussées lors de la reconnexion, empêchant toute réapparition de fiches supprimées ou fusionnées.
- **REQ-24** : Export complet JSON avec contrôle d'intégrité SHA-256, test de restauration vérifié, export CSV (incluant `nomConjoint`) et téléchargement direct du Cahier des Charges (`/api/cahier-des-charges`).
- **REQ-25** : Bot anti-pause Supabase automatique toutes les 24h (plus déclencheur webhook sécurisé `POST /api/cron/keepalive` protégé par `KEEPALIVE_CRON_SECRET`) afin de maintenir le projet Free Tier actif.
- **REQ-26** : Journal d'audit administrateur traçant chaque action de modération, fusion, restauration, gestion de repères, synchronisation et demande Loi n° 18-07.

---

## 2. Critères d'Acceptation (Acceptance Criteria)

| Exigence | Critère de Validation | Statut |
| :--- | :--- | :--- |
| **AC-01** | La recherche publique retourne au maximum 1000 fiches, exige au moins 2 caractères sur le nom, et exclut les fiches sans nom ou propositions ciblées. | Validé |
| **AC-02** | La recherche phonétique associe le nom du défunt et le nom du conjoint (`nom_conjoint`) et affiche ce dernier clairement dans les résultats et fiches détaillées. | Validé |
| **AC-03** | La fusion en masse des doublons s'exécute atomiquement via `/api/admin/tombes/bulk-merge` et reste définitivement persistée après redémarrage ou reconnexion. | Validé |
| **AC-04** | La carte Leaflet gère sans erreur `Invalid LatLng (NaN, NaN)` les changements d'onglet mobile, le zoom et les coordonnées invalides. | Validé |
| **AC-05** | Le déclencheur `/api/cron/keepalive` répond `200 OK` uniquement avec un jeton `KEEPALIVE_CRON_SECRET` valide et la route `/api/cahier-des-charges` fournit la documentation à jour. | Validé |
| **AC-06** | L'interface s'affiche correctement en mode RTL (arabe) et LTR (français) sur mobile et bureau. | Validé |

---
*Fin du Cahier des Charges v3.2 — Mémoire d'Aïn El Beïda*

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type AppLanguage = 'fr' | 'ar';

const LANG_STORAGE_KEY = 'ain_el_beida_lang_v1';

const FR_TRANSLATIONS = {
  appName: 'Geo-Cimitier',
  cemeteryTitle: "Cimetière d'Aïn El Beïda",
  cemeterySubtitle: 'Oran, Algérie · 103 carrés délimités · Recherche privée & guidage GPS',
  navExplorer: 'Recherche & Carte',
  navContribute: 'Contribuer',
  navAbout: 'À propos & Contact',
  navAboutShort: 'À propos',
  navAdmin: 'Administration',
  navAdminShort: 'Modération',
  addTombCta: 'Ajouter une tombe',
  reportIssueBtn: 'Signaler une erreur / Supprimer',
  listTab: 'Recherche',
  mapTab: 'Carte',
  myGpsZone: 'Ma zone GPS',
  gpsLoadingShort: 'GPS…',
  addDirectlyOnMap: 'Ajouter une tombe sur la carte',
  addInCarre: 'Ajouter une tombe dans',

  // Privacy-first search
  searchHeading: 'Rechercher un proche défunt',
  searchPrivacyNote:
    'Par respect pour la vie privée des familles, la liste complète des défunts n’est pas affichée. Saisissez au minimum le nom de famille (en français ou en arabe) pour localiser les zones correspondantes.',
  surnameLabel: 'Nom de famille (obligatoire) *',
  surnamePlaceholder: 'Ex. BENALI ou بن علي',
  firstNameLabel: 'Prénom (facultatif)',
  firstNamePlaceholder: 'Ex. Mohamed ou محمد',
  launchSearch: 'Lancer la recherche',
  searching: 'Recherche en cours…',
  minSurnameError: 'Veuillez saisir au minimum 2 lettres du nom de famille pour lancer la recherche.',
  phoneticHint:
    'Recherche phonétique FR / عربي active : nom de famille ou nom du conjoint (ex. Ben Ali = BENALI = بن علي)',
  allCarres: 'Tous carrés',
  allSectors: 'Tous secteurs',
  allYears: 'Toutes années',
  reset: 'Effacer',
  matchingZonesTitle: 'Zones correspondantes trouvées',
  matchingZonesHint: 'Cliquez sur une zone pour zoomer directement sur le carré correspondant :',
  resultsFoundSingle: 'concordance trouvée',
  resultsFoundPlural: 'concordances trouvées',
  noMatchTitle: 'Aucune tombe trouvée pour ce nom',
  noMatchBody:
    'Vérifiez l’orthographe ou essayez une variante phonétique. Vous pouvez aussi ajouter cette tombe directement sur la carte.',
  searchIdleTitle: 'Saisissez un nom de famille pour commencer',
  searchIdleBody:
    'Les carrés correspondants s’illumineront automatiquement sur la carte pour vous aider à retrouver le lieu exact.',

  // Map controls & overlays
  plan: 'Plan local',
  satellite: 'Satellite',
  carres: 'Carrés',
  landmarksBtn: 'Repères',
  quitAdd: "Quitter l'ajout",
  addOnMapBtn: 'Ajouter sur la carte',
  recenterTitle: "Recentrer sur le cimetière d'Aïn El Beïda",
  locateMeTitle: 'Localiser ma position GPS',
  offlineMapBtn: 'Carte hors-ligne',
  offlineMapReady: 'Carte prête hors-ligne',
  offlineMapLoading: 'Préchargement',
  nightModeBtn: 'Mode nuit / Contraste',
  nightModeOn: 'Mode nuit actif',
  nightModeOff: 'Mode normal',
  legendIdentified: 'Tombe identifiée',
  legendUnnamed: 'Sans nom',
  legendSlot: 'Croissant à renseigner',
  legendMatchZone: 'Zone concordante',
  step1MapTitle: 'Étape 1 / 3 · Choisissez un carré',
  step1MapBody:
    'Cliquez directement sur l’un des 103 carrés de la carte pour zoomer dessus et voir les emplacements.',
  step2MapTitle: 'Étape 2 / 3 · Carré mis en avant',
  step2MapBody:
    'Cliquez sur un croissant, une tombe sans nom (gris) ou directement à l’emplacement de la tombe dans ce carré.',
  step3MapTitle: 'Étape 3 / 3 · Tombe placée',
  step3MapBody:
    'Faites glisser le croissant orange pour ajuster au mètre près, puis complétez les champs pour enregistrer.',
  otherCarre: 'Autre carré',
  placeAtMyGps: 'Placer à ma position GPS',
  openMobileForm: 'Remplir la fiche et enregistrer',
  carreCrescentHint:
    'Chaque croissant affiché dans ce carré correspond à une tombe : cliquez dessus pour la renseigner directement.',
  unnamedInCarreBanner:
    'Tombes sans nom déjà présentes dans ce carré : cliquez sur un marqueur gris pour l’identifier au lieu de créer un doublon.',
  guidanceActiveTitle: 'Guidage piéton en cours',
  landmarkGuidanceTitle: 'Repères & itinéraire conseillé',
  acquiringGps: 'Acquisition du signal GPS en cours…',
  openInGoogleMaps: 'Ouvrir dans Google Maps',
  insideCemeteryBanner: 'Vous êtes dans le Cimetière d’Aïn El Beïda',
  outsideCemeteryPrefix: 'Cimetière d’Aïn El Beïda à',
  closestCarre: 'Carré le plus proche :',
  seeCarre: 'Voir',
  addHere: '+ Ajouter ici',
  outsideCemeteryBlocked:
    'Emplacement hors du périmètre géographique du cimetière d’Aïn El Beïda. Cliquez à l’intérieur des limites du cimetière.',
  adjacentToCarreHint:
    'Tombe située dans le périmètre du cimetière, en dehors d’un carré — désignée automatiquement à côté du carré le plus proche.',

  // Favorites & Registry protection
  savedProchesTitle: 'Mes favoris (Hors ligne)',
  savedProchesHint: 'Privés sur ce téléphone · Consultables sans réseau (50 max)',
  saveProcheBtn: 'Ajouter aux favoris',
  savedProcheBtn: 'Dans vos favoris',
  savedProchesLimitMsg: 'Limite atteinte : 50 favoris maximum sur cet appareil.',
  syncFavoritesBtn: 'Synchroniser mes favoris',
  exportFavoritesBtn: 'Télécharger ma liste (Sauvegarde PC/Téléphone)',
  importFavoritesBtn: 'Restaurer une sauvegarde',
  allGroups: 'Tous les groupes',
  groupFamille: 'Famille',
  groupProches: 'Proches',
  groupFriday: 'Visite du vendredi',
  onlineStatusLive: 'En ligne',
  onlineStatusOffline: 'Mode Hors ligne actif',
  truncatedResultsNote:
    'Affichage limité aux 20 premiers résultats pour protéger le registre — précisez le prénom, le carré ou l’année.',
  realtimeSyncTitle: 'Synchronisation temps réel effectuée',
  realtimeSyncMsg: 'Les données du cimetière ont été actualisées automatiquement.',
  videoGuidesTitle: 'Guides vidéo & Tutoriels',
  videoGuideContributeTitle: 'Comment contribuer sur la carte',
  videoGuideSearchFavoritesTitle: 'Rechercher et sauvegarder ses favoris',
  playVideo: 'Lire la séquence',
  pauseVideo: 'Pause',
  nextStep: 'Étape suivante',
  prevStep: 'Étape précédente',
  closeGuide: 'Fermer le guide',

  // Detail card
  statusIdentified: 'Tombe identifiée',
  statusUnnamed: 'Sans nom · À identifier',
  statusPending: 'En attente de validation',
  unnamedTombTitle: 'Tombe non identifiée',
  unnamedHint: 'Aucune identité renseignée — publication immédiate dès validation administrateur',
  locationLabel: 'Emplacement',
  spouseSurnameLabel: "Nom du conjoint / épouse",
  spouseBadgePrefix: "Ép. / conjoint : ",
  spouseShortPrefix: "ép. ",
  spouseInlineWord: "épouse",
  matchedViaSpouseBadge: "Correspondance via nom d'époux",
  birthDateLabel: 'Date de naissance',
  deathDateLabel: 'Date de décès',
  gpsCoordsLabel: 'Coordonnées GPS',
  visualLandmarkLabel: 'Repère visuel',
  identifyNowBtn: 'Identifier cette tombe',
  guideMeBtn: 'M’y conduire',
  stopGuidanceBtn: 'Arrêter le guidage',
  googleMapsBtn: 'Google Maps',
  shareLocationBtn: 'Partager la localisation',
  linkCopied: 'Lien copié',
  proposeEditBtn: 'Proposer une modification',
  cancel: 'Annuler',
  saveTombBtn: 'Enregistrer (publication dès validation)',
  savingDb: 'Enregistrement…',
  unnamedCheckbox: 'Tombe sans nom / non encore identifiée',

  // PWA & Offline
  installApp: 'Installer l’app',
  installIos: 'Installer (iOS)',
  iosGuideTitle: 'Installer sur iPhone / iPad',
  iosGuideStep1: '1. Appuyez sur le bouton Partager dans la barre Safari.',
  iosGuideStep2: '2. Faites défiler et appuyez sur « Sur l’écran d’accueil ».',
  close: 'Fermer',
  offlineBanner: 'Mode hors-ligne actif — Carte et données en cache utilisées.',
  offlineSavedQueued:
    'Enregistré hors-ligne : la tombe sera synchronisée automatiquement avec la base SQL dès le retour d’Internet.',
  syncedOfflineQueue: 'contributions hors-ligne synchronisées avec la base SQL.',

  // Offline Map Export & QR Code
  downloadMapQrBtn: 'Carte & QR hors-ligne',
  exportModalTitle: 'Télécharger la carte & QR Code',
  exportModalSubtitle:
    'Partageable et lisible 100 % hors-ligne, sans lancer l’application ni connexion Internet.',
  downloadMapPngBtn: 'Télécharger l’image HD (PNG)',
  downloadMapPngHint: 'Plan des 103 carrés + résultats numérotés + QR intégré (idéal WhatsApp / impression)',
  downloadOfflineHtmlBtn: 'Télécharger la carte interactive (.html)',
  downloadOfflineHtmlHint: 'Fichier autonome ouvrable hors-ligne dans n’importe quel navigateur',
  downloadQrOnlyBtn: 'Télécharger le QR Code (PNG)',
  sharePosterBtn: 'Partager l’image',
  copyOfflineTextBtn: 'Copier le résumé GPS',
  copiedLabel: 'Copié',
  qrModeOfflineText: 'QR 100 % hors-ligne (sans app)',
  qrModeShareLink: 'QR Lien carte autonome',
  qrOfflineExplanation:
    'Scannez avec la caméra de n’importe quel téléphone : les noms, carrés et coordonnées GPS s’affichent immédiatement sans Internet ni application.',
  qrShareLinkExplanation:
    'Ouvre directement cette carte et ses résultats sans interroger la base de données (fonctionne aussi hors-ligne si l’app est en cache).',
  sharedOfflineBanner: 'Fiche carte partagée hors-ligne affichée',

  // Virtual Arabic Keyboard & Phonetic Transliteration
  toggleArabicKeyboardTitle: 'Afficher / masquer le clavier virtuel arabe',
  arabicSuggestionsPrefix: 'Équivalent arabe :',
  arabicSpaceBtn: 'Espace',
  arabicBackspaceBtn: 'Effacer',

  // Obstacles, Closed Alleys & Pedestrian Access
  pedestrianAccessLabel: 'Accès piéton carré',
  alleyPracticableLabel: 'Praticable',
  alleyClosedLabel: 'Fermée / Obstacle',
  closedAlleyWarning: 'Allée fermée / Obstacle signalé',
  guidancePriorityAccess: 'Accès piéton prioritaire :',

  // Field Assisted GPS Calibration
  gpsCalibrateBtn: 'Calibrer ma position GPS (haute précision)',
  gpsCalibratingStopBtn: 'Arrêter la calibration GPS',
  gpsWeakSignal: 'Signal GPS faible — Patienter ou se déplacer à découvert',
  gpsStabilizing: 'Stabilisation en cours — Maintenir le téléphone immobile',
  gpsOptimalReached: 'Précision optimale atteinte',
  gpsWaitingFix: 'Recherche des satellites haute précision…',
  gpsValidatePosBtn: 'Valider la position de la tombe',
  gpsBlockedHint: 'Bouton bloqué tant que la précision GPS dépasse 5 m.',
  gpsForceOverrideLabel:
    'Forcer l’enregistrement malgré une précision > 5 m (signalé pour vérification admin)',
  gpsAccuracyWarningAdmin: 'Précision GPS > 5 m — À vérifier',
  gpsManualPinFallback: 'Ou pointer manuellement sur la carte satellite',
  closeLabel: 'Fermer',
  gpsUnavailable: 'Géolocalisation GPS non prise en charge sur cet appareil.',
  gpsPermissionDenied: 'Autorisation GPS refusée. Activez la localisation puis réessayez.',
  gpsErrorRetry: 'Signal GPS indisponible pour le moment. Réessayez à découvert.',
  bilingualRefLangLabel: 'Langue de saisie originale (prioritaire à l’affichage) :',
  bilingualRefFr: 'Français (FR)',
  bilingualRefAr: 'العربية (AR)',
  fieldFrenchLabel: 'Français / فرنسية',
  fieldArabicLabel: 'Arabe / عربية',
  suggestedTranslitHint: 'Traduction suggérée — modifiable',
  bilingualNotesFrLabel: 'Repère visuel — Français (facultatif)',
  bilingualNotesArLabel: 'معلم بصري — العربية (اختياري)',
  familyNameLabel: 'Nom de famille',
  firstNameFieldLabel: 'Prénom',
  spouseNameFieldLabel: 'Nom de famille du conjoint / épouse (facultatif)',
  refineFiltersBtn: 'Affiner',
  approxDeathYearPlaceholder: 'Année ±2 ans (ex. 1998)',
  approxDeathYearLabel: 'Année de décès (±2 ans)',
  carreNumberLabel: 'Carré (1 à 103)',
  enableCompassBtn: 'Activer la boussole',
  compassSourceMagnetic: 'Boussole magnétique',
  compassSourceGps: 'Cap GPS',
  compassSourceBearing: 'Relèvement carte',
  compassTargetAccess: 'Vers accès piéton :',
  compassTargetGrave: 'Vers la sépulture',

  // Landing Page
  landingTitleFr: 'Geo-Cimetière',
  landingSubtitleFr: 'Géolocalisation & Mémoire Funéraire en Algérie',
  landingBadge: 'Initiative Citoyenne • 100% Gratuit & Non Lucratif',
  landingSadaqaTitle: 'Sadaqa Jariya (صدقة جارية)',
  landingSadaqaBody: 'Dédiée à la mémoire des défunts et au soulagement des familles. 100 % gratuit, sans publicité ni revente de données.',
  landingOriginTitle: 'Origine & Vocation du Projet',
  landingOriginBody: 'Née du constat de la difficulté pour les familles de retrouver l’emplacement exact d’une tombe dans de vastes nécropoles (à l’image des 130 hectares du cimetière d’Aïn El Beïda à Oran), Geo-Cimetière facilite le recueillement partout en Algérie.',
  landingInvocation: 'اللهم ارحم موتانا وموتى المسلمين واجعل هذا العمل صدقة جارية',
  landingInvocationTranslation: 'Que Dieu accorde Sa miséricorde à nos défunts et fasse de cette œuvre une aumône continue.',
  optionACemeteryAccess: 'Option A : Accès direct par Cimetière',
  exploreCemeteryCta: 'Explorer la carte du cimetière',
  optionBWilayaSearch: 'Option B : Recherche directe d’un défunt par Wilaya',
  searchByWilayaCta: 'Rechercher le défunt',
  statGeolocatedTombes: 'Tombes géolocalisées',
  statReferencedCemeteries: 'Cimetières référencés',
  statCoveredWilayas: 'Wilayas couvertes',
  navLanding: 'Accueil',
  navLandingShort: 'Accueil',
  termsFooterLink: 'Mentions & Règles d’utilisation',
  termsModalTitle: 'Conditions d’utilisation & Confidentialité',
  termsModalIntro: 'Geo-Cimetière est une initiative citoyenne bénévole, 100% gratuite et à but non lucratif (Sadaqa Jariya / صدقة جارية).',
  termsPrivacy: 'Confidentialité & Données : Aucune photo ni donnée personnelle concernant des personnes vivantes ou les visiteurs n’est collectée ou enregistrée.',
  termsGps: 'Précision GPS : Les emplacements sont fournis à titre purement indicatif par contribution citoyenne et ne remplacent pas les registres officiels des cimetières.',
  termsRules: 'Règlement intérieur : Les visiteurs sont tenus de respecter les horaires, la dignité des lieux et le règlement intérieur des cimetières.',
  termsContact: 'Contact dédié : geocimetiere@gmail.com pour toute demande ou réclamation.',
  reportIssueCardBtn: 'Signaler une erreur ou demander le retrait',
  reportModalTitle: 'Signaler une erreur ou demander le retrait',
  reportMotifLabel: 'Motif du signalement *',
  motifNameError: 'Erreur de nom ou d’identité',
  motifGpsError: 'Mauvaise position GPS',
  motifRemovalRequest: 'Demande de retrait par la famille',
  reportCommentLabel: 'Commentaire facultatif',
  reportSubmitBtn: 'Envoyer le signalement',
  reportSuccessMsg: 'Votre signalement a bien été transmis. Merci pour votre contribution.',
} as const;

type TranslationKeys = keyof typeof FR_TRANSLATIONS;

const AR_TRANSLATIONS: Record<TranslationKeys, string> = {
  appName: 'ذاكرة عين البيضاء',
  cemeteryTitle: 'مقبرة عين البيضاء',
  cemeterySubtitle: 'وهران، الجزائر · 103 مربعات محددة · بحث خاص وتوجيه GPS',
  navExplorer: 'البحث والخريطة',
  navContribute: 'المساهمة',
  navAbout: 'حول التطبيق والتواصل',
  navAboutShort: 'حول',
  navAdmin: 'الإدارة',
  navAdminShort: 'الإدارة',
  addTombCta: 'إضافة قبر',
  reportIssueBtn: 'التبليغ عن خطأ / طلب حذف',
  listTab: 'البحث',
  mapTab: 'الخريطة',
  myGpsZone: 'موقعي GPS',
  gpsLoadingShort: 'GPS…',
  addDirectlyOnMap: 'إضافة قبر مباشرة على الخريطة',
  addInCarre: 'إضافة قبر في',

  // Privacy-first search
  searchHeading: 'البحث عن قريب متوفى',
  searchPrivacyNote:
    'احترامًا لخصوصية العائلات، لا يتم عرض القائمة الكاملة للقبور. يرجى إدخال اللقب العائلي على الأقل (بالعربية أو الفرنسية) لعرض المناطق المطابقة والمساعدة في تحديد المكان.',
  surnameLabel: 'اللقب العائلي (إجباري) *',
  surnamePlaceholder: 'مثال: بن علي أو BENALI',
  firstNameLabel: 'الاسم الأول (اختياري)',
  firstNamePlaceholder: 'مثال: محمد أو Mohamed',
  launchSearch: 'بدء البحث',
  searching: 'جارٍ البحث…',
  minSurnameError: 'يرجى إدخال حرفين على الأقل من اللقب العائلي لبدء البحث.',
  phoneticHint:
    'البحث الصوتي بالعربية والفرنسية مفعّل: اللقب العائلي أو لقب الزوج/الزوجة (مثال: بن علي = BENALI)',
  allCarres: 'كل المربعات',
  allSectors: 'كل القطاعات',
  allYears: 'كل السنوات',
  reset: 'مسح',
  matchingZonesTitle: 'المناطق المطابقة للبحث',
  matchingZonesHint: 'اضغط على إحدى المناطق للتقريب مباشرة إلى المربع المناسب:',
  resultsFoundSingle: 'نتيجة مطابقة',
  resultsFoundPlural: 'نتائج مطابقة',
  noMatchTitle: 'لم يتم العثور على قبر بهذا اللقب',
  noMatchBody:
    'تأكد من كتابة اللقب أو جرّب تهجئة أخرى. يمكنك أيضًا إضافة القبر مباشرة على الخريطة.',
  searchIdleTitle: 'أدخل اللقب العائلي لبدء البحث',
  searchIdleBody:
    'ستظهر المربعات المطابقة تلقائيًا على الخريطة لمساعدتك في الوصول إلى المكان بدقة.',

  // Map controls & overlays
  plan: 'مخطط محلي',
  satellite: 'قمر صناعي',
  carres: 'المربعات',
  landmarksBtn: 'المعالم',
  quitAdd: 'إنهاء الإضافة',
  addOnMapBtn: 'إضافة على الخريطة',
  recenterTitle: 'إعادة التوسيط على مقبرة عين البيضاء',
  locateMeTitle: 'تحديد موقعي عبر GPS',
  offlineMapBtn: 'حفظ الخريطة',
  offlineMapReady: 'الخريطة محفوظة بدون نت',
  offlineMapLoading: 'جارٍ التحميل',
  nightModeBtn: 'الوضع الليلي والتباين',
  nightModeOn: 'الوضع الليلي مفعل',
  nightModeOff: 'الوضع العادي',
  legendIdentified: 'قبر معرّف',
  legendUnnamed: 'بدون اسم',
  legendSlot: 'هلال للتعبئة',
  legendMatchZone: 'منطقة مطابقة',
  step1MapTitle: 'الخطوة 1 / 3 · اختر مربعًا',
  step1MapBody:
    'اضغط مباشرة على أحد المربعات الـ 103 على الخريطة للتقريب وعرض القبور.',
  step2MapTitle: 'الخطوة 2 / 3 · تم إبراز المربع',
  step2MapBody: 'اضغط على هلال أو قبر بدون اسم (رمادي) أو مباشرة على موقع القبر داخل هذا المربع.',
  step3MapTitle: 'الخطوة 3 / 3 · تم تحديد موقع القبر',
  step3MapBody: 'اسحب الهلال البرتقالي لضبط الموقع بدقة ثم املأ المعلومات للحفظ.',
  otherCarre: 'مربع آخر',
  placeAtMyGps: 'تحديد في موقعي GPS',
  openMobileForm: 'ملء البطاقة والحفظ',
  carreCrescentHint:
    'كل هلال داخل هذا المربع يمثل قبرًا: اضغط عليه مباشرة لتسجيل بياناته.',
  unnamedInCarreBanner:
    'توجد قبور بدون اسم في هذا المربع: اضغط على الرمز الرمادي لتعريفه بدلًا من إنشاء تكرار.',
  guidanceActiveTitle: 'التوجيه للمشاة قيد التشغيل',
  landmarkGuidanceTitle: 'التوجيه عبر المعالم الرئيسية',
  acquiringGps: 'جارٍ التقاط إشارة GPS…',
  openInGoogleMaps: 'فتح في خرائط Google',
  insideCemeteryBanner: 'أنت داخل مقبرة عين البيضاء',
  outsideCemeteryPrefix: 'مقبرة عين البيضاء على بُعد',
  closestCarre: 'أقرب مربع:',
  seeCarre: 'عرض',
  addHere: '+ إضافة هنا',
  outsideCemeteryBlocked:
    'هذا الموقع خارج الحدود الجغرافية لمقبرة عين البيضاء. يرجى الضغط داخل حدود المقبرة.',
  adjacentToCarreHint:
    'قبر يقع داخل حدود المقبرة وخارج المربعات — يُنسب تلقائيًا إلى جوار أقرب مربع.',

  // Favorites & Registry protection
  savedProchesTitle: 'المفضلة (بدون نت)',
  savedProchesHint: 'خاصة على هذا الهاتف · متاحة بدون إنترنت (حتى 50 مفضلة)',
  saveProcheBtn: 'إضافة إلى المفضلة',
  savedProcheBtn: 'في المفضلة',
  savedProchesLimitMsg: 'تم بلوغ الحد الأقصى: يمكن حفظ 50 مفضلة كحد أقصى على هذا الهاتف.',
  syncFavoritesBtn: 'مزامنة المفضلة',
  exportFavoritesBtn: 'تحميل القائمة (نسخة احتياطية)',
  importFavoritesBtn: 'استعادة نسخة احتياطية',
  allGroups: 'جميع المجموعات',
  groupFamille: 'العائلة',
  groupProches: 'أقارب',
  groupFriday: 'زيارة الجمعة',
  onlineStatusLive: 'متصل',
  onlineStatusOffline: 'وضع بدون إنترنت',
  truncatedResultsNote:
    'يتم عرض أول 20 نتيجة فقط لحماية السجل — يرجى تحديد الاسم الأول أو المربع أو السنة.',
  realtimeSyncTitle: 'تمت المزامنة الفورية',
  realtimeSyncMsg: 'تم تحديث بيانات المقبرة تلقائيًا.',
  videoGuidesTitle: 'فيديوهات إرشادية',
  videoGuideContributeTitle: 'كيفية الإضافة والمساهمة على الخريطة',
  videoGuideSearchFavoritesTitle: 'البحث وحفظ القبور المفضلة',
  playVideo: 'تشغيل العرض',
  pauseVideo: 'إيقاف مؤقت',
  nextStep: 'الخطوة التالية',
  prevStep: 'الخطوة السابقة',
  closeGuide: 'إغلاق الدليل',

  // Detail card
  statusIdentified: 'قبر معرّف',
  statusUnnamed: 'بدون اسم · للتعريف',
  statusPending: 'بانتظار موافقة المشرف',
  unnamedTombTitle: 'قبر غير معرّف',
  unnamedHint: 'لا يوجد اسم مسجل — يُنشر فورًا بعد موافقة المشرف',
  locationLabel: 'الموقع',
  spouseSurnameLabel: 'لقب الزوج / الزوجة',
  spouseBadgePrefix: 'لقب الزوج(ة): ',
  spouseShortPrefix: 'قرين(ة) ',
  spouseInlineWord: 'زوجة',
  matchedViaSpouseBadge: 'مطابقة عبر لقب الزوج',
  birthDateLabel: 'تاريخ الميلاد',
  deathDateLabel: 'تاريخ الوفاة',
  gpsCoordsLabel: 'إحداثيات GPS',
  visualLandmarkLabel: 'معلم بصري',
  identifyNowBtn: 'تعريف هذا القبر',
  guideMeBtn: 'وجّهني إليه',
  stopGuidanceBtn: 'إيقاف التوجيه',
  googleMapsBtn: 'خرائط Google',
  shareLocationBtn: 'مشاركة الموقع',
  linkCopied: 'تم نسخ الرابط',
  proposeEditBtn: 'اقتراح تعديل',
  cancel: 'إلغاء',
  saveTombBtn: 'حفظ (يُنشر فور موافقة المشرف)',
  savingDb: 'جارٍ الحفظ…',
  unnamedCheckbox: 'قبر بدون اسم / غير معرّف بعد',

  // PWA & Offline
  installApp: 'تثبيت التطبيق',
  installIos: 'تثبيت (iOS)',
  iosGuideTitle: 'التثبيت على iPhone / iPad',
  iosGuideStep1: '1. اضغط على زر المشاركة (Share) في شريط Safari.',
  iosGuideStep2: '2. مرّر للأسفل واضغط على «إضافة إلى الشاشة الرئيسية».',
  close: 'إغلاق',
  offlineBanner: 'وضع عدم الاتصال مفعّل — يتم استخدام الخريطة والبيانات المحفوظة.',
  offlineSavedQueued:
    'تم الحفظ بدون إنترنت: سيتم إرسال البيانات تلقائيًا إلى قاعدة SQL فور عودة الاتصال.',
  syncedOfflineQueue: 'مساهمات محفوظة تمت مزامنتها مع قاعدة البيانات.',

  // Offline Map Export & QR Code
  downloadMapQrBtn: 'تحميل الخريطة و QR',
  exportModalTitle: 'تحميل الخريطة ورمز QR بدون إنترنت',
  exportModalSubtitle:
    'قابل للمشاركة والقراءة 100٪ بدون إنترنت، ودون الحاجة لتشغيل التطبيق.',
  downloadMapPngBtn: 'تحميل صورة الخريطة HD (PNG)',
  downloadMapPngHint: 'خريطة الـ 103 مربعات + النتائج المرقمة + رمز QR مدمج (مثالي للواتساب والطباعة)',
  downloadOfflineHtmlBtn: 'تحميل الخريطة التفاعلية (.html)',
  downloadOfflineHtmlHint: 'ملف مستقل يفتح بدون إنترنت في أي متصفح دون تشغيل التطبيق',
  downloadQrOnlyBtn: 'تحميل رمز QR فقط (PNG)',
  sharePosterBtn: 'مشاركة الصورة',
  copyOfflineTextBtn: 'نسخ ملخص الإحداثيات',
  copiedLabel: 'تم النسخ',
  qrModeOfflineText: 'QR بدون إنترنت (بدون تطبيق)',
  qrModeShareLink: 'QR رابط خريطة مستقل',
  qrOfflineExplanation:
    'امسح الرمز بكاميرا أي هاتف: تظهر الأسماء والمربعات وإحداثيات GPS فورًا بدون إنترنت ودون تشغيل التطبيق.',
  qrShareLinkExplanation:
    'يفتح هذه الخريطة والنتائج مباشرة دون الاتصال بقاعدة البيانات.',
  sharedOfflineBanner: 'عرض بطاقة الخريطة المشاركة بدون إنترنت',

  // Virtual Arabic Keyboard & Phonetic Transliteration
  toggleArabicKeyboardTitle: 'إظهار / إخفاء لوحة المفاتيح العربية الافتراضية',
  arabicSuggestionsPrefix: 'المقابل بالعربية:',
  arabicSpaceBtn: 'مسافة',
  arabicBackspaceBtn: 'حذف',

  // Obstacles, Closed Alleys & Pedestrian Access
  pedestrianAccessLabel: 'وصول مشاة للمربع',
  alleyPracticableLabel: 'ممر سالك',
  alleyClosedLabel: 'ممر مغلق / عائق',
  closedAlleyWarning: 'ممر مغلق أو عائق مبلّغ عنه',
  guidancePriorityAccess: 'نقطة الوصول المفضلة للمشاة:',

  // Field Assisted GPS Calibration
  gpsCalibrateBtn: 'معايرة موقعي GPS (دقة عالية)',
  gpsCalibratingStopBtn: 'إيقاف معايرة GPS',
  gpsWeakSignal: 'إشارة GPS ضعيفة — انتظر أو انتقل إلى مكان مكشوف',
  gpsStabilizing: 'جارٍ تثبيت الإشارة — أبقِ الهاتف ثابتًا',
  gpsOptimalReached: 'تم بلوغ الدقة المثلى',
  gpsWaitingFix: 'جارٍ البحث عن الأقمار الصناعية بدقة عالية…',
  gpsValidatePosBtn: 'تأكيد موقع القبر (Valider)',
  gpsBlockedHint: 'الزر مقفل ما دامت دقة GPS أكبر من 5 أمتار.',
  gpsForceOverrideLabel:
    'فرض التسجيل رغم أن الدقة > 5 م (يُشار إليه لمراجعة المشرف)',
  gpsAccuracyWarningAdmin: 'دقة GPS > 5 م — للمراجعة',
  gpsManualPinFallback: 'أو حدد الموقع يدويًا على خريطة القمر الصناعي',
  closeLabel: 'إغلاق',
  gpsUnavailable: 'تحديد الموقع عبر GPS غير مدعوم على هذا الجهاز.',
  gpsPermissionDenied: 'تم رفض إذن الموقع GPS. يرجى تفعيله ثم المحاولة مجددًا.',
  gpsErrorRetry: 'إشارة GPS غير متوفرة حاليًا. حاول في مكان مكشوف.',
  bilingualRefLangLabel: 'لغة الإدخال الأصلية (تُعرض أولًا):',
  bilingualRefFr: 'الفرنسية (FR)',
  bilingualRefAr: 'العربية (AR)',
  fieldFrenchLabel: 'الفرنسية / Français',
  fieldArabicLabel: 'العربية / Arabe',
  suggestedTranslitHint: 'ترجمة مقترحة — قابلة للتعديل',
  bilingualNotesFrLabel: 'معلم بصري — بالفرنسية (اختياري)',
  bilingualNotesArLabel: 'معلم بصري — بالعربية (اختياري)',
  familyNameLabel: 'اللقب العائلي',
  firstNameFieldLabel: 'الاسم الأول',
  spouseNameFieldLabel: 'لقب الزوج / الزوجة (اختياري)',
  refineFiltersBtn: 'تصفية',
  approxDeathYearPlaceholder: 'سنة الوفاة (±2، مثال: 1998)',
  approxDeathYearLabel: 'سنة الوفاة التقريبية (±2 سنة)',
  carreNumberLabel: 'رقم المربع (1 إلى 103)',
  enableCompassBtn: 'تفعيل البوصلة',
  compassSourceMagnetic: 'البوصلة المغناطيسية',
  compassSourceGps: 'اتجاه GPS',
  compassSourceBearing: 'الاتجاه على الخريطة',
  compassTargetAccess: 'نحو نقطة الوصول:',
  compassTargetGrave: 'نحو القبر',

  // Landing Page
  landingTitleFr: 'جيو مقبرة',
  landingSubtitleFr: 'تحديد مواقع القبور والذاكرة الجنائزية في الجزائر',
  landingBadge: 'مبادرة تطوعية • مجانية 100% وغير ربحية',
  landingSadaqaTitle: 'صدقة جارية',
  landingSadaqaBody: 'مخصصة لذكرى الأموات وتخفيف المعاناة عن العائلات. مجانية 100%، بدون إعلانات أو بيع للبيانات.',
  landingOriginTitle: 'أصل المشروع وأهدافه',
  landingOriginBody: 'جاءت التطبيقة لمعالجة صعوبة إيجاد مواقع القبور في المقابر الواسعة (مثل 130 هكتارًا لمقبرة عين البيضاء بوهران)، لتسهيل زيارة القبور في كل الجزائر وتوجيه الزوار بدقة.',
  landingInvocation: 'اللهم ارحم موتانا وموتى المسلمين واجعل هذا العمل صدقة جارية',
  landingInvocationTranslation: 'اللهم ارحم موتانا وموتى المسلمين واجعل هذا العمل صدقة جارية',
  optionACemeteryAccess: 'الخيار أ: الوصول المباشر حسب المقبرة',
  exploreCemeteryCta: 'استكشاف خريطة المقبرة',
  optionBWilayaSearch: 'الخيار ب: البحث المباشر عن متوفى حسب الولاية',
  searchByWilayaCta: 'البحث عن المتوفى',
  statGeolocatedTombes: 'قبور محدودة الموقع',
  statReferencedCemeteries: 'مقابر مرجعية',
  statCoveredWilayas: 'الولايات المغطاة',
  navLanding: 'الرئيسية',
  navLandingShort: 'الرئيسية',
  termsFooterLink: 'شروط الاستخدام والخصوصية',
  termsModalTitle: 'شروط الاستخدام وسياسة الخصوصية',
  termsModalIntro: 'جيو مقبرة هي مبادرة تطوعية مجانية 100% وغير ربحية (صدقة جارية).',
  termsPrivacy: 'الخصوصية والبيانات: لا يتم جمع أو تخزين أي صور أو بيانات شخصية تخص الأشخاص الأحياء أو الزوار.',
  termsGps: 'دقة GPS: تُقدم المواقع على سبيل الاستشاد فقط بناءً على المساهمة الشعبية ولا تعوض السجلات الرسمية للمقابر.',
  termsRules: 'النظام الداخلي: يُلزَم الزوار احترام أوقات العمل، حرمة الأماكن، والقواعد الداخلية للمقابر.',
  termsContact: 'البريد الإلكتروني المخصص: geocimetiere@gmail.com لأي استفسار أو طلب.',
  reportIssueCardBtn: 'الإبلاغ عن خطأ أو طلب الحذف',
  reportModalTitle: 'الإبلاغ عن خطأ أو طلب سحب القبر',
  reportMotifLabel: 'سبب الإبلاغ *',
  motifNameError: 'خطأ في الاسم أو الهوية',
  motifGpsError: 'خطأ في موقع GPS',
  motifRemovalRequest: 'طلب سحب من طرف العائلة',
  reportCommentLabel: 'تعليق إضافي اختياري',
  reportSubmitBtn: 'إرسال البلاغ',
  reportSuccessMsg: 'تم إرسال بلاغك بنجاح. شكرًا لمساهمتك.',
};

export function translateLocationLabel(value: string, lang: AppLanguage): string {
  if (lang === 'fr') return value;
  return value
    .replace(/À côté du\s+/gi, 'بجوار ')
    .replace(/Carré\s+/g, 'المربع ')
    .replace(/Zone Ouest/g, 'المنطقة الغربية')
    .replace(/Zone Centre/g, 'المنطقة الوسطى')
    .replace(/Zone Est/g, 'المنطقة الشرقية')
    .replace(/Secteur Nord/g, 'القطاع الشمالي')
    .replace(/Secteur Sud/g, 'القطاع الجنوبي')
    .replace(/Secteur Est/g, 'القطاع الشرقي')
    .replace(/Secteur Ouest/g, 'القطاع الغربي')
    .replace(/Secteur Centre/g, 'القطاع الأوسط')
    .replace(/Allée\s+/g, 'الممر ');
}

interface I18nContextValue {
  lang: AppLanguage;
  dir: 'ltr' | 'rtl';
  setLang: (lang: AppLanguage) => void;
  toggleLang: () => void;
  t: (key: TranslationKeys) => string;
  formatZone: (value: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ar' || saved === 'fr') return saved;
  } catch {
    // ignore storage errors
  }
  return 'fr';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => readInitialLang());
  const dir: 'ltr' | 'rtl' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang, dir]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'fr' ? 'ar' : 'fr'));
  }, []);

  const t = useCallback(
    (key: TranslationKeys): string =>
      lang === 'ar' ? AR_TRANSLATIONS[key] : FR_TRANSLATIONS[key],
    [lang],
  );

  const formatZone = useCallback(
    (value: string) => translateLocationLabel(value, lang),
    [lang],
  );

  return (
    <I18nContext.Provider value={{ lang, dir, setLang, toggleLang, t, formatZone }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return ctx;
}

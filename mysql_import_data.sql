-- ============================================================================
-- Mémoire d'Aïn El Beïda — Import complémentaire des données MySQL (Plesk)
-- Base cible : geocimet_db (sélectionner la base dans phpMyAdmin avant import)
-- Script idempotent (INSERT IGNORE) : n'écrase aucune fiche déjà présente.
-- Contient : 8 cimetières d'Oran, 17 repères (landmarks) et 8 sépultures.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- 1. Les 8 cimetières musulmans de la wilaya d'Oran
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `cimetieres` (`id`, `wilaya_code`, `nom_fr`, `nom_ar`, `commune_fr`, `commune_ar`, `superficie_hectares`, `latitude`, `longitude`, `zoom_defaut`, `actif`) VALUES
  ('ain-el-beida', '31', 'Cimetière d''Aïn El Beïda', 'مقبرة عين البيضاء', 'Oran / Es Sénia', 'وهران / السانية', 130, 35.6612, -0.6592, 16, 1),
  ('sidi-el-houari', '31', 'Cimetière des Planteurs / Sidi El Houari', 'مقبرة سيدي الهواري / بلانتور', 'Oran', 'وهران', NULL, 35.7035, -0.6625, 17, 1),
  ('sidi-chami', '31', 'Cimetière de Sidi Chami', 'مقبرة سيدي الشحمي', 'Sidi Chami', 'سيدي الشحمي', NULL, 35.6725, -0.5895, 16, 1),
  ('bir-el-djir', '31', 'Cimetière de Bir El Djir', 'مقبرة بئر الجير', 'Bir El Djir', 'بئر الجير', NULL, 35.7255, -0.5485, 16, 1),
  ('el-kerma', '31', 'Cimetière d''El Kerma', 'مقبرة الكرمة', 'El Kerma', 'الكرمة', NULL, 35.6185, -0.5980, 16, 1),
  ('es-senia', '31', 'Cimetière d''Es Sénia', 'مقبرة السانية', 'Es Sénia', 'السانية', NULL, 35.6450, -0.6270, 16, 1),
  ('mers-el-kebir', '31', 'Cimetière de Mers El Kébir', 'مقبرة المرسى الكبير', 'Mers El Kébir', 'المرسى الكبير', NULL, 35.7310, -0.6970, 16, 1),
  ('sidi-el-bachir', '31', 'Cimetière de Sidi El Bachir', 'مقبرة سيدي البشير', 'Bir El Djir / Sidi El Bachir', 'بئر الجير / سيدي البشير', NULL, 35.6910, -0.5360, 16, 1);

-- ----------------------------------------------------------------------------
-- 2. Les 17 repères d'Aïn El Beïda (source : /data/landmarks.json)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `landmarks` (`id`, `kind`, `name_fr`, `name_ar`, `description_fr`, `description_ar`, `latitude`, `longitude`, `near_carre`, `est_praticable`, `coordinates_json`) VALUES
  ('gate-main', 'gate', 'Entrée principale (Nord-Ouest)', 'المدخل الرئيسي (الشمال الغربي)', 'Accès principal côté route d’Aïn El Beïda, devant la mosquée (Carré 01)', 'المدخل الرئيسي جهة طريق عين البيضاء أمام المسجد (المربع 01)', 35.6632, -0.66527, 'Carré 01', 1, NULL),
  ('gate-north', 'gate', 'Accès Nord (Centre)', 'المدخل الشمالي (الوسط)', 'Jonction de la route Nord avec la grande allée centrale Nord–Sud', 'تقاطع الطريق الشمالي مع الممر الرئيسي الأوسط (شمال–جنوب)', 35.663411, -0.661666, 'Carré 07', 1, NULL),
  ('gate-east', 'gate', 'Accès Est', 'المدخل الشرقي', 'Entrée côté Est vers les carrés orientaux (Carrés 90 à 103)', 'المدخل الشرقي نحو المربعات الشرقية (المربعات 90 إلى 103)', 35.66263, -0.64825, 'Carré 96', 1, NULL),
  ('gate-southwest', 'gate', 'Accès Sud-Ouest', 'المدخل الجنوبي الغربي', 'Extrémité Sud de l’allée Ouest, vers les carrés du secteur Sud', 'نهاية الممر الغربي جنوبًا نحو مربعات القطاع الجنوبي', 35.657141, -0.664221, 'Carré 19', 1, NULL),
  ('mosque-main', 'mosque', 'Mosquée / Salle de prière (Salat al-Janaza)', 'المسجد / قاعة صلاة الجنازة', 'Bâtiment de prière funéraire à l’entrée principale Nord-Ouest', 'مسجد صلاة الجنازة عند المدخل الرئيسي (الشمال الغربي)', 35.663085, -0.665304, 'Carré 01', 1, NULL),
  ('parking-main', 'parking', 'Parking principal (Nord-Ouest)', 'موقف السيارات الرئيسي (الشمال الغربي)', 'Stationnement visiteurs le long de l’accès principal Nord-Ouest', 'موقف سيارات الزوار بمحاذاة المدخل الرئيسي', 35.66346, -0.66562, 'Carré 01', 1, NULL),
  ('parking-north', 'parking', 'Parking Nord (Centre)', 'موقف السيارات الشمالي (الوسط)', 'Stationnement le long de la voie d’accès Nord (extérieur du mur)', 'موقف سيارات على طول الطريق الشمالي خارج السور', 35.66362, -0.66193, 'Carré 07', 1, NULL),
  ('parking-east', 'parking', 'Parking Est', 'موقف السيارات الشرقي', 'Stationnement en bout de voie de desserte devant l’accès Est', 'موقف سيارات أمام المدخل الشرقي', 35.66287, -0.64847, 'Carré 96', 1, NULL),
  ('water-west', 'water', 'Point d’eau — Croisement Nord-Ouest', 'نقطة ماء — تقاطع الشمال الغربي', 'Carrefour de l’allée Nord et de l’allée Nord–Sud Ouest', 'عند تقاطع الممر الشمالي والممر الغربي (شمال–جنوب)', 35.662791, -0.66347, 'Carré 03', 1, NULL),
  ('water-center', 'water', 'Point d’eau — Carrefour central', 'نقطة ماء — التقاطع المركزي', 'Intersection centrale des grandes allées (Nord–Sud et Est–Ouest)', 'عند التقاطع المركزي للممرات الرئيسية (شمال–جنوب وشرق–غرب)', 35.661763, -0.661923, 'Carré 34', 1, NULL),
  ('water-center-east', 'water', 'Point d’eau — Carrefour Centre-Est', 'نقطة ماء — تقاطع الوسط الشرقي', 'Carrefour en trois branches sur l’allée Nord (secteur Centre-Est)', 'تقاطع ثلاثي على الممر الشمالي (القطاع الأوسط الشرقي)', 35.662164, -0.657567, 'Carré 42', 1, NULL),
  ('water-southwest', 'water', 'Point d’eau — Carrefour Sud-Ouest', 'نقطة ماء — تقاطع الجنوب الغربي', 'Croisement de l’allée Sud et de l’allée Nord–Sud Ouest', 'تقاطع الممر الجنوبي والممر الغربي', 35.65804, -0.664127, 'Carré 19', 1, NULL),
  ('water-east', 'water', 'Point d’eau — Secteur Est', 'نقطة ماء — القطاع الشرقي', 'Carrefour de l’allée transversale dans le secteur Est', 'تقاطع الممر العرضي في القطاع الشرقي', 35.660905, -0.651882, 'Carré 93', 1, NULL),
  ('pa-carre-01', 'pedestrian_access', 'Accès piéton carré 01–05 (Nord-Ouest)', 'وصول مشاة للمربع 01–05 (الشمال الغربي)', 'Passage piéton dégagé entre l’allée Nord et les carrés 01 à 05', 'ممر مشاة مفتوح بين الممر الشمالي والمربعات 01 إلى 05', 35.662854, -0.664059, 'Carré 02', 1, NULL),
  ('pa-carre-34', 'pedestrian_access', 'Accès piéton carré 34–42 (Centre)', 'وصول مشاة للمربع 34–42 (الوسط)', 'Entrée piétonne centrale praticable depuis la grande allée transversale', 'مدخل مشاة مركزي سالك انطلاقًا من الممر العرضي الرئيسي', 35.661696, -0.66125, 'Carré 34', 1, NULL),
  ('pa-carre-19', 'pedestrian_access', 'Accès piéton carré 19–63 (Sud-Ouest)', 'وصول مشاة للمربع 19–63 (الجنوب الغربي)', 'Entrée piétonne au croisement de l’allée Sud et de l’allée Ouest', 'مدخل مشاة عند تقاطع الممر الجنوبي والممر الغربي', 35.658991, -0.663983, 'Carré 19', 1, NULL),
  ('pa-carre-93', 'pedestrian_access', 'Accès piéton carré 90–103 (Est)', 'وصول مشاة للمربع 90–103 (الشرق)', 'Entrée piétonne praticable vers les carrés orientaux (90 à 103)', 'مدخل مشاة سالك نحو المربعات الشرقية (90 إلى 103)', 35.661047, -0.654355, 'Carré 93', 1, NULL);

-- ----------------------------------------------------------------------------
-- 3. Les 8 sépultures sauvegardées (source : /data/tombes.json)
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO `tombes` (`id`, `nom`, `prenom`, `nom_conjoint`, `nom_fr`, `nom_ar`, `prenom_fr`, `prenom_ar`, `nom_conjoint_fr`, `nom_conjoint_ar`, `notes`, `notes_fr`, `notes_ar`, `langue_reference`, `date_naissance`, `date_deces`, `carre`, `region_carre`, `latitude`, `longitude`, `gps_accuracy`, `photo_url`, `statut`, `cible_tombe_id`, `cimetiere_id`, `wilaya_code`, `date_ajout`) VALUES
  ('9bcdc933-06d5-4f9a-8fd0-dc75fa32e52a', 'HAFSI', 'WAHCHIA', 'FELLA AHMED', 'HAFSI', NULL, 'WAHCHIA', NULL, 'FELLA AHMED', NULL, NULL, NULL, NULL, 'fr', NULL, NULL, 'Carré 68', 'Secteur Est - Allée 4', 35.6595, -0.65868, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 19:09:28'),
  ('b933cbbb-91d3-4bfc-8d38-4a8bd4736719', 'FELLA', 'MOHAND AREZKI', NULL, 'FELLA', NULL, 'MOHAND AREZKI', NULL, NULL, NULL, NULL, NULL, NULL, 'fr', NULL, NULL, 'Carré 15', 'Secteur Ouest - Allée 2', 35.660553, -0.662791, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 19:06:16'),
  ('ae7516d9-217f-4911-a035-a0e7fc6f2d2b', 'FELLA', 'AHMED', NULL, 'FELLA', NULL, 'AHMED', NULL, NULL, NULL, NULL, NULL, NULL, 'fr', NULL, NULL, 'Carré 57', 'Secteur Nord - Allée 1', 35.660736, -0.66201, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 19:05:44'),
  ('ffc217b0-545c-46e0-b8c0-c1d279b3031e', 'MANSOURI', 'Abdelkader', NULL, 'MANSOURI', NULL, 'Abdelkader', NULL, NULL, NULL, 'Pierre gravée, deuxième rangée à gauche.', 'Pierre gravée, deuxième rangée à gauche.', NULL, 'fr', '1932-01-05', '2015-07-28', 'Carré B', 'Secteur Centre - Allée 2', 35.64742, -0.61852, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 12:13:54'),
  ('1dfff8ce-2419-43fb-ab40-5b6b47eb596e', 'KADDOUR', 'Fatima', NULL, 'KADDOUR', NULL, 'Fatima', NULL, NULL, NULL, 'Rangée face à l''allée principale est.', 'Rangée face à l''allée principale est.', NULL, 'fr', '1945-09-21', '2022-02-17', 'Carré A', 'Secteur Est - Allée 3', 35.64758, -0.61818, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 12:13:54'),
  ('2467f5cb-9f9c-43e3-90a0-39c851dfaed5', 'HADJ-SAID', 'Djamel', NULL, 'HADJ-SAID', NULL, 'Djamel', NULL, NULL, NULL, NULL, NULL, NULL, 'fr', '1949-12-30', '2023-08-19', 'Carré B', 'Secteur Ouest - Allée 1', 35.64765, -0.61892, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 12:13:54'),
  ('981e0cb9-7316-44c5-ba94-5f88230b63b8', 'BELKACEM', 'Zineb', NULL, 'BELKACEM', NULL, 'Zineb', NULL, NULL, NULL, 'Proche du point d''eau du secteur sud.', 'Proche du point d''eau du secteur sud.', NULL, 'fr', '1951-06-14', '2024-01-09', 'Carré C', 'Secteur Sud - Allée 4', 35.64718, -0.61875, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 12:13:54'),
  ('44b00351-bd3e-4477-8542-de8e97ecbba3', 'BENALI', 'Mohamed', NULL, 'BENALI', NULL, 'Mohamed', NULL, NULL, NULL, 'Stèle en marbre blanc près du cyprès nord.', 'Stèle en marbre blanc près du cyprès nord.', NULL, 'fr', '1938-04-12', '2019-11-03', 'Carré A', 'Secteur Nord - Allée 1', 35.64772, -0.61862, NULL, NULL, 'valide', NULL, 'ain-el-beida', '31', '2026-12-11 12:13:54');

-- ----------------------------------------------------------------------------
-- 4. Optionnel : supprimer une éventuelle ligne corrompue dans trashed_tombes
--    (à décommenter si l'onglet Corbeille affichait : "tombe" is not valid JSON)
-- ----------------------------------------------------------------------------
-- DELETE FROM `trashed_tombes` WHERE TRIM(`tombe`) NOT LIKE '{%';

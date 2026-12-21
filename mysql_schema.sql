-- ============================================================================
-- Mémoire d'Aïn El Beïda — Schéma MySQL 8 / MariaDB (Plesk phpMyAdmin)
-- Base cible : geocimet_db (à sélectionner dans phpMyAdmin avant import)
-- Script idempotent : crée les 10 tables requises et les données de base Oran.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 1. Wilayas
CREATE TABLE IF NOT EXISTS `wilayas` (
  `code` VARCHAR(10) NOT NULL,
  `nom_fr` VARCHAR(120) NOT NULL,
  `nom_ar` VARCHAR(120) NOT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Cimetières (IDs en VARCHAR pour accepter les identifiants lisibles ex: 'ain-el-beida', 'sidi-el-houari')
CREATE TABLE IF NOT EXISTS `cimetieres` (
  `id` VARCHAR(64) NOT NULL,
  `wilaya_code` VARCHAR(10) NOT NULL DEFAULT '31',
  `nom_fr` VARCHAR(180) NOT NULL,
  `nom_ar` VARCHAR(180) NOT NULL,
  `commune_fr` VARCHAR(120) NOT NULL,
  `commune_ar` VARCHAR(120) NOT NULL,
  `superficie_hectares` INT DEFAULT NULL,
  `latitude` DOUBLE NOT NULL,
  `longitude` DOUBLE NOT NULL,
  `zoom_defaut` INT NOT NULL DEFAULT 17,
  `actif` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cimetieres_wilaya` (`wilaya_code`),
  KEY `idx_cimetieres_actif` (`actif`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tombes / Sépultures
CREATE TABLE IF NOT EXISTS `tombes` (
  `id` VARCHAR(64) NOT NULL,
  `nom` VARCHAR(160) NOT NULL,
  `prenom` VARCHAR(160) NOT NULL,
  `nom_conjoint` VARCHAR(160) DEFAULT NULL,
  `nom_fr` VARCHAR(160) DEFAULT NULL,
  `nom_ar` VARCHAR(160) DEFAULT NULL,
  `prenom_fr` VARCHAR(160) DEFAULT NULL,
  `prenom_ar` VARCHAR(160) DEFAULT NULL,
  `nom_conjoint_fr` VARCHAR(160) DEFAULT NULL,
  `nom_conjoint_ar` VARCHAR(160) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `notes_fr` TEXT DEFAULT NULL,
  `notes_ar` TEXT DEFAULT NULL,
  `langue_reference` VARCHAR(5) NOT NULL DEFAULT 'fr',
  `date_naissance` VARCHAR(40) DEFAULT NULL,
  `date_deces` VARCHAR(40) DEFAULT NULL,
  `carre` VARCHAR(120) NOT NULL,
  `region_carre` VARCHAR(120) NOT NULL,
  `latitude` DOUBLE NOT NULL,
  `longitude` DOUBLE NOT NULL,
  `gps_accuracy` DOUBLE DEFAULT NULL,
  `photo_url` TEXT DEFAULT NULL,
  `statut` VARCHAR(32) NOT NULL DEFAULT 'en_attente',
  `cible_tombe_id` VARCHAR(64) DEFAULT NULL,
  `cimetiere_id` VARCHAR(64) NOT NULL DEFAULT 'ain-el-beida',
  `wilaya_code` VARCHAR(10) NOT NULL DEFAULT '31',
  `date_ajout` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tombes_carre` (`carre`),
  KEY `idx_tombes_statut` (`statut`),
  KEY `idx_tombes_cimetiere` (`cimetiere_id`),
  KEY `idx_tombes_date_ajout` (`date_ajout`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Comptes administrateurs délégués
CREATE TABLE IF NOT EXISTS `admin_accounts` (
  `id` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `nom` VARCHAR(160) DEFAULT NULL,
  `added_by` VARCHAR(191) DEFAULT NULL,
  `date_ajout` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_admin_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Journal d'audit administrateur
CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `id` VARCHAR(64) NOT NULL,
  `action` VARCHAR(64) NOT NULL,
  `summary` TEXT NOT NULL,
  `admin_email` VARCHAR(191) NOT NULL,
  `target_id` VARCHAR(128) DEFAULT NULL,
  `target_label` VARCHAR(255) DEFAULT NULL,
  `is_loi_18_07` TINYINT(1) NOT NULL DEFAULT 0,
  `timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_timestamp` (`timestamp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Messages, réclamations & demandes Loi n° 18-07
CREATE TABLE IF NOT EXISTS `admin_messages` (
  `id` VARCHAR(64) NOT NULL,
  `motif` VARCHAR(64) NOT NULL,
  `nom_demandeur` VARCHAR(160) NOT NULL,
  `contact` VARCHAR(191) DEFAULT NULL,
  `tombe_id` VARCHAR(64) DEFAULT NULL,
  `tombe_label` VARCHAR(255) DEFAULT NULL,
  `message` TEXT NOT NULL,
  `statut` VARCHAR(32) NOT NULL DEFAULT 'nouveau',
  `date_creation` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_messages_date` (`date_creation`),
  KEY `idx_messages_statut` (`statut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Repères du cimetière (`cemetery_landmarks`)
CREATE TABLE IF NOT EXISTS `cemetery_landmarks` (
  `id` VARCHAR(100) NOT NULL,
  `kind` VARCHAR(40) NOT NULL,
  `name_fr` VARCHAR(200) NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `description_fr` TEXT DEFAULT NULL,
  `description_ar` TEXT DEFAULT NULL,
  `latitude` DOUBLE NOT NULL,
  `longitude` DOUBLE NOT NULL,
  `near_carre` VARCHAR(120) DEFAULT NULL,
  `est_praticable` TINYINT(1) NOT NULL DEFAULT 1,
  `coordinates_json` LONGTEXT DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cl_kind` (`kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Repères & allées (`landmarks`)
CREATE TABLE IF NOT EXISTS `landmarks` (
  `id` VARCHAR(100) NOT NULL,
  `kind` VARCHAR(40) NOT NULL,
  `name_fr` VARCHAR(200) NOT NULL,
  `name_ar` VARCHAR(200) NOT NULL,
  `description_fr` TEXT DEFAULT NULL,
  `description_ar` TEXT DEFAULT NULL,
  `latitude` DOUBLE NOT NULL,
  `longitude` DOUBLE NOT NULL,
  `near_carre` VARCHAR(120) DEFAULT NULL,
  `est_praticable` TINYINT(1) NOT NULL DEFAULT 1,
  `coordinates_json` LONGTEXT DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_lm_kind` (`kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Signalements rapides
CREATE TABLE IF NOT EXISTS `signalements` (
  `id` VARCHAR(64) NOT NULL,
  `tombe_id` VARCHAR(64) DEFAULT NULL,
  `tombe_label` VARCHAR(255) DEFAULT NULL,
  `motif` VARCHAR(120) NOT NULL,
  `commentaire` TEXT DEFAULT NULL,
  `statut` VARCHAR(32) NOT NULL DEFAULT 'nouveau',
  `date_creation` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_signalements_date` (`date_creation`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Corbeille 30 jours & historique de fusion
CREATE TABLE IF NOT EXISTS `trashed_tombes` (
  `id` VARCHAR(64) NOT NULL,
  `tombe` LONGTEXT NOT NULL,
  `deleted_by` VARCHAR(191) NOT NULL,
  `reason` VARCHAR(64) NOT NULL,
  `merged_into_id` VARCHAR(64) DEFAULT NULL,
  `original_primary_snapshot` LONGTEXT DEFAULT NULL,
  `deleted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_trashed_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Données initiales (Wilaya d'Oran + 7 cimetières musulmans d'Oran)
-- ============================================================================
INSERT IGNORE INTO `wilayas` (`code`, `nom_fr`, `nom_ar`) VALUES
  ('01', 'Adrar', 'أدرار'),
  ('02', 'Chlef', 'الشلف'),
  ('03', 'Laghouat', 'الأغواط'),
  ('04', 'Oum El Bouaghi', 'أم البواقي'),
  ('05', 'Batna', 'باتنة'),
  ('06', 'Béjaïa', 'بجاية'),
  ('07', 'Biskra', 'بسكرة'),
  ('08', 'Béchar', 'بشار'),
  ('09', 'Blida', 'البليدة'),
  ('10', 'Bouira', 'البويرة'),
  ('11', 'Tamanrasset', 'تمنراست'),
  ('12', 'Tébessa', 'تبسة'),
  ('13', 'Tlemcen', 'تلمسان'),
  ('14', 'Tiaret', 'تيارت'),
  ('15', 'Tizi Ouzou', 'تيزي وزو'),
  ('16', 'Alger', 'الجزائر'),
  ('17', 'Djelfa', 'الجلفة'),
  ('18', 'Jijel', 'جيجل'),
  ('19', 'Sétif', 'سطيف'),
  ('20', 'Saïda', 'سعيدة'),
  ('21', 'Skikda', 'سكيكدة'),
  ('22', 'Sidi Bel Abbès', 'سيدي بلعباس'),
  ('23', 'Annaba', 'عنابة'),
  ('24', 'Guelma', 'قالمة'),
  ('25', 'Constantine', 'قسنطينة'),
  ('26', 'Médéa', 'المدية'),
  ('27', 'Mostaganem', 'مستغانم'),
  ('28', 'M''Sila', 'المسيلة'),
  ('29', 'Mascara', 'معسكر'),
  ('30', 'Ouargla', 'ورقلة'),
  ('31', 'Oran', 'وهران'),
  ('32', 'El Bayadh', 'البيض'),
  ('33', 'Illizi', 'إليزي'),
  ('34', 'Bordj Bou Arréridj', 'برج بوعريريج'),
  ('35', 'Boumerdès', 'بومرداس'),
  ('36', 'El Tarf', 'الطارف'),
  ('37', 'Tindouf', 'تندوف'),
  ('38', 'Tissemsilt', 'تيسمسيلت'),
  ('39', 'El Oued', 'الوادي'),
  ('40', 'Khenchela', 'خنشلة'),
  ('41', 'Souk Ahras', 'سوق أهراس'),
  ('42', 'Tipaza', 'تيبازة'),
  ('43', 'Mila', 'ميلة'),
  ('44', 'Aïn Defla', 'عين الدفلى'),
  ('45', 'Naâma', 'النعامة'),
  ('46', 'Aïn Témouchent', 'عين تموشنت'),
  ('47', 'Ghardaïa', 'غرداية'),
  ('48', 'Relizane', 'غليزان'),
  ('49', 'Timimoun', 'تيميمون'),
  ('50', 'Bordj Badji Mokhtar', 'برج باجي مختار'),
  ('51', 'Ouled Djellal', 'أولاد جلال'),
  ('52', 'Béni Abbès', 'بني عباس'),
  ('53', 'In Salah', 'عين صالح'),
  ('54', 'In Guezzam', 'عين قزام'),
  ('55', 'Touggourt', 'تقرت'),
  ('56', 'Djanet', 'جانت'),
  ('57', 'El M''Ghair', 'المغير'),
  ('58', 'El Meniaa', 'المنيعة');

INSERT IGNORE INTO `cimetieres` (`id`, `wilaya_code`, `nom_fr`, `nom_ar`, `commune_fr`, `commune_ar`, `superficie_hectares`, `latitude`, `longitude`, `zoom_defaut`, `actif`) VALUES
  ('ain-el-beida', '31', 'Cimetière d''Aïn El Beïda', 'مقبرة عين البيضاء', 'Oran / Es Sénia', 'وهران / السانية', 130, 35.6612, -0.6592, 16, 1),
  ('sidi-el-houari', '31', 'Cimetière des Planteurs / Sidi El Houari', 'مقبرة سيدي الهواري / بلانتور', 'Oran', 'وهران', NULL, 35.7035, -0.6625, 17, 1),
  ('sidi-chami', '31', 'Cimetière de Sidi Chami', 'مقبرة سيدي الشحمي', 'Sidi Chami', 'سيدي الشحمي', NULL, 35.6725, -0.5895, 16, 1),
  ('bir-el-djir', '31', 'Cimetière de Bir El Djir', 'مقبرة بئر الجير', 'Bir El Djir', 'بئر الجير', NULL, 35.7255, -0.5485, 16, 1),
  ('el-kerma', '31', 'Cimetière d''El Kerma', 'مقبرة الكرمة', 'El Kerma', 'الكرمة', NULL, 35.6185, -0.5980, 16, 1),
  ('es-senia', '31', 'Cimetière d''Es Sénia', 'مقبرة السانية', 'Es Sénia', 'السانية', NULL, 35.6450, -0.6270, 16, 1),
  ('mers-el-kebir', '31', 'Cimetière de Mers El Kébir', 'مقبرة المرسى الكبير', 'Mers El Kébir', 'المرسى الكبير', NULL, 35.7310, -0.6970, 16, 1),
  ('sidi-el-bachir', '31', 'Cimetière de Sidi El Bachir', 'مقبرة سيدي البشير', 'Bir El Djir / Sidi El Bachir', 'بئر الجير / سيدي البشير', NULL, 35.6910, -0.5360, 16, 1);

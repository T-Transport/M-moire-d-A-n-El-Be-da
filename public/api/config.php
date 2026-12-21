<?php
/**
 * Configuration de la base de données MySQL et de la sécurité API (Plesk PHP 8.2).
 *
 * IMPORTANT :
 * - Remplacez DB_NAME, DB_USER et DB_PASS par les identifiants créés dans Plesk > Bases de données.
 * - Ne publiez jamais ce fichier avec de vrais identifiants dans un dépôt Git public.
 */
declare(strict_types=1);

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'config.php') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Accès direct interdit.'], JSON_UNESCAPED_UNICODE);
    exit;
}

define('DB_HOST', 'localhost');
define('DB_NAME', 'VOTRE_BASE_MYSQL');
define('DB_USER', 'VOTRE_USER_MYSQL');
define('DB_PASS', 'VOTRE_MOT_DE_PASSE');
define('DB_CHARSET', 'utf8mb4');

// Identifiant du projet Firebase Auth (utilisé pour vérifier les jetons RS256 des administrateurs)
define('FIREBASE_PROJECT_ID', 'project-cadebca4-608c-453e-9d3');

// Compte Google propriétaire (accès administrateur principal)
define('OWNER_ADMIN_EMAIL', 'fellatarik@gmail.com');

// Origines autorisées pour CORS (ajoutez votre domaine Plesk en production, ex: 'https://votre-domaine.dz')
define('ALLOWED_ORIGINS', [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
]);

// Limite de taille des photos envoyées dans /uploads/ (5 Mo)
define('MAX_UPLOAD_BYTES', 5 * 1024 * 1024);

// Chemin disque du dossier /uploads/ (relatif à /public/api/)
define('UPLOADS_DIR', dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads');

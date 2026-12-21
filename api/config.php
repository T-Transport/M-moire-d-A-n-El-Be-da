<?php
/**
 * Configuration de la base de données MySQL et de la sécurité API (Plesk PHP 7.4+ / 8.x).
 *
 * IMPORTANT :
 * - Base préconfigurée pour `geocimet_db` sur `localhost` (Plesk Icosnet — SSL4 / geocimetiere.org).
 * - Pour garder vos identifiants secrets et éviter qu'ils ne soient écrasés lors d'une mise à jour,
 *   créez sur Plesk soit :
 *     1) `/geocimet_secrets.php` (un niveau au-dessus de `/httpdocs/` — recommandé), soit
 *     2) `/httpdocs/api/config.local.php`
 *   définissant DB_USER et DB_PASS (et éventuellement DB_HOST / DB_NAME).
 * - Ne placez jamais de vrai mot de passe dans ce fichier ni dans le dépôt Git.
 */
declare(strict_types=1);

if (in_array(basename($_SERVER['SCRIPT_FILENAME'] ?? ''), ['config.php', 'config.local.php'], true)) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Accès direct interdit.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// Charge un fichier de secrets externe à /httpdocs si accessible (compatible open_basedir Plesk), sinon config.local.php
$privateConfigPath = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'geocimet_secrets.php';
$localConfigPath = __DIR__ . DIRECTORY_SEPARATOR . 'config.local.php';
if (@is_file($privateConfigPath)) {
    require_once $privateConfigPath;
} elseif (@is_file($localConfigPath)) {
    require_once $localConfigPath;
}

if (!defined('APP_ENV')) {
    define('APP_ENV', 'production');
}
if (!defined('APP_DOMAIN')) {
    define('APP_DOMAIN', 'geocimetiere.org');
}
if (!defined('APP_URL')) {
    define('APP_URL', 'https://www.geocimetiere.org');
}

if (!defined('DB_HOST')) {
    define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
}
if (!defined('DB_NAME')) {
    define('DB_NAME', getenv('DB_NAME') ?: 'geocimet_db');
}
if (!defined('DB_USER')) {
    define('DB_USER', getenv('DB_USER') ?: 'VOTRE_UTILISATEUR_MYSQL');
}
if (!defined('DB_PASS')) {
    define('DB_PASS', getenv('DB_PASS') ?: 'VOTRE_MOT_DE_PASSE_MYSQL');
}
if (!defined('DB_CHARSET')) {
    define('DB_CHARSET', getenv('DB_CHARSET') ?: 'utf8mb4');
}

// Paramètres messagerie Plesk Icosnet (pour d'éventuels envois SMTP ultérieurs)
define('MAIL_HOST', 'mail.geocimetiere.org');
define('MAIL_SMTP_PORT', 465);
define('MAIL_POP3_PORT', 995);
define('MAIL_FROM', 'contact@geocimetiere.org');

// Identifiant du projet Firebase Auth (vérification RS256 des jetons Bearer administrateurs)
define('FIREBASE_PROJECT_ID', 'project-cadebca4-608c-453e-9d3');

// Compte Google propriétaire (accès administrateur principal)
define('OWNER_ADMIN_EMAIL', 'fellatarik@gmail.com');

// Origines autorisées pour CORS (production geocimetiere.org + URL temporaire Icosnet + local)
define('ALLOWED_ORIGINS', [
    'https://www.geocimetiere.org',
    'https://geocimetiere.org',
    'https://197.140.11.9',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
]);

// Limite de taille des photos envoyées dans /uploads/ (5 Mo)
define('MAX_UPLOAD_BYTES', 5 * 1024 * 1024);

// Chemin disque du dossier /uploads/ (relatif à /public/api/)
define('UPLOADS_DIR', dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads');

/**
 * Retourne une instance PDO partagée vers MySQL (`geocimet_db`).
 */
function getDbConnection(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

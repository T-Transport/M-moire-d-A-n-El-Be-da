<?php
/**
 * API REST PDO (PHP 8.2 + MySQL) — Mémoire d'Aïn El Beïda
 *
 * Points d'entrée :
 *   - GET    /api/index.php?table=<nom>&<filtres>&limit=..&offset=..&order=col.asc|desc
 *   - POST   /api/index.php?table=<nom>              (JSON ou multipart/form-data)
 *   - PUT    /api/index.php?table=<nom>&id=<id>      (JSON)
 *   - PATCH  /api/index.php?table=<nom>&id=<id>      (JSON)
 *   - DELETE /api/index.php?table=<nom>&id=<id>
 *   - POST   /api/index.php?action=upload            (multipart champ "image" ou "file")
 *   - GET    /api/index.php?action=diagnostic        (vérification PDO + présence des tables)
 *   - GET    /api/index.php?action=me                (profil administrateur vérifié)
 */
declare(strict_types=1);

require_once __DIR__ . '/config.php';

// ---------------------------------------------------------------------------
// 1. En-têtes de sécurité & CORS strict
// ---------------------------------------------------------------------------
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = $_SERVER['HTTP_HOST'] ?? '';
$sameOriginMatch = false;
if ($origin !== '') {
    $parsedOrigin = parse_url($origin);
    $originHost = $parsedOrigin['host'] ?? '';
    $originPort = isset($parsedOrigin['port']) ? ':' . $parsedOrigin['port'] : '';
    if ($originHost !== '' && ($originHost . $originPort === $host || $originHost === explode(':', $host)[0])) {
        $sameOriginMatch = true;
    }
}

if ($origin !== '' && ($sameOriginMatch || in_array($origin, ALLOWED_ORIGINS, true))) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
}

header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Access-Control-Max-Age: 86400');

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ---------------------------------------------------------------------------
// 2. Utilitaires JSON, UUID & erreurs propres
// ---------------------------------------------------------------------------
function respond(int $status, mixed $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function generateUuidV4(): string
{
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function getJsonBody(): array
{
    $contentType = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (str_contains($contentType, 'application/json')) {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            respond(400, ['error' => 'Corps JSON invalide.']);
        }
        return $decoded;
    }

    if (!empty($_POST)) {
        return $_POST;
    }

    $raw = file_get_contents('php://input');
    if ($raw !== false && trim($raw) !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }
    return [];
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';
    if ($header === '' && function_exists('getallheaders')) {
        $headers = getallheaders();
        foreach ($headers as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $header = (string)$v;
                break;
            }
        }
    }
    if (preg_match('/^Bearer\s+(\S+)$/i', trim($header), $m)) {
        return $m[1];
    }
    return null;
}

function base64UrlDecode(string $input): string|false
{
    $remainder = strlen($input) % 4;
    if ($remainder) {
        $input .= str_repeat('=', 4 - $remainder);
    }
    return base64_decode(strtr($input, '-_', '+/'), true);
}

// ---------------------------------------------------------------------------
// 3. Connexion PDO MySQL
// ---------------------------------------------------------------------------
function getPdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $dsn = sprintf(
        'mysql:host=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_NAME,
        DB_CHARSET
    );
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        return $pdo;
    } catch (PDOException $e) {
        error_log('[API PDO] Connection failed: ' . $e->getMessage());
        respond(500, ['error' => 'Connexion à la base de données MySQL impossible. Vérifiez config.php.']);
    }
}

// ---------------------------------------------------------------------------
// 4. Vérification serveur des jetons Firebase Auth (RS256 + certificats Google)
// ---------------------------------------------------------------------------
function fetchGooglePublicCerts(): array
{
    $cacheFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'firebase_securetoken_certs.json';
    if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 3600) {
        $cached = json_decode((string)file_get_contents($cacheFile), true);
        if (is_array($cached) && !empty($cached)) {
            return $cached;
        }
    }

    $url = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
    $ctx = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => 5,
            'ignore_errors' => true,
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if ($raw === false) {
        return [];
    }
    $certs = json_decode($raw, true);
    if (is_array($certs) && !empty($certs)) {
        @file_put_contents($cacheFile, $raw, LOCK_EX);
        return $certs;
    }
    return [];
}

function verifyFirebaseToken(string $jwt): ?array
{
    $parts = explode('.', $jwt);
    if (count($parts) !== 3) {
        return null;
    }
    [$headerB64, $payloadB64, $sigB64] = $parts;
    $headerRaw = base64UrlDecode($headerB64);
    $payloadRaw = base64UrlDecode($payloadB64);
    $signature = base64UrlDecode($sigB64);
    if ($headerRaw === false || $payloadRaw === false || $signature === false) {
        return null;
    }

    $header = json_decode($headerRaw, true);
    $payload = json_decode($payloadRaw, true);
    if (!is_array($header) || !is_array($payload)) {
        return null;
    }
    if (($header['alg'] ?? '') !== 'RS256' || empty($header['kid'])) {
        return null;
    }

    $certs = fetchGooglePublicCerts();
    $certPem = $certs[$header['kid']] ?? null;
    if (!is_string($certPem) || $certPem === '') {
        return null;
    }

    $pubKey = openssl_pkey_get_public($certPem);
    if ($pubKey === false) {
        return null;
    }

    $verified = openssl_verify($headerB64 . '.' . $payloadB64, $signature, $pubKey, OPENSSL_ALGO_SHA256);
    if ($verified !== 1) {
        return null;
    }

    $now = time();
    $projectId = FIREBASE_PROJECT_ID;
    $expectedIssuer = 'https://securetoken.google.com/' . $projectId;
    if (($payload['aud'] ?? '') !== $projectId) {
        return null;
    }
    if (($payload['iss'] ?? '') !== $expectedIssuer) {
        return null;
    }
    if (empty($payload['sub']) || !is_string($payload['sub'])) {
        return null;
    }
    if (!isset($payload['exp']) || (int)$payload['exp'] < $now) {
        return null;
    }
    if (!isset($payload['iat']) || (int)$payload['iat'] > ($now + 300)) {
        return null;
    }

    return $payload;
}

function getAuthenticatedAdmin(): ?array
{
    static $resolved = false;
    static $admin = null;
    if ($resolved) {
        return $admin;
    }
    $resolved = true;

    $token = getBearerToken();
    if (!$token) {
        return null;
    }
    $claims = verifyFirebaseToken($token);
    if (!$claims) {
        return null;
    }
    $email = strtolower(trim((string)($claims['email'] ?? '')));
    $emailVerified = (bool)($claims['email_verified'] ?? false);
    if ($email === '' || !$emailVerified) {
        return null;
    }

    $ownerEmail = strtolower(trim(OWNER_ADMIN_EMAIL));
    if ($email === $ownerEmail) {
        $admin = [
            'uid' => (string)$claims['sub'],
            'email' => $email,
            'displayName' => (string)($claims['name'] ?? $email),
            'role' => 'owner',
        ];
        return $admin;
    }

    try {
        $pdo = getPdo();
        $stmt = $pdo->prepare('SELECT id, email, nom FROM `admin_accounts` WHERE LOWER(`email`) = :email LIMIT 1');
        $stmt->execute([':email' => $email]);
        $row = $stmt->fetch();
        if ($row) {
            $admin = [
                'uid' => (string)$claims['sub'],
                'email' => $email,
                'displayName' => (string)($row['nom'] ?: ($claims['name'] ?? $email)),
                'role' => 'admin',
            ];
            return $admin;
        }
    } catch (PDOException $e) {
        error_log('[API Auth] admin_accounts lookup failed: ' . $e->getMessage());
    }

    return null;
}

function requireAdmin(): array
{
    $admin = getAuthenticatedAdmin();
    if (!$admin) {
        respond(401, ['error' => 'Authentification administrateur requise.']);
    }
    return $admin;
}

// ---------------------------------------------------------------------------
// 5. Upload d'image sécurisé dans ../uploads/
// ---------------------------------------------------------------------------
function handleImageUpload(string $fieldName = 'image'): array
{
    $file = $_FILES[$fieldName] ?? $_FILES['file'] ?? null;
    if (!$file || !is_array($file)) {
        respond(400, ['error' => 'Aucun fichier image reçu.']);
    }
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        respond(400, ['error' => 'Échec du téléversement du fichier (code ' . (int)$file['error'] . ').']);
    }
    $size = (int)($file['size'] ?? 0);
    if ($size <= 0 || $size > MAX_UPLOAD_BYTES) {
        respond(413, ['error' => 'Taille d’image invalide (maximum 5 Mo).']);
    }

    $tmpPath = (string)($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        respond(400, ['error' => 'Fichier téléversé invalide.']);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmpPath);
    $allowedMimes = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    if (!is_string($mime) || !isset($allowedMimes[$mime])) {
        respond(415, ['error' => 'Format non autorisé. Utilisez JPG, PNG ou WebP.']);
    }

    $imgInfo = @getimagesize($tmpPath);
    if ($imgInfo === false) {
        respond(415, ['error' => 'Le fichier ne correspond pas à une image valide.']);
    }

    $ext = $allowedMimes[$mime];
    $uploadsDir = UPLOADS_DIR;
    if (!is_dir($uploadsDir) && !mkdir($uploadsDir, 0755, true) && !is_dir($uploadsDir)) {
        respond(500, ['error' => 'Impossible de créer le dossier uploads/.']);
    }

    $filename = basename(generateUuidV4() . '.' . $ext);
    $destPath = $uploadsDir . DIRECTORY_SEPARATOR . $filename;
    if (!move_uploaded_file($tmpPath, $destPath)) {
        respond(500, ['error' => 'Erreur lors de l’enregistrement de l’image.']);
    }
    @chmod($destPath, 0644);

    return [
        'url' => '/uploads/' . $filename,
        'filename' => $filename,
        'mime' => $mime,
        'size' => $size,
    ];
}

// ---------------------------------------------------------------------------
// 6. Schéma strict & liste blanche des 10 tables autorisées
// ---------------------------------------------------------------------------
const TABLE_SCHEMAS = [
    'wilayas' => [
        'pk' => 'code',
        'auto_uuid' => false,
        'default_order' => 'code',
        'default_dir' => 'ASC',
        'public_read' => true,
        'public_insert' => false,
        'columns' => [
            'code' => 'string',
            'nom_fr' => 'string',
            'nom_ar' => 'string',
        ],
        'search_columns' => ['code', 'nom_fr', 'nom_ar'],
    ],
    'cimetieres' => [
        'pk' => 'id',
        'auto_uuid' => false,
        'default_order' => 'nom_fr',
        'default_dir' => 'ASC',
        'public_read' => true,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'wilaya_code' => 'string',
            'nom_fr' => 'string',
            'nom_ar' => 'string',
            'commune_fr' => 'string',
            'commune_ar' => 'string',
            'superficie_hectares' => 'int',
            'latitude' => 'float',
            'longitude' => 'float',
            'zoom_defaut' => 'int',
            'actif' => 'bool',
            'created_at' => 'datetime',
        ],
        'search_columns' => ['id', 'nom_fr', 'nom_ar', 'commune_fr', 'commune_ar'],
    ],
    'tombes' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'date_ajout',
        'default_dir' => 'DESC',
        'public_read' => true,
        'public_insert' => true,
        'columns' => [
            'id' => 'string',
            'nom' => 'string',
            'prenom' => 'string',
            'nom_conjoint' => 'string',
            'nom_fr' => 'string',
            'nom_ar' => 'string',
            'prenom_fr' => 'string',
            'prenom_ar' => 'string',
            'nom_conjoint_fr' => 'string',
            'nom_conjoint_ar' => 'string',
            'notes' => 'string',
            'notes_fr' => 'string',
            'notes_ar' => 'string',
            'langue_reference' => 'string',
            'date_naissance' => 'string',
            'date_deces' => 'string',
            'carre' => 'string',
            'region_carre' => 'string',
            'latitude' => 'float',
            'longitude' => 'float',
            'gps_accuracy' => 'float',
            'photo_url' => 'string',
            'statut' => 'string',
            'cible_tombe_id' => 'string',
            'cimetiere_id' => 'string',
            'wilaya_code' => 'string',
            'date_ajout' => 'datetime',
        ],
        'search_columns' => ['nom', 'prenom', 'nom_conjoint', 'nom_fr', 'nom_ar', 'prenom_fr', 'prenom_ar', 'nom_conjoint_fr', 'nom_conjoint_ar', 'carre', 'notes'],
    ],
    'admin_accounts' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'date_ajout',
        'default_dir' => 'DESC',
        'public_read' => false,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'email' => 'string',
            'nom' => 'string',
            'added_by' => 'string',
            'date_ajout' => 'datetime',
        ],
        'search_columns' => ['email', 'nom'],
    ],
    'admin_audit_logs' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'timestamp',
        'default_dir' => 'DESC',
        'public_read' => false,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'action' => 'string',
            'summary' => 'string',
            'admin_email' => 'string',
            'target_id' => 'string',
            'target_label' => 'string',
            'is_loi_18_07' => 'bool',
            'timestamp' => 'datetime',
        ],
        'search_columns' => ['action', 'summary', 'admin_email', 'target_label'],
    ],
    'admin_messages' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'date_creation',
        'default_dir' => 'DESC',
        'public_read' => false,
        'public_insert' => true,
        'columns' => [
            'id' => 'string',
            'motif' => 'string',
            'nom_demandeur' => 'string',
            'contact' => 'string',
            'tombe_id' => 'string',
            'tombe_label' => 'string',
            'message' => 'string',
            'statut' => 'string',
            'date_creation' => 'datetime',
        ],
        'search_columns' => ['nom_demandeur', 'contact', 'tombe_label', 'message', 'motif'],
    ],
    'cemetery_landmarks' => [
        'pk' => 'id',
        'auto_uuid' => false,
        'default_order' => 'id',
        'default_dir' => 'ASC',
        'public_read' => true,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'kind' => 'string',
            'name_fr' => 'string',
            'name_ar' => 'string',
            'description_fr' => 'string',
            'description_ar' => 'string',
            'latitude' => 'float',
            'longitude' => 'float',
            'near_carre' => 'string',
            'est_praticable' => 'bool',
            'coordinates_json' => 'json',
        ],
        'search_columns' => ['id', 'kind', 'name_fr', 'name_ar', 'near_carre'],
    ],
    'landmarks' => [
        'pk' => 'id',
        'auto_uuid' => false,
        'default_order' => 'id',
        'default_dir' => 'ASC',
        'public_read' => true,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'kind' => 'string',
            'name_fr' => 'string',
            'name_ar' => 'string',
            'description_fr' => 'string',
            'description_ar' => 'string',
            'latitude' => 'float',
            'longitude' => 'float',
            'near_carre' => 'string',
            'est_praticable' => 'bool',
            'coordinates_json' => 'json',
        ],
        'search_columns' => ['id', 'kind', 'name_fr', 'name_ar', 'near_carre'],
    ],
    'signalements' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'date_creation',
        'default_dir' => 'DESC',
        'public_read' => false,
        'public_insert' => true,
        'columns' => [
            'id' => 'string',
            'tombe_id' => 'string',
            'tombe_label' => 'string',
            'motif' => 'string',
            'commentaire' => 'string',
            'statut' => 'string',
            'date_creation' => 'datetime',
        ],
        'search_columns' => ['tombe_label', 'motif', 'commentaire'],
    ],
    'trashed_tombes' => [
        'pk' => 'id',
        'auto_uuid' => true,
        'default_order' => 'deleted_at',
        'default_dir' => 'DESC',
        'public_read' => false,
        'public_insert' => false,
        'columns' => [
            'id' => 'string',
            'tombe' => 'json',
            'deleted_by' => 'string',
            'reason' => 'string',
            'merged_into_id' => 'string',
            'original_primary_snapshot' => 'json',
            'deleted_at' => 'datetime',
            'expires_at' => 'datetime',
        ],
        'search_columns' => ['deleted_by', 'reason'],
    ],
];

function castInputValue(mixed $value, string $type): mixed
{
    if ($value === null) {
        return null;
    }
    return match ($type) {
        'int' => is_numeric($value) ? (int)$value : null,
        'float' => is_numeric($value) ? (float)$value : null,
        'bool' => filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ? 1 : 0,
        'json' => is_string($value) ? $value : json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        'datetime' => is_string($value) ? date('Y-m-d H:i:s', strtotime($value) ?: time()) : date('Y-m-d H:i:s'),
        default => is_scalar($value) ? trim((string)$value) : json_encode($value, JSON_UNESCAPED_UNICODE),
    };
}

function formatOutputRow(array $row, array $schema): array
{
    $columns = $schema['columns'];
    foreach ($row as $col => $val) {
        if ($val === null || !isset($columns[$col])) {
            continue;
        }
        $row[$col] = match ($columns[$col]) {
            'int' => (int)$val,
            'float' => (float)$val,
            'bool' => ((int)$val) === 1,
            'json' => is_string($val) ? (json_decode($val, true) ?? $val) : $val,
            default => $val,
        };
    }
    return $row;
}

// ---------------------------------------------------------------------------
// 7. Actions spéciales (diagnostic, upload, me)
// ---------------------------------------------------------------------------
$action = strtolower(trim((string)($_GET['action'] ?? '')));

if ($action === 'upload') {
    if ($method !== 'POST') {
        respond(405, ['error' => 'Méthode non autorisée. Utilisez POST.']);
    }
    $result = handleImageUpload('image');
    respond(201, $result);
}

if ($action === 'me') {
    if ($method !== 'GET') {
        respond(405, ['error' => 'Méthode non autorisée.']);
    }
    $admin = requireAdmin();
    respond(200, [
        'id' => 1,
        'uid' => $admin['uid'],
        'email' => $admin['email'],
        'displayName' => $admin['displayName'],
        'role' => $admin['role'],
    ]);
}

if ($action === 'diagnostic') {
    $steps = [];
    $allOk = true;

    $t0 = microtime(true);
    try {
        $pdo = getPdo();
        $pdo->query('SELECT 1');
        $steps[] = [
            'name' => 'Connexion MySQL (PDO)',
            'passed' => true,
            'detail' => 'Base "' . DB_NAME . '" accessible sur ' . DB_HOST . '.',
            'latencyMs' => (int)round((microtime(true) - $t0) * 1000),
        ];

        $t1 = microtime(true);
        $missing = [];
        $existingStmt = $pdo->query('SHOW TABLES');
        $existingTables = array_map('strtolower', $existingStmt->fetchAll(PDO::FETCH_COLUMN));
        foreach (array_keys(TABLE_SCHEMAS) as $tbl) {
            if (!in_array(strtolower($tbl), $existingTables, true)) {
                $missing[] = $tbl;
            }
        }
        $tablesOk = empty($missing);
        if (!$tablesOk) {
            $allOk = false;
        }
        $steps[] = [
            'name' => 'Vérification des 10 tables MySQL',
            'passed' => $tablesOk,
            'detail' => $tablesOk
                ? 'Toutes les tables requises sont présentes (' . count(TABLE_SCHEMAS) . '/10).'
                : 'Tables manquantes : ' . implode(', ', $missing),
            'latencyMs' => (int)round((microtime(true) - $t1) * 1000),
        ];

        $t2 = microtime(true);
        $count = (int)$pdo->query('SELECT COUNT(*) FROM `tombes`')->fetchColumn();
        $cimetieresCount = (int)$pdo->query('SELECT COUNT(*) FROM `cimetieres`')->fetchColumn();
        $steps[] = [
            'name' => 'Lecture des données (tombes & cimetières)',
            'passed' => true,
            'detail' => $count . ' fiche(s) de sépulture et ' . $cimetieresCount . ' cimetière(s) enregistrés.',
            'latencyMs' => (int)round((microtime(true) - $t2) * 1000),
        ];

        $t3 = microtime(true);
        $uploadsReady = is_dir(UPLOADS_DIR) && is_writable(UPLOADS_DIR);
        if (!$uploadsReady && !is_dir(UPLOADS_DIR)) {
            $uploadsReady = @mkdir(UPLOADS_DIR, 0755, true) && is_writable(UPLOADS_DIR);
        }
        $steps[] = [
            'name' => 'Dossier d’images (/uploads/)',
            'passed' => $uploadsReady,
            'detail' => $uploadsReady
                ? 'Accessible en écriture.'
                : 'Dossier /uploads/ absent ou non inscriptible (chmod 755).',
            'latencyMs' => (int)round((microtime(true) - $t3) * 1000),
        ];
    } catch (Throwable $e) {
        $allOk = false;
        error_log('[API Diagnostic] ' . $e->getMessage());
        $steps[] = [
            'name' => 'Diagnostic MySQL',
            'passed' => false,
            'detail' => 'Erreur lors du test PDO. Vérifiez config.php et mysql_schema.sql.',
        ];
    }

    respond(200, [
        'success' => $allOk,
        'steps' => $steps,
        'timestamp' => gmdate('c'),
    ]);
}

// ---------------------------------------------------------------------------
// 8. Validation de la table cible
// ---------------------------------------------------------------------------
$table = strtolower(trim((string)($_GET['table'] ?? '')));
if ($table === '' || !isset(TABLE_SCHEMAS[$table])) {
    respond(400, [
        'error' => 'Paramètre "table" manquant ou non autorisé.',
        'allowed_tables' => array_keys(TABLE_SCHEMAS),
    ]);
}

$schema = TABLE_SCHEMAS[$table];
$pk = $schema['pk'];
$columns = $schema['columns'];
$pdo = getPdo();

// ---------------------------------------------------------------------------
// 9. Routage CRUD
// ---------------------------------------------------------------------------
try {
    switch ($method) {
        case 'GET': {
            $isAdmin = getAuthenticatedAdmin() !== null;
            if (!$schema['public_read'] && !$isAdmin) {
                respond(401, ['error' => 'Authentification administrateur requise pour lire ' . $table . '.']);
            }

            $where = [];
            $params = [];
            $reservedParams = ['table', 'action', 'limit', 'offset', 'order', 'dir', 'q', 'search', 'select'];

            foreach ($_GET as $key => $val) {
                if (in_array($key, $reservedParams, true)) {
                    continue;
                }
                if (!isset($columns[$key]) || !is_string($val)) {
                    continue;
                }
                $colType = $columns[$key];
                $colSql = '`' . $key . '`';

                if (str_starts_with($val, 'ilike.')) {
                    $needle = str_replace('*', '%', substr($val, 6));
                    if (!str_contains($needle, '%')) {
                        $needle = '%' . $needle . '%';
                    }
                    $paramKey = ':p_' . count($params);
                    $where[] = $colSql . ' LIKE ' . $paramKey;
                    $params[$paramKey] = $needle;
                } elseif (str_starts_with($val, 'neq.')) {
                    $paramKey = ':p_' . count($params);
                    $where[] = $colSql . ' != ' . $paramKey;
                    $params[$paramKey] = castInputValue(substr($val, 4), $colType);
                } elseif (str_starts_with($val, 'gte.')) {
                    $paramKey = ':p_' . count($params);
                    $where[] = $colSql . ' >= ' . $paramKey;
                    $params[$paramKey] = castInputValue(substr($val, 4), $colType);
                } elseif (str_starts_with($val, 'lte.')) {
                    $paramKey = ':p_' . count($params);
                    $where[] = $colSql . ' <= ' . $paramKey;
                    $params[$paramKey] = castInputValue(substr($val, 4), $colType);
                } else {
                    $cleanVal = str_starts_with($val, 'eq.') ? substr($val, 3) : $val;
                    $paramKey = ':p_' . count($params);
                    $where[] = $colSql . ' = ' . $paramKey;
                    $params[$paramKey] = castInputValue($cleanVal, $colType);
                }
            }

            // Recherche plein texte (?q=... ou ?search=...) sur les colonnes autorisées
            $q = trim((string)($_GET['q'] ?? $_GET['search'] ?? ''));
            if ($q !== '' && !empty($schema['search_columns'])) {
                $orClauses = [];
                foreach ($schema['search_columns'] as $idx => $sCol) {
                    $paramKey = ':q_' . $idx;
                    $orClauses[] = '`' . $sCol . '` LIKE ' . $paramKey;
                    $params[$paramKey] = '%' . $q . '%';
                }
                $where[] = '(' . implode(' OR ', $orClauses) . ')';
            }

            // Confidentialité Loi n° 18-07 : masquer les fiches en attente aux visiteurs anonymes
            // sauf requête explicite par identifiant exact
            if ($table === 'tombes' && !$isAdmin && !isset($_GET['id'])) {
                $where[] = "`statut` != 'en_attente'";
            }

            $sql = 'SELECT * FROM `' . $table . '`';
            if (!empty($where)) {
                $sql .= ' WHERE ' . implode(' AND ', $where);
            }

            // Tri sécurisé (colonne dans la liste blanche)
            $orderParam = trim((string)($_GET['order'] ?? ''));
            $orderCol = $schema['default_order'];
            $orderDir = $schema['default_dir'];
            if ($orderParam !== '') {
                $parts = explode('.', $orderParam, 2);
                if (isset($columns[$parts[0]])) {
                    $orderCol = $parts[0];
                }
                if (isset($parts[1]) && in_array(strtoupper($parts[1]), ['ASC', 'DESC'], true)) {
                    $orderDir = strtoupper($parts[1]);
                }
            }
            if (isset($_GET['dir']) && in_array(strtoupper((string)$_GET['dir']), ['ASC', 'DESC'], true)) {
                $orderDir = strtoupper((string)$_GET['dir']);
            }
            $sql .= ' ORDER BY `' . $orderCol . '` ' . $orderDir;

            $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 500;
            $limit = max(1, min(1000, $limit));
            $offset = isset($_GET['offset']) ? max(0, (int)$_GET['offset']) : 0;
            $sql .= ' LIMIT ' . $limit . ' OFFSET ' . $offset;

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $rows = $stmt->fetchAll();
            $formatted = array_map(static fn(array $r) => formatOutputRow($r, $schema), $rows);

            respond(200, $formatted);
        }

        case 'POST': {
            $isAdmin = getAuthenticatedAdmin() !== null;
            if (!$schema['public_insert'] && !$isAdmin) {
                respond(401, ['error' => 'Authentification administrateur requise pour ajouter dans ' . $table . '.']);
            }

            $data = getJsonBody();

            // Gestion éventuelle d'une image uploadée dans la même requête multipart
            if (!empty($_FILES['image']) || !empty($_FILES['file'])) {
                $uploadRes = handleImageUpload('image');
                if ($table === 'tombes') {
                    $data['photo_url'] = $uploadRes['url'];
                }
            }

            // Règles métier serveur pour les soumissions publiques
            if ($table === 'tombes' && !$isAdmin) {
                $data['statut'] = 'en_attente';
                $nom = trim((string)($data['nom'] ?? $data['nom_fr'] ?? $data['nom_ar'] ?? ''));
                $prenom = trim((string)($data['prenom'] ?? $data['prenom_fr'] ?? $data['prenom_ar'] ?? ''));
                if ($nom === '' && $prenom === '') {
                    respond(400, ['error' => 'Le nom ou prénom est requis.']);
                }
                if (!isset($data['latitude'], $data['longitude']) || !is_numeric($data['latitude']) || !is_numeric($data['longitude'])) {
                    respond(400, ['error' => 'Coordonnées GPS valides requises.']);
                }
            }
            if ($table === 'admin_messages') {
                if (!$isAdmin) {
                    $data['statut'] = 'nouveau';
                }
                if (trim((string)($data['nom_demandeur'] ?? '')) === '' || trim((string)($data['message'] ?? '')) === '') {
                    respond(400, ['error' => 'Le nom du demandeur et le message sont requis.']);
                }
            }
            if ($table === 'signalements') {
                if (!$isAdmin) {
                    $data['statut'] = 'nouveau';
                }
                if (trim((string)($data['motif'] ?? '')) === '') {
                    respond(400, ['error' => 'Le motif du signalement est requis.']);
                }
            }
            if ($table === 'admin_accounts' && isset($data['email'])) {
                $data['email'] = strtolower(trim((string)$data['email']));
                if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
                    respond(400, ['error' => 'Adresse e-mail administrateur invalide.']);
                }
            }

            // Génération automatique d'un UUID v4 si nécessaire
            if ($schema['auto_uuid'] && empty($data[$pk])) {
                $data[$pk] = generateUuidV4();
            }

            $insertCols = [];
            $placeholders = [];
            $params = [];
            foreach ($data as $key => $val) {
                if (!isset($columns[$key])) {
                    continue;
                }
                $insertCols[] = '`' . $key . '`';
                $pKey = ':c_' . $key;
                $placeholders[] = $pKey;
                $params[$pKey] = castInputValue($val, $columns[$key]);
            }

            if (empty($insertCols)) {
                respond(400, ['error' => 'Aucun champ valide fourni pour l’insertion.']);
            }

            $sql = 'INSERT INTO `' . $table . '` (' . implode(', ', $insertCols) . ') VALUES (' . implode(', ', $placeholders) . ')';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);

            $pkValue = $data[$pk] ?? $pdo->lastInsertId();
            if ($pkValue !== '' && $pkValue !== false) {
                $fetch = $pdo->prepare('SELECT * FROM `' . $table . '` WHERE `' . $pk . '` = :pk LIMIT 1');
                $fetch->execute([':pk' => $pkValue]);
                $created = $fetch->fetch();
                if ($created) {
                    respond(201, formatOutputRow($created, $schema));
                }
            }

            respond(201, ['id' => $pkValue, 'success' => true]);
        }

        case 'PUT':
        case 'PATCH': {
            requireAdmin();
            $data = getJsonBody();
            $id = trim((string)($_GET['id'] ?? $_GET[$pk] ?? $data[$pk] ?? ''));
            if ($id === '') {
                respond(400, ['error' => 'Identifiant ("id") requis pour la mise à jour.']);
            }

            unset($data[$pk]);
            $setClauses = [];
            $params = [':pk' => $id];
            foreach ($data as $key => $val) {
                if (!isset($columns[$key])) {
                    continue;
                }
                $pKey = ':u_' . $key;
                $setClauses[] = '`' . $key . '` = ' . $pKey;
                $params[$pKey] = castInputValue($val, $columns[$key]);
            }

            if (empty($setClauses)) {
                respond(400, ['error' => 'Aucun champ valide fourni pour la mise à jour.']);
            }

            $sql = 'UPDATE `' . $table . '` SET ' . implode(', ', $setClauses) . ' WHERE `' . $pk . '` = :pk';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);

            $fetch = $pdo->prepare('SELECT * FROM `' . $table . '` WHERE `' . $pk . '` = :pk LIMIT 1');
            $fetch->execute([':pk' => $id]);
            $updated = $fetch->fetch();
            if (!$updated) {
                respond(404, ['error' => 'Enregistrement introuvable.']);
            }

            respond(200, formatOutputRow($updated, $schema));
        }

        case 'DELETE': {
            requireAdmin();
            $id = trim((string)($_GET['id'] ?? $_GET[$pk] ?? ''));
            if ($id === '') {
                respond(400, ['error' => 'Identifiant ("id") requis pour la suppression.']);
            }

            // Protection du compte propriétaire principal
            if ($table === 'admin_accounts') {
                $check = $pdo->prepare('SELECT `email` FROM `admin_accounts` WHERE `id` = :pk LIMIT 1');
                $check->execute([':pk' => $id]);
                $acc = $check->fetch();
                if ($acc && strtolower((string)$acc['email']) === strtolower(OWNER_ADMIN_EMAIL)) {
                    respond(403, ['error' => 'Le compte propriétaire principal ne peut pas être supprimé.']);
                }
            }

            $stmt = $pdo->prepare('DELETE FROM `' . $table . '` WHERE `' . $pk . '` = :pk');
            $stmt->execute([':pk' => $id]);
            if ($stmt->rowCount() === 0) {
                respond(404, ['error' => 'Enregistrement introuvable.']);
            }

            respond(200, ['success' => true, 'id' => $id]);
        }

        default:
            respond(405, ['error' => 'Méthode HTTP non supportée.']);
    }
} catch (PDOException $e) {
    $sqlState = $e->getCode();
    error_log('[API SQL] ' . $sqlState . ' — ' . $e->getMessage());
    if ($sqlState === '23000') {
        respond(409, ['error' => 'Conflit d’unicité ou de contrainte en base de données.']);
    }
    respond(500, ['error' => 'Erreur lors de l’exécution de la requête SQL.']);
}

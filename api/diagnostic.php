<?php
/**
 * Point d'entrée dédié pour le diagnostic MySQL PDO (/api/diagnostic.php).
 * Délègue au contrôleur sécurisé public/api/index.php?action=diagnostic.
 */
declare(strict_types=1);

$_GET['action'] = 'diagnostic';
require __DIR__ . '/index.php';

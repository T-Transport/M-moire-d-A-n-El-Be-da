<?php
/**
 * Point d'entrée dédié pour l'upload d'images (/api/upload.php).
 * Délègue au contrôleur sécurisé public/api/index.php?action=upload.
 */
declare(strict_types=1);

$_GET['action'] = 'upload';
require __DIR__ . '/index.php';

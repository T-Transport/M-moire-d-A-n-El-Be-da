# Guide de déploiement Plesk Icosnet — `geocimetiere.org`

Ce guide rassemble tous les paramètres de votre hébergement Icosnet (**sans aucun mot de passe stocké**) pour déployer l'application **Mémoire d'Aïn El Beïda** dans `/httpdocs`.

---

## 1. Informations de l'hébergement Icosnet

| Paramètre | Valeur |
| --- | --- |
| Offre | `STANDARD 5Go Plesk` |
| Domaine | `geocimetiere.org` |
| URL finale | `https://www.geocimetiere.org` |
| URL temporaire (avant propagation DNS) | `https://197.140.11.9/~geocimet/` |
| Panneau Plesk | `https://ssl4.icosnethosting.com:8443/` (puis `https://www.geocimetiere.org:8443/`) |
| Serveur | `SSL4` — IP `197.140.11.9` |
| Hôte FTP | `geocimetiere.org` (temporaire : `197.140.11.9`) |
| Identifiant Plesk / FTP | `geocimet` |
| Mot de passe Plesk / FTP | *(à saisir manuellement — non stocké dans ce dépôt ; pensez à le renouveler)* |
| DNS 1 | `ssl4.icosnethosting.com` (`197.140.11.9`) |
| DNS 2 | `dns3.icosnethosting.com` (`197.140.10.152`) |
| Serveur Mail (POP3 / SMTP) | `mail.geocimetiere.org` |
| Base MySQL cible | `geocimet_db` sur `localhost` |

---

## 2. Étapes de déploiement sur Plesk

### Étape A — Sécurité préalable
1. Connectez-vous à `https://ssl4.icosnethosting.com:8443/` avec l'identifiant `geocimet`.
2. **Renouvelez immédiatement le mot de passe** du panneau Plesk/FTP car il est apparu dans une capture d'écran.
3. Vérifiez que la version PHP du domaine `geocimetiere.org` est **PHP 7.4.33** ou supérieure (compatible PHP 7.4 et PHP 8.x, `Plesk > PHP`).

### Étape B — Créer la base MySQL `geocimet_db`
1. Allez dans **Plesk > Bases de données > Ajouter une base de données**.
2. Nom de la base : `geocimet_db`.
3. Créez un **utilisateur MySQL dédié** avec un mot de passe fort dédié (différent du mot de passe FTP/Plesk).
4. Ouvrez **phpMyAdmin** sur `geocimet_db` et importez le fichier `mysql_schema.sql`.

### Étape C — Déployer les fichiers dans `/httpdocs`
1. Lancez `npm run build` (si ce n'est pas déjà fait) — le dossier `dist/` est prêt pour `/httpdocs`.
   - Le dossier privé `dist/assets/aistudio/` est **automatiquement exclu** du build.
2. Connectez-vous en FTP/FTPS (`197.140.11.9` ou `geocimetiere.org`, utilisateur `geocimet`) ou utilisez le **Gestionnaire de fichiers Plesk**.
3. Envoyez **tout le contenu** de `dist/` directement dans `/httpdocs/` (y compris les fichiers cachés `.htaccess` dans `/httpdocs/`, `/httpdocs/api/` et `/httpdocs/uploads/`).
4. Vérifiez que `/httpdocs/uploads/` est accessible en écriture par PHP (`755`).

### Étape D — Renseigner les identifiants MySQL directement sur Plesk
Pour ne jamais stocker de mot de passe dans les fichiers du projet ni l'écraser lors des futures mises à jour, créez **l'un** de ces deux fichiers directement dans le Gestionnaire de fichiers Plesk :

- **Recommandé (hors du dossier public)** : `/geocimet_secrets.php` (un niveau au-dessus de `/httpdocs/`)
- **Alternative** : `/httpdocs/api/config.local.php`

Contenu du fichier (à compléter avec l'utilisateur et le mot de passe MySQL dédiés créés à l'étape B) :

```php
<?php
define('DB_HOST', 'localhost');
define('DB_NAME', 'geocimet_db');
define('DB_USER', 'VOTRE_UTILISATEUR_MYSQL');
define('DB_PASS', 'VOTRE_MOT_DE_PASSE_MYSQL');
```

Le fichier `config.php` charge automatiquement l'un de ces fichiers (ou les variables d'environnement `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` si vous les définissez).

### Étape E — Certificat SSL, DNS et Nginx (si actif)
1. Si votre domaine `geocimetiere.org` est géré ailleurs, pointez ses serveurs de noms vers :
   - `ssl4.icosnethosting.com` (`197.140.11.9`)
   - `dns3.icosnethosting.com` (`197.140.10.152`)
2. Une fois la propagation DNS terminée, activez **SSL/TLS (Let's Encrypt)** pour `geocimetiere.org` et `www.geocimetiere.org` dans Plesk.
3. Si **Nginx** sert de proxy ou serveur frontal, copiez le contenu de `nginx.conf.example` dans **Plesk > Paramètres Apache et Nginx > Directives Nginx supplémentaires**.
4. Une fois SSL actif, vous pouvez décommenter les 4 lignes de redirection HTTPS/www dans `/httpdocs/.htaccess`.

### Étape F — Autoriser le domaine dans Firebase Auth (administration)
Dans la console Firebase du projet `project-cadebca4-608c-453e-9d3` (**Authentication > Settings > Authorized domains**), ajoutez :
- `geocimetiere.org`
- `www.geocimetiere.org`

---

## 3. Vérification finale
1. Ouvrez `https://www.geocimetiere.org/api/diagnostic.php` : vérifiez que la connexion PDO est active et que les 10 tables MySQL sont présentes.
2. Testez l'affichage de la carte et de la recherche sur `https://www.geocimetiere.org/`.
3. Testez la connexion administrateur avec le compte autorisé.
4. *(Optionnel)* Une fois le diagnostic validé, vous pouvez supprimer `/httpdocs/api/diagnostic.php` ou restreindre son accès.

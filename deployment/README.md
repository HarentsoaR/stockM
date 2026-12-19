# Deployment — Clothes Management

## Démarrage

```bash
cd deployment
cp config/.env.example .env      # puis éditer les mots de passe
docker compose up -d             # postgres + backend (Flyway applique les migrations V1..V4)
docker compose logs -f app
```

Clients du LAN : `http://<ip-du-poste-principal>:8080`. PostgreSQL n'est **jamais**
exposé au LAN (port publié sur `127.0.0.1:5432` uniquement).

Mise à jour du backend après re-build :

```bash
docker compose build app && docker compose up -d app
```

## Rotation des credentials (Step 30)

Toutes les valeurs sensibles vivent dans `deployment/.env` (hors Git) :
`POSTGRES_PASSWORD`, `ADMIN_BOOTSTRAP_PASSWORD`.

### Rotation du mot de passe PostgreSQL

1. Editer `deployment/.env` :
   - garder le mot de passe actuel le temps de la bascule.
2. Appliquer le nouveau mot de passe dans la base :
   ```bash
   docker exec clothes-management-db psql -U store_app -d clothes_management \
     -c "ALTER USER store_app WITH PASSWORD '<nouveau-mot-de-passe>';"
   ```
3. Remplacer `POSTGRES_PASSWORD` dans `deployment/.env` par la même valeur.
4. Redémarrer le backend : `docker compose up -d app` (l'app lit la variable au boot).
5. Hors service (`docker compose down`), la même procédure suffit : le volume
   chiffré/authentifié le rôle reçoit le nouveau sha256 à la prochaine connexion.

### Rotation du mot de passe administrateur initial

`ADMIN_BOOTSTRAP_PASSWORD` ne sert qu'à la **création du premier admin**
(table `users` vide) — il ne peut pas "re-tuer" un compte existant. La rotation
du mot de passe d'un admin existant se fait par l'API (`PATCH /api/v1/users/{id}/password`
ADMIN, ou auto-service `PUT /api/v1/users/me/password`). Action audité dans `audit_log`.

### Vérification après rotation

```bash
docker compose logs app | grep -i flyway   # migrations OK
curl -i http://localhost:8080/api/v1/auth/csrf   # 200 => app en vie
```

## Sauvegarde et restauration (Step 35/38)

```bash
cd deployment
./backup-db.sh                                  # dump horodaté + rétention (BACKUPS_KEEP=14)
./restore-db.sh backups/db-YYYYMMDD-HHMMSS.sql.gz   # test de restauration dans la DB `restore_test`
```

- Backups : `backups/db-*.sql.gz` (pg_dump hors du volume de la base), horodatés,
  log dans `backups/backup.log` (succès ET échec). Copier le dossier `backups/`
  vers un disque/serveur EXTERNE (lettre réseau, NAS, robocopy planifié) —
  un backup sur la même machine n'est pas une sauvegarde.
- **La restauration a été testée** (`restore_test`) : les 4 migrations Flyway
  rejouent et les compteurs clés concordent. Un backup non testé n'est pas fiable.
- La DB temporaire de test est ensuite supprimée (`DROP DATABASE restore_test`).

### Procédure de recovery de référence (baseline, Step 38)

1. Nouveau PC → installer Docker Desktop (ou lancer `docker compose up -d`).
2. Restaurer le package applicatif + `deployment/.env` (configuration).
3. Restaurer les fichiers hors-JAR depuis leur backup : `storage/` (images,
   reçus, logs) — via le même chemin volume `../storage:/storage`.
4. Charger le dernier backup fiable : `./restore-db.sh backups/db-…
   clothes_management` (avec l'app stoppée : `docker compose stop app`).
5. La reconstruction de la vendange, images et reçus vivent à côté — vérifier
   le chemin `STORAGE_ROOT` et la connectivité : `docker compose ps` + healthcheck.
6. Retendre : login, inventaire, vente de test, génération de reçu, dashboard.
7. La base de repli peut alors jouter le LAN à l'adresse habituelle (IP fixe
   ou réservation DHCP du routeur recommandée).

### Plan HA optionnel (documenté, non déployé)

Réplication PostgreSQL + bascule automatique = infrastructure séparée :
host secondaire, streaming replication, failover testé, anti split-brain
(voir planning Phase 14 Step 38). Non nécessaire au lancement d'une seule
boutique ; le baseline ci-dessus suffit (RTO < 1 h, RDO = dernier backup).

## Installation / mise à jour (Step 37)

- Installation : "Démarrage" ci-dessus (Docker Desktop requis ; fonctionne
  sans accès internet après la première extraction des images).
- Mise à jour du backend : `docker compose build app && docker compose up -d app`
  (`restart: unless-stopped` + healthcheck ; le JAR reconstruit le static frontend
  quand il sera intégré sous `backend/src/main/resources/static`).
- Packet frontend Angular : pas encore intégré — lors de l'intégration du front,
  `ng build --output-path ../backend/src/main/resources/static` puis rebuild.

## Limites définies (Steps 30/36)

- Uploads : `UPLOAD_MAX_FILE_SIZE=10MB` / `UPLOAD_MAX_REQUEST_SIZE=50MB` (env).
- Sessions : 30 min (expiry), cookie `SameSite=Lax`.
- Mots de passe : BCrypt. Erreurs API sans stack trace.
- Logs applicatifs : `STORAGE_ROOT/logs/application.log` (volume, hors conteneur).

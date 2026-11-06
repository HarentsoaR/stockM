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

## Limites définies (Step 30)

- Uploads : `UPLOAD_MAX_FILE_SIZE=10MB` / `UPLOAD_MAX_REQUEST_SIZE=50MB` (env).
- Sessions : 30 min (expiry), cookie `SameSite=Lax`.
- Mots de passe : BCrypt. Erreurs API sans stack trace.
- Logs applicatifs : `STORAGE_ROOT/logs/application.log` (volume, hors conteneur).

# Clothes Management — Docker (step by step)

Tout est conteneurisé : `postgres` (DB) + `app` (Angular SPA + Spring Boot API sur le même port **8080**), et optionnellement `elasticsearch` (recherche indexée, activé par le profil Compose `elasticsearch`). Aucune installation de Node/Java/Maven sur la machine cible n'est requise : le frontend et le backend sont compilés **dans le build Docker** à partir d'un clone propre du dépôt.

> **Aucun port PostgreSQL exposé au LAN** : la DB écoute uniquement sur `127.0.0.1:5432` (compose). Elasticsearch aussi (`127.0.0.1:9200`). Seul `8080` (app) est ouvert au réseau local.

---

## 1. Prérequis

| Prérequis | Vérification | Rôle |
|-----------|--------------|------|
| Docker Desktop (≥ 24) ou Docker Engine | `docker --version` + `docker info` | Construire et lancer les images |
| Docker Compose v2 (≥ 2.20) | `docker compose version` (le plugin, pas `docker-compose` v1) | Orchestration DB + app + recherche |
| ~4 GB libres sur le volume Docker | — | Images `postgres:18-alpine`, `node:22-alpine`, `maven`, `eclipse-temurin:21-jre`, `elasticsearch` |
| (~2 GB pour le premier build) | `docker system df` | Cache des couches npm/Maven |

> Sur Windows : Docker Desktop doit être **démarré** (`Docker Desktop.exe`), puis attendre `docker info` OK. Sinon `ncpipe` error → démarrez Docker Desktop et réessayez.

Pas besoin de : Node, npm, Angular CLI, Java, Maven, PostgreSQL natif, `ng serve`, ni d'ouvrir `.env` hors du template.

---

## 2. Variables d'environnement (paramètres nécessaires)

Fichier : `deployment/.env` (git-ignoré, déjà dans `.gitignore`). Template : `deployment/config/.env.example`.

```bash
# depuis la racine du repo
cp deployment/config/.env.example deployment/.env
# ou depuis deployment/
cp config/.env.example .env
```

| Variable | Défaut | Obligatoire ? | Explication |
|----------|--------|---------------|-------------|
| `POSTGRES_DB` | `clothes_management` | recommandé | Nom de la base (créée au premier boot) |
| `POSTGRES_USER` | `store_app` | recommandé | Utilisateur applicatif (owner) |
| `POSTGRES_PASSWORD` | — (template : `change-me-strong-password`) | **oui** | Mot de passe DB. `?? : si absent Compose refuse de démarrer` — jamais commité |
| `STORE_TIMEZONE` | `UTC` | optionnel | Fuseau boutique (`Europe/Paris`, `Africa/Abidjan` …). Utilisé pour dashboard + affichage |
| `APP_PORT` | `8080` | optionnel | Port publié sur l'hôte (`${APP_PORT:-8080}:8080`) |
| `APP_CORS_ALLOWED_ORIGINS` | `http://localhost:4200` | optionnel | Pour `ng serve` (dev proxy). En prod même origine → inutile |
| `UPLOAD_MAX_FILE_SIZE` | `10MB` | optionnel | Limite Spring (paramètre réel Phase 5, image capped côté app à 5 Mo) |
| `UPLOAD_MAX_REQUEST_SIZE` | `50MB` | optionnel | Limite requête multipart |
| `ADMIN_BOOTSTRAP_USERNAME` | `admin` | optionnel | Nom du **premier** admin (table `users` vide) |
| `ADMIN_BOOTSTRAP_PASSWORD` | — (template : `change-me-admin-password`) | **oui au premier lancement** | Mot de passe du premier admin. **Ignoré ensuite** (l'app refuse de le réutiliser). Changer après connexion (`PUT /users/me/password`) |
| `SEARCH_BACKEND` | `elasticsearch` dans le template, `lucene` si absent | optionnel | Backend Hibernate Search : `elasticsearch` (service dédié, profil Compose) ou `lucene` (index embarqué, aucun conteneur en plus) |
| `COMPOSE_PROFILES` | `elasticsearch` dans le template | optionnel | Active le profil Compose qui démarre `clothes-management-search`. À vider/commenter pour le mode `lucene` |
| `SEARCH_ES_HOSTS` | `elasticsearch:9200` | si ES | Adresse Elasticsearch au format `host:port`, **sans `http://`** |
| `SEARCH_ES_VERSION` | `9` | si ES | Version majeure du serveur Elasticsearch |
| `SEARCH_REINDEX_ON_STARTUP` | `true` | optionnel | Réindexation complète (best-effort) au démarrage ; en cas d'échec les recherches retombent sur SQL `LIKE` |
| `SEARCH_INDEX_DIR` | `/storage/search-index` | mode Lucene | Dossier de l'index Lucene embarqué (persisté dans le volume `app_storage`) |

### Recherche : Lucene ou Elasticsearch

- **Elasticsearch (défaut du template)** : `SEARCH_BACKEND=elasticsearch` + `COMPOSE_PROFILES=elasticsearch`. `docker compose up -d` démarre `postgres`, `elasticsearch` puis `app` (qui attend qu'ES soit healthy). Données indexées persistées dans le volume `search_data`.
- **Lucene embarqué (zéro service en plus)** : dans `deployment/.env`, mettre `SEARCH_BACKEND=lucene` et `COMPOSE_PROFILES=` (vide). `docker compose up -d --build` ne démarre que `postgres` + `app` ; l'index vit dans `/storage/search-index` (volume `app_storage`). Les deux modes partagent le même mapping et le même code de recherche, et retombent automatiquement sur une recherche SQL si l'index est indisponible.

### Secrets — ce qu'il NE faut PAS committer
`deployment/.env` est git-ignoré. Ne mettez jamais les valeurs réelles dans le repo. Pour vérifier : `git status --ignored` puis `git check-ignore -v deployment/.env`.

### Rotation des secrets (déjà documentée dans `deployment/README.md`)
- **DB** : `docker exec clothes-management-db psql -U store_app -d clothes_management -c "ALTER USER store_app WITH PASSWORD '<nouveau>';"` puis maj `POSTGRES_PASSWORD` dans `deployment/.env` + `docker compose up -d app`.
- **Admin initial** : `ADMIN_BOOTSTRAP_PASSWORD` ne sert qu'à créer le premier admin (table vide). Après création, toute rotation passe par l'API (`PATCH /users/{id}/password` ADMIN ou `PUT /users/me/password` — audité dans `audit_log`).

---

## 3. Architecture Docker (ce que fait le build)

```
.[Dockerfile] (contexte = racine du repo)
  stage frontend-build  (node:22-alpine)  → npm ci + npm run build (Angular production)
      └─ dist/frontend/browser/  (index.html + assets hashés)
  stage backend-build   (maven:3.9-eclipse-temurin-21)  → COPY browser/ → src/main/resources/static/ + mvn package
      └─ app.jar  (Spring Boot + SPA)
  stage runtime         (eclipse-temurin:21-jre, non-root "spring")
      └─ /app/app.jar   (8080)

deployment/docker-compose.yml
  postgres        (postgres:18-alpine, healthcheck, volume postgres_data, 127.0.0.1:5432)
  elasticsearch   (elasticsearch:9.4.10, profil "elasticsearch", healthcheck, volume search_data, 127.0.0.1:9200)
  app             (build: context: .., dockerfile: Dockerfile)
                  depends_on: postgres (healthy) + elasticsearch (healthy, required: false)
                  ports: ${APP_PORT:-8080}:8080
                  volumes: app_storage:/storage  (volume nommé, PAS un bind mount)
```

Le build ne dépend de rien sur la machine hôte : un `git clone` vierge + Docker Desktop suffit (`frontend/dist`, `backend/target` et `node_modules` sont ignorés par `.dockerignore`).

**Pourquoi `app_storage` en volume nommé (et pas `../storage` en bind mount) ?**
Le projet vit sur `F:` — Docker Desktop ne partage pas toujours ce lecteur (erreur `mkdir /run/desktop/mnt/host/f: file exists`). Le volume nommé fonctionne sur **tous** les lecteurs, reste **hors JAR** (images, reçus, logs, backups) et est sauvegardé/restauré via `docker cp` (voir §7). Si vous préférez le dossier hôte, décommentez `- ../storage:/storage` dans `docker-compose.yml` (ne fonctionne que si `F:` est partagé dans Docker Desktop → Settings → Resources → File Sharing).
```

**Pourquoi un seul conteneur `app` ?** Le besoin "un PC principal + plusieurs PC clients en LAN" (`clothes-management-spec.md` §3) impose 1 port, 1 origine — pas de CORS en prod, pas de serveur Node. Angular est un build **statique** servi par Tomcat (Embedded) ; `WebConfig` fait le fallback SPA (`/history/123` → `index.html`) et le cache (assets hashés immuables 1 an, `index.html` jamais en cache).

---

## 4. Premier lancement (step by step)

```bash
# 0. Vérifiez Docker (Windows : Docker Desktop doit tourner)
docker info
docker compose version

# 1. Copiez et éditez les secrets (une seule fois)
cp deployment/config/.env.example deployment/.env
nano deployment/.env    # ou notepad deployment\.env

# 2. Construisez les images (premier build ~3–6 min)
docker compose --project-directory deployment build
# ou, depuis deployment/ :
docker compose build

# 3. Démarrez tout
docker compose --project-directory deployment up -d

# 4. Suivez les logs (migrations Flyway V1..V4, boot admin)
docker compose --project-directory deployment logs -f app
# Attendu : "Started ClothesManagementApplication" + "Bootstrap: first administrator 'admin' created"
# Ctrl+C pour quitter les logs (ne tue pas les conteneurs)

# 5. Testez
curl -i http://localhost:8080/api/v1/auth/csrf    # → 200 + Set-Cookie XSRF-TOKEN
curl -i http://localhost:8080/                   # → 200 HTML Angular (index.html)
curl -i http://localhost:8080/history            # → 200 HTML (fallback SPA)

# 6. Connectez-vous dans le navigateur
#    http://localhost:8080   (ou http://<ip-du-PC-principal>:8080 depuis un autre PC du LAN)
#    → Compte bootstrap : ADMIN_BOOTSTRAP_USERNAME / ADMIN_BOOTSTRAP_PASSWORD
#    Changez immédiatement le mot de passe (Mon compte → Changer le mot de passe).

# 7. Lancez la suite (fournisseurs, entrées, ventes…)
#    Dashboard (ADMIN/MANAGER), POS, Inventaire, Historique, etc.
```

Accès LAN : depuis un autre PC du réseau, `http://192.168.1.100:8080` (IP locale du PC principal — `ipconfig` / `hostname -I`). Pensez au pare-feu Windows : autorisez **uniquement** le port 8080 depuis le réseau local.

---

## 5. Commandes quotidiennes

| Action | Commande |
|--------|----------|
| Voir l'état | `docker compose ps` |
| Logs backend (tail) | `docker compose logs --tail=100 app` |
| Logs en direct | `docker compose logs -f app` |
| Rebuild **incrémental** après un `git pull` / modif de code | `docker compose build app && docker compose up -d app` |
| Rebuild **complet** (cache corrompu, doute) | `docker compose build --no-cache app && docker compose up -d app` |
| Arrêter (data gardée) | `docker compose down` |
| Arrêter + **effacer la DB** (`postgres_data`) | `docker compose down --volumes` |
| Redémarrer l'app seule | `docker compose restart app` |
| Shell dans l'app | `docker compose exec app bash` (JRE image : `sh` pour `bash` absent) |
| Shell dans la DB | `docker compose exec postgres psql -U store_app -d clothes_management` |
| Vérifier les migrations | `docker exec clothes-management-db psql -U store_app -d clothes_management -c "SELECT version,description,success FROM flyway_schema_history ORDER BY installed_rank;"` |

Toutes ces commandes se lancent depuis `deployment/` (ou avec `--project-directory deployment`). Les scripts ci-dessous font déjà ça :

- `deployment/scripts/start.sh` / `start.bat`
- `deployment/scripts/stop.sh` / `stop.bat`
- `deployment/scripts/rebuild.sh` / `rebuild.bat`
- `deployment/scripts/backup.sh`

---

## 6. Rebuild ciblé

### Rebuild ciblé — frontend seul ?
```bash
# Le frontend n'est PAS un conteneur séparé et aucun Node n'est requis sur l'hôte :
# le stage node:22-alpine du Dockerfile le reconstruit à chaque build d'image.
docker compose build app && docker compose up -d app
```

**Dev local sans Docker (itération rapide)** : `npm --prefix frontend run start` → `http://localhost:4200` (proxy `/api` → `localhost:8080`). Le back tourne en Docker (`docker compose up -d postgres` suffit, `docker compose up app` pour tout). Voir `frontend/proxy.conf.json`.

### Rebuild backend seul
```bash
# idem ci-dessus ; `--no-cache` si le cache Maven semble figé
docker compose build --no-cache app && docker compose up -d app
docker compose logs --tail=30 app
```

### Rebuild DB seul
```bash
# Pas d'image custom — `postgres:18-alpine`. Pull forcé :
docker compose pull postgres
docker compose up -d postgres
```

---

## 7. Sauvegarde & restauration (Step 35)

Le volume `postgres_data` est **insuffisant** (pas de copie hors machine). La procédure complète (dump + snapshot storage) est déjà scriptée :

```bash
# Dump DB + snapshot du volume app_storage → deployment/backups/db-<stamp>.sql.gz, storage-<stamp>.tar.gz
# (créé automatiquement dans deployment/backups/ du repo)
./scripts/backup.sh
# Copiez deployment/backups/ + deployment/.env sur un disque externe / autre appareil
```

**Restaurer sur une machine fraîche :**

```bash
# 0. Copier deployment/.env + le dump + le tar sur la cible, puis :
# 1. Démarrer seulement la DB
docker compose up -d postgres
sleep 5
# 2. Restaurer le dump DANS la base vivante
gunzip -c deployment/backups/db-<stamp>.sql.gz | docker exec -i clothes-management-db psql -U store_app -d clothes_management
# 3. Restaurer app_storage (images, reçus) DANS le conteneur
docker run --rm -v deployment_app_storage:/dst -v "$PWD/deployment/backups:/src" alpine sh -c "cd /dst && tar -xzf /src/storage-<stamp>.tar.gz"
# 4. Démarrer l'app
docker compose up -d app
# 6. Vérifiez : Flyway "schema up to date", login, inventaire, une vente PDF
```

> **Un backup n'est jamais fiable avant un restore testé sur une base séparée.** Testez sur une 2e base (`POSTGRES_DB=clothes_management_restore`) avant de le déclarer "OK" (Phase 14).

---

## 8. Variables de configuration (ce que l'app lit au runtime)

L'app lit **tout** depuis l'environnement (aucun secret dans le JAR) :

| Variable | Défaut (code) | Compose | Notes |
|----------|---------------|---------|-------|
| `DB_HOST` / `DB_PORT` / `DB_NAME` | `localhost` / `5432` / `clothes_management` | `postgres` en tâche tâche | Compose injecte déjà ça |
| `DB_USERNAME` / `DB_PASSWORD` | `store_app` / `store_app` | depuis `.env` | JAMIS laisser le défaut en prod |
| `APP_PORT` | `8080` | `8080` | Port interne du conteneur (toujours 8080) |
| `STORAGE_ROOT` | `./storage` | `/storage` | Volume monté depuis `../storage` |
| `STORE_TIMEZONE` | `UTC` | `${STORE_TIMEZONE:-UTC}` | Dashboard / dates affichées |
| `SPRING_PROFILES_ACTIVE` | — | `local` | `application-local.yml` |
| `ADMIN_BOOTSTRAP_*` | — | depuis `.env` | Voir §2 |

---

## 9. Dépannage

| Symptôme | Cause probable | Correction |
|----------|----------------|------------|
| `daemon is not running` / `npipe` | Docker Desktop fermé | Lancez Docker Desktop, attendez `docker info` OK |
| `port is already allocated` (8080) | Un autre service utilise 8080 | `APP_PORT=8081` dans `deployment/.env` + `docker compose up -d` |
| `POSTGRES_PASSWORD: ... not set` | `deployment/.env` incomplet | `cp config/.env.example .env` + éditez |
| `ADMIN_BOOTSTRAP_PASSWORD ... not set` | Premier lancement sans secret | Remplissez `ADMIN_BOOTSTRAP_PASSWORD` (≥ 10 car.) |
| `Flyway … schema mismatch` | Volume DB ancien non migré | `docker compose down --volumes` (efface la DB) puis `up -d` |
| `GET /` renvoie du JSON `UNAUTHENTICATED` | Security `permitAll` trop restrictif (regression) | Vérifiez `SecurityConfig` (RegexRequestMatcher GET non-`/api/`) |
| Page Angular blanche malgré restarts | `index.html` en cache navigateur | Hard refresh `Ctrl+Shift+R`, ou vérifier `Cache-Control: no-cache` sur `/index.html` |
| `images 404` après rebuild | Ancien `static/` encodé dans le JAR | Toujours rebuild `app` après modif frontend (ne pas juste `docker compose restart`) |
| Uploads/`STORAGE_ROOT` erreurs | Volume `../storage` non inscriptible | `docker compose exec app ls -ld /storage` + `chmod` sur l'hôte |
| Backup `pg_dump` échoue | `clothes-management-db` non démarré | `docker compose up -d postgres` avant `scripts/backup.sh` |

---

## 10. Checklist avant livraison LAN

1. `docker compose ps` → `postgres` + `app` healthy (et `elasticsearch` healthy si profil activé)
2. `curl http://localhost:8080/` → HTML Angular + `curl http://localhost:8080/api/v1/auth/csrf` → 200
3. Login admin → créer 1 catégorie, 1 produit + variante, 1 entrée de stock, 1 vente → reçu A6 téléchargeable
4. `docker compose down` puis `up -d` → DB persistée, images intactes, sessions perdues (attendu)
5. `deployment/scripts/backup.sh` → test restore sur 2e base OK
6. Pare-feu Windows : **8080 ouvert depuis le LAN uniquement**, PostgreSQL jamais ouvert
7. Changez `ADMIN_BOOTSTRAP_PASSWORD` et `POSTGRES_PASSWORD` par défaut

---

> Pour tout le reste (sécurité, perf, restauration), voir :
> `deployment/README.md` (rotation credentials), `backend-planning.md` Phases 12–15,
> `frontend-planning.md` Phase 13 (packaging SPA).

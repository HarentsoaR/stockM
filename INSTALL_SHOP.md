# Installation sur le poste du magasin — sans Docker

Ce guide installe **Clothes Management** sur le PC principal du magasin (Windows) sans Docker Desktop.
Tout est gratuit et open source : JDK 21, Node.js, PostgreSQL, Spring Boot, Angular.

> Le PC n'est pas allumé en permanence et n'a pas d'IP fixe. Le guide prévoit donc le démarrage automatique au boot et la gestion d'une IP dynamique pour le LAN.

---

## Sommaire

1. [Prérequis logiciels](#1-prérequis-logiciels)
2. [Récupérer le projet](#2-récupérer-le-projet)
3. [Configurer les variables d'environnement](#3-configurer-les-variables-denvironnement)
4. [Installer et configurer PostgreSQL](#4-installer-et-configurer-postgresql)
5. [Builder le frontend Angular (une seule fois)](#5-builder-le-frontend-angular-une-seule-fois)
6. [Builder le backend Spring Boot](#6-builder-le-backend-spring-boot)
7. [Préparer le stockage des photos](#7-préparer-le-stockage-des-photos)
8. [Lancer l'application](#8-lancer-lapplication)
9. [Accès depuis les autres PC du magasin (LAN, IP dynamique)](#9-accès-depuis-les-autres-pc-du-magasin-lan-ip-dynamique)
10. [Démarrage automatique au allumage du PC](#10-démarrage-automatique-au-allumage-du-pc)
11. [Sauvegarde automatique (base + photos)](#11-sauvegarde-automatique-base--photos)
12. [Checklist avant le Jour J](#12-checklist-avant-le-jour-j)

---

## 1. Prérequis logiciels

Sur le PC du magasin, installer (tous gratuits / open source) :

| Logiciel | Version conseillée | Rôle |
|----------|-------------------|------|
| **JDK 21** | Eclipse Temurin 21 ou Microsoft Build of OpenJDK 21 | Faire tourner Spring Boot |
| **Node.js** | LTS (inclut npm) | Builder Angular une fois |
| **PostgreSQL** | 16 ou 18 (installateur Windows officiel) | Base de données |
| **Git** | Dernière version | Récupérer le projet |
| **Espace disque** | ~2 Go libres | Application + stockage photos |

Vérifier les installations :
```powershell
java -version
node --version
npm --version
psql --version
git --version
```

---

## 2. Récupérer le projet

Depuis une invite de commandes (PowerShell ou cmd) sur le PC du magasin :

```powershell
# Créer le dossier d'installation
mkdir C:\stockM
cd C:\stockM

# Cloner le dépôt (remplacer par l'URL de ton dépôt Git après création)
git clone <URL_DU_DEPOT> .

# Se placer sur la bonne branche
git checkout main
```

Si tu n'as pas encore de dépôt distant, voir la section **"Mettre le projet sur Git (script)"** plus bas.

---

## 3. Configurer les variables d'environnement (Windows)

L'installation native ne passe **pas par Docker** : `java -jar target\clothes-management.jar` ne lit pas `deployment/.env` (ce fichier sert uniquement à Docker Compose). Les variables se définissent dans Windows avec `setx /M` (invite de commandes **Administrateur**) ou dans le script de démarrage (§10).

Ouvrir une invite **Administrateur** et exécuter :

```bat
setx DB_HOST 127.0.0.1 /M
setx DB_PORT 5432 /M
setx DB_NAME clothes_management /M
setx DB_USERNAME store_app /M
setx DB_PASSWORD "un-mot-de-passe-fort-ici" /M
setx STORAGE_ROOT "C:\stockM\storage" /M
setx APP_PORT 8080 /M
setx STORE_TIMEZONE UTC /M
setx UPLOAD_MAX_FILE_SIZE 10MB /M
setx UPLOAD_MAX_REQUEST_SIZE 50MB /M
setx ADMIN_BOOTSTRAP_USERNAME admin /M
setx ADMIN_BOOTSTRAP_PASSWORD "un-autre-mot-de-passe-fort" /M

REM Recherche intégrée : Lucene embarqué dans le JAR (aucun service externe)
setx SEARCH_BACKEND lucene /M
setx SEARCH_INDEX_DIR "C:\stockM\storage\search-index" /M
setx SEARCH_REINDEX_ON_STARTUP true /M
```

> Fermer puis rouvrir l'invite après les `setx` : les variables système ne sont visibles que par les nouveaux processus.

### Recherche intégrée (Lucene)

Sur le poste du magasin, **il n'y a aucun conteneur Lucene ni Elasticsearch à lancer** : Lucene est une bibliothèque Java embarquée dans le JAR (Hibernate Search). L'index est simplement un dossier sur le disque : `C:\stockM\storage\search-index`.

- `SEARCH_BACKEND=lucene` est le mode de l'installation native (et le défaut du code si la variable est absente).
- Au démarrage, l'application réindexe les données dans ce dossier puis le met à jour automatiquement.
- Les recherches (produits, variantes, inventaire, ventes, journal d'audit) fonctionnent sans réseau ni service externe ; en cas d'index momentanément indisponible, elles retombent automatiquement sur une recherche SQL.
- Ne pas définir `SEARCH_BACKEND=elasticsearch` sur cette installation sans serveur Elasticsearch.

---

## 4. Installer et configurer PostgreSQL

1. Installer PostgreSQL (l'assistant Windows). Noter le mot de passe du super-utilisateur `postgres`.
2. Lors de l'installation, laisser le port par défaut `5432`.
3. Ouvrir **pgAdmin** ou l'invite SQL de PostgreSQL et exécuter :

```sql
CREATE DATABASE clothes_management;
CREATE USER store_app WITH PASSWORD 'un-mot-de-passe-fort-ici';
GRANT ALL PRIVILEGES ON DATABASE clothes_management TO store_app;
```

4. Vérifier que PostgreSQL écoute uniquement en local (`127.0.0.1`) : dans `postgresql.conf`, s'assurer que `listen_addresses = 'localhost'`. Ainsi la base n'est **jamais** accessible depuis les autres PC du magasin.

---

## 5. Builder le frontend Angular (une seule fois)

Le frontend est buildé une fois, puis ses fichiers statiques sont embarqués dans le JAR Spring Boot.

```powershell
cd C:\stockM\frontend
npm ci
npm run build
```

Le résultat se trouve dans `C:\stockM\frontend\dist\frontend\browser\`.

Copier ce contenu dans les ressources statiques du backend :

```powershell
# Depuis la racine du projet
robocopy frontend\dist\frontend\browser backend\src\main\resources\static\ /E /IT
```

> Cette étape est à refaire uniquement quand tu modifies le frontend.

---

## 6. Builder le backend Spring Boot

```powershell
cd C:\stockM\backend
mvn -B -ntp clean package -DskipTests
```

Le JAR se génère ici : `C:\stockM\backend\target\clothes-management.jar`.

Au premier démarrage, **Flyway** applique automatiquement les migrations SQL (V1 à V6) pour créer les tables.

---

## 7. Préparer le stockage des photos

Les photos sont stockées **hors du JAR** pour survivre aux mises à jour.

```powershell
mkdir C:\stockM\storage\images\stock
mkdir C:\stockM\storage\tickets
mkdir C:\stockM\storage\receipts
mkdir C:\stockM\storage\backups
mkdir C:\stockM\storage\logs
mkdir C:\stockM\storage\search-index
```

Le chemin est piloté par `STORAGE_ROOT` (variable Windows définie au §3, ici `C:\stockM\storage`). L'index de recherche Lucene est conservé dans `C:\stockM\storage\search-index` et survit aux mises à jour du JAR.

---

## 8. Lancer l'application

Les variables étant définies au §3, ouvrir une nouvelle invite de commandes (ou rouvrir celle déjà ouverte) et lancer :

```powershell
cd C:\stockM\backend
java -jar target\clothes-management.jar
```

> Si les variables n'ont pas encore été définies, exécuter d'abord le bloc `setx` du §3 (invite Administrateur), puis relancer l'application.
>
> Au démarrage avec Lucene, le journal doit afficher l'indexation de la recherche (`Search index refreshed...`) sans aucune erreur Elasticsearch ; le dossier `C:\stockM\storage\search-index` est créé/utilisé localement.

Attendre le message `Started ClothesManagementApplication`. Puis ouvrir :

```
http://localhost:8080
```

Connexion première fois : `admin` / le mot de passe défini dans `ADMIN_BOOTSTRAP_PASSWORD`.

---

## 9. Accès depuis les autres PC du magasin (LAN, IP dynamique)

Le PC n'a pas d'IP fixe. À chaque allumage, son IP locale peut changer.

### Connaître l'IP actuelle

Sur le PC principal, ouvrir une invite et taper :

```powershell
ipconfig
```

Repérer l'**IPv4** (ex. `192.168.1.45`). Les autres PC du magasin accèdent alors à :

```
http://192.168.1.45:8080
```

### Pare-feu Windows

Autoriser le port `8080` entrant (réseau privé uniquement) :

```powershell
# En PowerShell Administrateur
New-NetFirewallRule -DisplayName "Clothes Management 8080" -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow -Profile Private
```

### Conseil pour stabiliser l'IP

Si le routeur du magasin le permet, configurer une **réservation DHCP** (IP fixe liée à l'adresse MAC du PC principal) dans l'interface d'administration du routeur. Cela évite que l'IP change d'un jour à l'autre.

---

## 10. Démarrage automatique au allumage du PC

Le PC s'éteint chaque soir. Il faut que l'application se relance toute seule le matin.

### Option A — Dossier Démarrage de Windows (simple, sans logiciel supplémentaire)

1. Appuyer sur `Win + R`, taper `shell:startup`, valider.
2. Créer un fichier `C:\Users\<TON_UTILISATEUR>\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\start-clothes.bat` :

```bat
@echo off
setlocal
set DB_HOST=127.0.0.1
set DB_PORT=5432
set DB_NAME=clothes_management
set DB_USERNAME=store_app
set DB_PASSWORD=un-mot-de-passe-fort-ici
set STORAGE_ROOT=C:\stockM\storage
set APP_PORT=8080
set STORE_TIMEZONE=UTC
set UPLOAD_MAX_FILE_SIZE=10MB
set UPLOAD_MAX_REQUEST_SIZE=50MB
set ADMIN_BOOTSTRAP_USERNAME=admin
set ADMIN_BOOTSTRAP_PASSWORD=un-autre-mot-de-passe-fort
set SEARCH_BACKEND=lucene
set SEARCH_INDEX_DIR=C:\stockM\storage\search-index
set SEARCH_REINDEX_ON_STARTUP=true

cd /d "C:\stockM\backend"
start "" java -jar target\clothes-management.jar
```

3. Au prochain allumage, le JAR se lance automatiquement après ouverture de session.

### Option B — NSSM (service Windows, plus robuste)

Installer [NSSM](https://nssm.cc/) (gratuit, open source), puis créer un service qui lance `java -jar C:\stockM\backend\target\clothes-management.jar` avec les variables d'environnement du §3 (dont `SEARCH_BACKEND=lucene` et `SEARCH_INDEX_DIR=C:\stockM\storage\search-index`). Le service démarre avec Windows, même avant qu'une session ne soit ouverte.

---

## 11. Sauvegarde automatique (base + photos)

Une sauvegarde sur la même machine n'est pas une sauvegarde. Prévoir :

1. **Base de données** : dump quotidien avec `pg_dump`.
2. **Photos** : copie du dossier `C:\stockM\storage\images\stock`.
3. **Destination externe** : disque USB, NAS, ou dossier réseau d'un autre PC.

### Script de sauvegarde (exemple)

Créer `C:\stockM\deployment\scripts\backup-shop.bat` :

```bat
@echo off
setlocal

:: Configuration
set DB_NAME=clothes_management
set DB_USER=store_app
set DB_PASS=un-mot-de-passe-fort-ici
set BACKUP_ROOT=C:\stockM\storage\backups
set IMAGES_SRC=C:\stockM\storage\images\stock
set IMAGES_DST=C:\stockM\storage\backups\images
set KEEP_DAYS=14

:: Date du jour
for /f "tokens=2 delims==" %%a in ('wmic os get localdatetime /format:value') do set "NOW=%%a"
set "STAMP=%NOW:~0,4%%NOW:~4,2%%NOW:~6,2%_%NOW:~8,2%%NOW:~10,2%%NOW:~12,2%"

:: Dump base de données
set "PGPASSWORD=%DB_PASS%"
"%ProgramFiles%\PostgreSQL\16\bin\pg_dump.exe" -U %DB_USER% -d %DB_NAME% > "%BACKUP_ROOT%\db-%STAMP%.sql"

:: Copie des photos
robocopy "%IMAGES_SRC%" "%IMAGES_DST%\%STAMP%" /E /IT /NFL /NDL /NP

:: Nettoyage vieux dumps (plus de 14 jours)
forfiles /p "%BACKUP_ROOT%" /m db-*.sql /d -%KEEP_DAYS% /c "cmd /c del @path"

echo Sauvegarde terminee : %STAMP%
```

### Planification (Planificateur de tâches Windows)

1. Ouvrir le **Planificateur de tâches**.
2. Créer une tâche simple, déclenchée tous les jours à une heure où le PC est allumé (ex. 12h00).
3. Action : lancer `C:\stockM\deployment\scripts\backup-shop.bat`.
4. Condition : n'exécuter que si le PC est sur secteur (optionnel pour un PC fixe).

> Copier régulièrement le dossier `C:\stockM\storage\backups` vers un support externe (disque USB, NAS). Tester une restauration avant le Jour J.

---

## 12. Checklist avant le Jour J

- [ ] JDK 21, Node.js, PostgreSQL, Git installés sur le PC du magasin
- [ ] Variables d'environnement Windows configurées avec mots de passe forts (§3), dont `SEARCH_BACKEND=lucene` et `SEARCH_INDEX_DIR=C:\stockM\storage\search-index`
- [ ] PostgreSQL : base `clothes_management` + utilisateur `store_app` créés
- [ ] Angular buildé (`npm run build`) et copié dans `backend/src/main/resources/static/`
- [ ] `mvn package` réussit, JAR généré dans `backend/target/`
- [ ] Dossiers `storage/images/stock`, `tickets`, `receipts`, `backups`, `logs`, `search-index` créés
- [ ] Premier lancement : `http://localhost:8080` affiche l'écran de connexion
- [ ] Connexion admin OK, création d'un produit possible
- [ ] Recherche (produits, ventes, audit) fonctionne via Lucene embarqué et `storage\search-index` contient l'index (aucun Docker/Elasticsearch)
- [ ] Upload d'une photo : fichier écrit dans `storage\images\stock\`, image affichée
- [ ] Accès depuis un autre PC du magasin via `http://<ip-du-pc-principal>:8080`
- [ ] Pare-feu : port 8080 ouvert (réseau privé)
- [ ] Démarrage automatique testé (redémarrer le PC, vérifier que l'app revient)
- [ ] Sauvegarde automatique configurée et testée (pg_dump + copie photos)
- [ ] Restauration d'un backup testée avec succès

---

## Mettre le projet sur Git (script)

Un script PowerShell est fourni à `scripts/push-git.ps1` pour initialiser le dépôt local, commettre l'avancement et pousser vers un dépôt distant (GitHub, GitLab, Gitea, etc.).

```powershell
# Depuis C:\stockM
.\scripts\push-git.ps1
```

Le script demande l'URL du dépôt distant et pousse la branche `main`.

---

## Mise à jour ultérieure

Quand tu modifies le code :

```powershell
cd C:\stockM\frontend
npm run build
robocopy frontend\dist\frontend\browser backend\src\main\resources\static\ /E /IT

cd C:\stockM\backend
mvn -B -ntp package -DskipTests

# Arrêter l'ancienne instance Java, puis relancer
java -jar target\clothes-management.jar
```

Les photos déjà stockées sous `C:\stockM\storage\images\stock` sont conservées. L'index de recherche `C:\stockM\storage\search-index` est conservé lui aussi (et reconstruit automatiquement au besoin via `SEARCH_REINDEX_ON_STARTUP=true`).

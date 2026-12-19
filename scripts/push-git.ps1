# =============================================================================
# push-git.ps1
#
# Initialise le dépôt local (si besoin), commite l'avancement actuel et pousse
# vers un dépôt distant (GitHub, GitLab, Gitea, etc.).
#
# Utilisation (depuis C:\stockM, PowerShell) :
#   .\scripts\push-git.ps1
#
# Prérequis : Git installé et configuré (nom + email).
# =============================================================================
$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path "."
Write-Host "=== push-git.ps1 — dépôt : $repoRoot ===" -ForegroundColor Cyan

# --- 1. Vérifier que Git est installé ---
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host "ERREUR : Git n'est pas installé ou introuvable dans le PATH." -ForegroundColor Red
    exit 1
}

# --- 2. S'assurer que le dépôt est initialisé ---
if (-not (Test-Path ".git")) {
    Write-Host "Initialisation du dépôt Git local..." -ForegroundColor Yellow
    git init
    git branch -M main
    Write-Host "Dépôt local initialisé (branche main)." -ForegroundColor Green
} else {
    Write-Host "Dépôt Git déjà présent." -ForegroundColor Green
}

# --- 3. Configurer l'utilisateur Git si absent ---
$userName = git config user.name
$userEmail = git config user.email
if ([string]::IsNullOrWhiteSpace($userName) -or [string]::IsNullOrWhiteSpace($userEmail)) {
    Write-Host "Git n'est pas configuré (nom/email manquant)." -ForegroundColor Yellow
    $userName = Read-Host "Entrez votre nom (ex. Jean Dupont)"
    $userEmail = Read-Host "Entrez votre email (ex. jean@example.com)"
    git config user.name "$userName"
    git config user.email "$userEmail"
    Write-Host "Configuration Git enregistrée." -ForegroundColor Green
}

# --- 4. Afficher l'état avant commit ---
Write-Host "`n=== État actuel du dépôt ===" -ForegroundColor Cyan
git status --short

$untracked = (git ls-files --others --exclude-standard | Measure-Object).Count
$modified  = (git ls-files --modified | Measure-Object).Count
$staged    = (git diff --cached --name-only | Measure-Object).Count

Write-Host "Fichiers non suivis : $untracked | Modifiés : $modifiés | En attente : $staged" -ForegroundColor Gray

if (($untracked + $modified + $staged) -eq 0) {
    Write-Host "Aucun changement à commettre." -ForegroundColor Yellow
    exit 0
}

# --- 5. Demander un message de commit ---
$defaultMsg = "chore: avancement du $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
$commitMsg = Read-Host "Message de commit (laisser vide pour '$defaultMsg')"
if ([string]::IsNullOrWhiteSpace($commitMsg)) { $commitMsg = $defaultMsg }

# --- 6. Ajouter tous les fichiers (respecte .gitignore) et committer ---
Write-Host "`nAjout des fichiers et commit..." -ForegroundColor Yellow
git add .
git commit -m "$commitMsg"

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERREUR lors du commit." -ForegroundColor Red
    exit 1
}
Write-Host "Commit effectué." -ForegroundColor Green

# --- 7. Demander l'URL du dépôt distant ---
$remoteUrl = git remote get-url origin 2>$null
if (-not $remoteUrl) {
    Write-Host "`nAucun dépôt distant configuré." -ForegroundColor Yellow
    $remoteUrl = Read-Host "Entrez l'URL du dépôt distant (ex. https://github.com/ton-user/stockM.git)"
    if ([string]::IsNullOrWhiteSpace($remoteUrl)) {
        Write-Host "Aucune URL fournie. Le commit est en local uniquement." -ForegroundColor Yellow
        Write-Host "Pour pousser plus tard : git remote add origin <URL> && git push -u origin main" -ForegroundColor Gray
        exit 0
    }
    git remote add origin "$remoteUrl"
    Write-Host "Distant 'origin' ajouté." -ForegroundColor Green
} else {
    Write-Host "Distant actuel : $remoteUrl" -ForegroundColor Gray
}

# --- 8. Pousser vers la branche main ---
Write-Host "`nPush vers origin/main..." -ForegroundColor Yellow
git branch -M main
git push -u origin main

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERREUR lors du push. Vérifiez vos droits d'accès au dépôt distant." -ForegroundColor Red
    exit 1
}

Write-Host "`n=== TERMINÉ : votre avancement est sur le dépôt distant. ===" -ForegroundColor Green

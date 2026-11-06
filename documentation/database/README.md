# Database Documentation

## Créer une base vide et l'initialiser (Step 3)

### Docker Compose (recommandé)
La base est provisionnée au premier `docker compose up -d` du dossier
`deployment/` : utilisateur `store_app`, base `clothes_management`,
mot de passe depuis `deployment/.env`.

Schéma vide au démarrage → Flyway exécute automatiquement (au lancement de
l'app, dans l'ordre):
1. `V1__initial_schema.sql` — users/roles + catalogue produits (contraintes, index).
2. `V2__seed_reference_data.sql` — rôles, catégories, modèles, couleurs, tailles.
3. `V3__inventory_sales_images.sql` — Phases 5-7 : colonne `products.image_path`,
   tables `sales` + `sale_items` (snapshots figés, idempotence unique) et
   `stock_movements` (journal immuable avec `resulting_quantity`), séquence `sale_number_seq`.
4. `V4__payments_receipts_settings.sql` — Phases 8-12 : table `payments`
   (règlement lié à la vente, montant reçu + monnaie rendue, **immuable** via
   trigger), trigger d'immuabilité ajouté aussi sur `stock_movements`,
   table singleton `store_settings` (nom, coordonnées, devise, fuseau, pied de
   reçu, seuil bas-stock, plafond de remise), table `audit_log` (actions
   sensibles), index composite `ix_sales_status_created` pour le dashboard.

### Vérifier les migrations
```bash
docker exec clothes-management-db psql -U store_app -d clothes_management \
  -c "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;"
```

### Réinitialiser complètement
```bash
cd deployment
docker compose down -v    # attention: efface la base
docker compose up -d
```

## Conventions
- **IDs**: UUID natif, `DEFAULT uuidv7()` (PostgreSQL 18) — localité d'index pour les hot paths.
- **Prix**: `NUMERIC(12,2)` / `BigDecimal`, jamais de flottant (spec §7).
- **Temps**: `timestamptz`, instants UTC, affichage fuseau `STORE_TIMEZONE`.
- **Suppression**: soft (`is_active`) — jamais physique pour ce qui est référencé par des ventes.
- **Stock (Phases 5-7)**: le solde vit dans `product_variants.stock_quantity`,
  mais toute modification passe par un delta atomique (`UPDATE … WHERE stock + ? >= 0 RETURNING`)
  qui insère **dans la même transaction** une ligne dans `stock_movements`
  (type, sens, quantité, solde résultant, auteur, vente liée éventuelle). Le journal
  est immuable — se corriger se fait par un nouveau mouvement, jamais par une édition.
- **Ventes (Phases 5-7)**: `sales.status` ∈ {COMPLETED, CANCELLED} (terminal), `cinéma
  d'annulation` en un UPDATE conditionnel; `sale_items` ne contient que des snapshots
  (les remises/prices historiques ne sont pas recalculés depuis le catalogue courant).
- **Paiements (Phase 8)**: chaque vente réglée a sa ligne `payments` (méthode,
  `amount`, `amount_received`, `change_due`, référence terminal), insérée **dans la
  transaction du checkout**. Triggers `BEFORE UPDATE OR DELETE` sur `payments` ET
  `stock_movements` → les deux journaux financiers sont **append-only au niveau
  de la base** : toute correction passe par une nouvelle ligne, jamais une édition.
- **Règle de référence (cdc §2-e)**: index unique partiel sur les variants
  *vivants* (`stock_quantity > 0`) — la réutilisation n'est légale qu'à stock zéro.
- Migrations: un fichier par changement, `V<n>__<desc>.sql`, jamais éditer une migration appliquée.

## Premier administrateur
Créé au **premier démarrage de l'application** uniquement si `users` est vide
et si `ADMIN_BOOTSTRAP_PASSWORD` est défini (`.env`, hors Git). Aucun
identifiant de production n'est committé.

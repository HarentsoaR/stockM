import { ApiError } from '../models/api';

/**
 * Translates backend ApiError codes into staff-facing French messages.
 * Unknown business-error codes get their own mapping; anything unlisted falls
 * back to a neutral French wording — raw backend (English) wording never
 * reaches the UI.
 */
export function getErrorMessage(error: ApiError): string {
  switch (error.errorCode) {
    case 'UNAUTHENTICATED':
      return 'Authentification requise.';
    case 'AUTH_FAILED':
      return 'Identifiant ou mot de passe incorrect.';
    case 'ACCESS_DENIED':
      return "Vous n'avez pas la permission d'effectuer cette opération.";
    case 'VALIDATION_FAILED':
      return 'Un ou plusieurs champs sont invalides.';
    case 'BAD_REQUEST':
      return 'Requête invalide.';
    case 'RESOURCE_NOT_FOUND':
      return 'Ressource introuvable.';
    case 'CONFLICT':
      return 'Conflit avec les données existantes (doublon ou lien).';
    case 'BUSINESS_RULE_VIOLATION':
      return 'Règle métier non respectée.';
    case 'STOCK_CHANGED_WHILE_CHECKOUT':
      return 'Le stock a changé pendant la vente. Vérifiez les quantités puis réessayez.';
    case 'RECEIPT_UNAVAILABLE':
      return 'Le reçu est momentanément indisponible. Vous pouvez réessayer.';
    case 'IMAGE_TOO_LARGE':
      return "L'image dépasse la taille maximum autorisée (5 Mo).";
    case 'IMAGE_TYPE_NOT_SUPPORTED':
      return "Format d'image non supporté (JPG, PNG ou WebP uniquement).";
    case 'NETWORK_ERROR':
      return 'Le serveur est injoignable. Vérifiez la connexion au réseau local.';
    /* Backend business-error codes (English enum values on the wire). */
    case 'ALREADY_CANCELLED':
      return 'Cette vente est déjà annulée.';
    case 'CATEGORY_CODE_ALREADY_USED':
      return 'Ce code catégorie existe déjà.';
    case 'COLOR_ALREADY_USED':
      return 'Cette couleur existe déjà.';
    case 'COLOR_NOT_ALLOWED':
      return "Cette catégorie n'accepte pas de couleurs.";
    case 'DISCOUNT_LIMIT_EXCEEDED':
      return 'La remise dépasse le plafond autorisé.';
    case 'DUPLICATE_VARIANT_LINE':
      return 'Cet article figure déjà dans le panier.';
    case 'EMAIL_ALREADY_USED':
      return 'Cet email est déjà utilisé.';
    case 'INVALID_MOVEMENT_TYPE':
      return 'Type de mouvement invalide.';
    case 'LAST_ADMIN_PROTECTED':
      return 'Impossible de désactiver le dernier administrateur.';
    case 'MODEL_ALREADY_USED':
      return 'Ce modèle existe déjà.';
    case 'MODEL_CATEGORY_MISMATCH':
      return "Le modèle n'appartient pas à cette catégorie.";
    case 'PAYMENT_INSUFFICIENT':
      return 'Le montant reçu est insuffisant pour couvrir le total.';
    case 'PRICE_OVERRIDE_INVALID':
      return 'Le prix saisi dépasse le prix catalogue autorisé.';
    case 'PRODUCT_NAME_ALREADY_USED':
      return 'Ce nom de produit est déjà utilisé.';
    case 'REFERENCE_ALREADY_USED':
      return 'Cette référence existe déjà.';
    case 'SIZE_ALREADY_USED':
      return 'Cette taille existe déjà.';
    case 'STOCK_INSUFFICIENT':
      return 'Stock insuffisant pour cet article.';
    case 'USERNAME_ALREADY_USED':
      return 'Cet identifiant utilisateur existe déjà.';
    case 'VARIANT_NOT_SELLABLE':
      return "Cet article n'est plus vendable.";
    case 'VARIANT_HAS_STOCK':
      return 'Cette variante a encore du stock. Videz le stock ou archivez-la.';
    case 'VARIANT_HAS_HISTORY':
      return 'Cette variante a un historique de ventes ou de mouvements : archivez-la au lieu de la supprimer.';
    case 'INTERNAL_ERROR':
      return "Une erreur inattendue s'est produite. Réessayez.";
    default:
      // Never surface raw backend (English) wording.
      return "Cette opération n'a pas abouti. Vérifiez les données puis réessayez.";
  }
}

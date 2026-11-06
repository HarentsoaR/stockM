import { ApiError } from '../models/api';

/**
 * Translates backend ApiError codes into staff-facing French messages.
 * Falls back to the backend's own message when the code is unknown —
 * the backend already emits neutral, user-safe wording.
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
    default:
      return error.message || "Une erreur inattendue s'est produite.";
  }
}

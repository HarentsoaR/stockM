/**
 * French display labels for enum values that stay English on the wire
 * (backend contract: roles, payment methods, movement directions, audit
 * actions/entities). Never send these to the API — display only.
 */

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrateur',
  MANAGER: 'Manager',
  CASHIER: 'Caissier',
  STOCK_MANAGER: 'Responsable stock',
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return '';
  return ROLE_LABELS[role] ?? role;
}

export function paymentMethodLabel(method: string | null | undefined): string {
  if (!method) return '';
  return method === 'CASH' ? 'Espèces' : method === 'CARD' ? 'Carte' : method;
}

export function movementDirectionLabel(direction: string | null | undefined): string {
  if (!direction) return '';
  return direction === 'IN' ? 'Entrée' : direction === 'OUT' ? 'Sortie' : direction;
}

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  INITIAL_ENTRY: 'Entrée initiale',
  PURCHASE_ENTRY: 'Achat fournisseur',
  MANUAL_INCREASE: 'Augmentation',
  MANUAL_DECREASE: 'Diminution',
  SALE: 'Vente',
  CUSTOMER_RETURN: 'Retour client',
};

export function movementTypeLabel(type: string | null | undefined): string {
  if (!type) return '';
  return MOVEMENT_TYPE_LABELS[type] ?? type;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  USER_CREATED: 'Utilisateur créé',
  USER_UPDATED: 'Utilisateur modifié',
  PASSWORD_RESET: 'Mot de passe réinitialisé',
  SALE_CANCELLED: 'Vente annulée',
  SETTINGS_UPDATED: 'Paramètres modifiés',
};

export function auditActionLabel(action: string | null | undefined): string {
  if (!action) return '';
  return AUDIT_ACTION_LABELS[action] ?? action;
}

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  USER: 'Utilisateur',
  SALE: 'Vente',
  SETTINGS: 'Paramètres',
};

export function auditEntityLabel(entityType: string | null | undefined): string {
  if (!entityType) return '';
  return AUDIT_ENTITY_LABELS[entityType] ?? entityType;
}

/**
 * The backend records audit "details" in English with well-known templates;
 * translate the known ones so the journal renders fully in French. Unknown
 * future templates fall back to the raw text.
 */
export function auditDetailLabel(action: string, details: string | null | undefined): string {
  if (!details) return '';
  switch (action) {
    case 'USER_CREATED': {
      const m = /User '(.+?)' \((\w+)\) created/.exec(details);
      return m ? `Utilisateur « ${m[1]} » (${roleLabel(m[2])}) créé` : details;
    }
    case 'USER_UPDATED': {
      const m = /^User '(.+?)' updated$/.exec(details);
      return m ? `Utilisateur « ${m[1]} » modifié` : details;
    }
    case 'PASSWORD_RESET': {
      const m = /^Password of '(.+?)' reset$/.exec(details);
      return m ? `Mot de passe de « ${m[1]} » réinitialisé` : details;
    }
    case 'SALE_CANCELLED': {
      const m = /^Sale (\S+) cancelled — (.+)$/.exec(details);
      return m ? `Vente ${m[1]} annulée — ${m[2]}` : details;
    }
    case 'SETTINGS_UPDATED': {
      const m = /^Store settings updated \((.+)\)$/.exec(details);
      return m ? `Paramètres de la boutique « ${m[1]} » enregistrés` : details;
    }
    default:
      return details;
  }
}

/**
 * Plan d'action : plan de traitement des risques (ISO 27001 6.1.3 e) et planification
 * des objectifs (6.2 : quoi, avec quelles ressources, qui, pour quand, comment on vérifie).
 */

export const STATUTS_ACTION = {
  'a-faire': { label: 'À faire', court: 'À faire' },
  'en-cours': { label: 'En cours', court: 'En cours' },
  terminee: { label: 'Terminée', court: 'Terminée' },
};

/** La priorité n'est pas saisie : elle se déduit des exigences et des risques traités. */
export const PRIORITES = {
  1: { label: 'P1', nom: 'Prioritaire', aide: 'Exigence obligatoire pour la certification ou risque critique' },
  2: { label: 'P2', nom: 'Importante', aide: 'Risque élevé ou modéré, obligation légale ou contractuelle' },
  3: { label: 'P3', nom: 'À planifier', aide: 'Bonne pratique sans risque ni obligation qui la presse' },
};

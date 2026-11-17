/**
 * Méthode d'appréciation des risques (ISO 27001 6.1.2, démarche ISO/IEC 27005:2022 par les actifs).
 * Échelles à 4 niveaux pour éviter le « milieu » refuge, niveau de risque = gravité × vraisemblance.
 */

export const GRAVITES = [
  { valeur: 1, nom: 'Mineure', description: 'Gêne limitée en interne, aucun client touché.' },
  { valeur: 2, nom: 'Significative', description: 'Service dégradé ou données exposées de façon limitée, sans conséquence durable.' },
  { valeur: 3, nom: 'Grave', description: "Interruption de plusieurs heures, fuite de données clients ou manquement à un contrat." },
  { valeur: 4, nom: 'Critique', description: 'Arrêt prolongé, fuite massive, sanction réglementaire ou perte de clients majeurs.' },
];

export const VRAISEMBLANCES = [
  { valeur: 1, nom: 'Peu vraisemblable', description: "Jamais observé dans le secteur, demande des moyens importants." },
  { valeur: 2, nom: 'Vraisemblable', description: 'Déjà observé dans le secteur.' },
  { valeur: 3, nom: 'Très vraisemblable', description: "Observé régulièrement, à la portée d'attaquants ordinaires." },
  { valeur: 4, nom: 'Quasi certain', description: "Se produira probablement dans l'année sans nouvelle mesure." },
];

/** Niveaux de risque selon le score gravité × vraisemblance (de 1 à 16). */
export const NIVEAUX = {
  faible: { label: 'Faible', max: 3 },
  modere: { label: 'Modéré', max: 6 },
  eleve: { label: 'Élevé', max: 9 },
  critique: { label: 'Critique', max: 16 },
};

/** Critère d'acceptation : niveau résiduel au-delà duquel une acceptation formelle est exigée. */
export const SEUILS = {
  3: 'Faible (score 3 au plus)',
  6: 'Modéré (score 6 au plus)',
  9: 'Élevé (score 9 au plus)',
};

/** Options de traitement d'ISO/IEC 27005:2022. */
export const TRAITEMENTS_RISQUE = {
  reduire: { label: 'Réduire', aide: 'Mettre en place des mesures pour baisser la gravité ou la vraisemblance.' },
  partager: { label: 'Partager', aide: 'Transférer une partie des conséquences, par exemple à un assureur ou à un prestataire.' },
  eviter: { label: 'Éviter', aide: "Renoncer à l'activité ou au traitement qui crée le risque." },
  accepter: { label: 'Accepter', aide: 'Conserver le risque en connaissance de cause, avec l’accord de son propriétaire.' },
};

export const CRITERES = {
  d: 'Disponibilité',
  i: 'Intégrité',
  c: 'Confidentialité',
};

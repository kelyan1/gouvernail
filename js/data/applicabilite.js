/**
 * Déclaration d'applicabilité (ISO 27001 6.1.3 d) : pour chaque mesure de l'Annexe A,
 * la décision, ce qui la justifie et son état de mise en œuvre.
 */

export const DECISIONS = {
  retenue: { label: 'Retenue', court: 'Retenue' },
  exclue: { label: 'Exclue', court: 'Exclue' },
};

/** Motifs d'inclusion en plus des risques, qui sont déduits du registre (étape 3). */
export const MOTIFS = {
  legal: { label: 'Loi ou réglementation', aide: 'NIS2, RGPD ou autre texte applicable' },
  contrat: { label: 'Contrat ou partie intéressée', aide: 'Clauses clients (dont DORA), assureur, attentes identifiées à l’étape 1' },
  pratique: { label: 'Bonne pratique', aide: 'Choix de la direction sans risque ni obligation qui l’impose' },
};

/** État de mise en œuvre d'une mesure retenue, lu dans l'analyse d'écarts (étape 2). */
export const MISE_EN_OEUVRE = {
  conforme: { label: 'Mise en œuvre', classe: 'ok' },
  partiel: { label: 'En partie', classe: 'partiel' },
  'non-conforme': { label: 'À mettre en œuvre', classe: 'ko' },
  'non-evaluee': { label: 'Non évaluée', classe: 'todo' },
  na: { label: 'Non applicable à l’étape 2', classe: 'ko' },
};

/**
 * Déclaration d'applicabilité fictive de Néréide Solutions.
 * Les mesures exclues reprennent les justifications de l'analyse d'écarts ; les risques
 * qui justifient une mesure sont déduits du registre et ne figurent donc pas ici.
 */

import { EXIGENCES } from './iso27001.js';
import { DEMO_ECARTS } from './demo-ecarts.js';
import { DEMO_RISQUES } from './demo-risques.js';

/** NIS2 (article 21, entité importante) et RGPD (articles 5, 17 et 32). */
const LEGAL = [
  'A.5.1', 'A.5.5', 'A.5.9', 'A.5.10', 'A.5.15', 'A.5.16', 'A.5.17', 'A.5.18', 'A.5.19', 'A.5.20', 'A.5.21', 'A.5.22', 'A.5.23',
  'A.5.24', 'A.5.25', 'A.5.26', 'A.5.27', 'A.5.28', 'A.5.29', 'A.5.30', 'A.5.31', 'A.5.32', 'A.5.34', 'A.5.35', 'A.5.36',
  'A.6.1', 'A.6.2', 'A.6.3', 'A.6.5', 'A.8.2', 'A.8.5', 'A.8.8', 'A.8.10', 'A.8.11', 'A.8.13', 'A.8.14', 'A.8.24',
  'A.8.25', 'A.8.26', 'A.8.27', 'A.8.28', 'A.8.29', 'A.8.32',
];

/** Avenants DORA des banques (article 30), engagement de disponibilité des courtiers, prérequis de l'assureur cyber. */
const CONTRAT = [
  'A.5.14', 'A.5.20', 'A.5.23', 'A.5.24', 'A.5.26', 'A.5.29', 'A.5.30', 'A.5.31', 'A.5.35',
  'A.8.5', 'A.8.6', 'A.8.7', 'A.8.13', 'A.8.14', 'A.8.16', 'A.8.34',
];

const DOCUMENTS = {
  'A.5.17': "Procédure d'authentification et de gestion des mots de passe",
  'A.6.2': 'Contrat de travail type et charte informatique',
  'A.6.4': 'Règlement intérieur',
  'A.7.2': 'Procédure de gestion des badges du siège',
  'A.8.9': "Dépôt de configuration de l'infrastructure (infrastructure as code)",
  'A.8.14': "Dossier d'architecture de la plateforme",
  'A.8.20': 'Schéma réseau et règles de filtrage',
};

const parRisque = new Set(DEMO_RISQUES.liste.flatMap((r) => r.mesures));

export const DEMO_APPLICABILITE = Object.fromEntries(
  EXIGENCES.filter((e) => e.theme !== 'clauses').map((e) => {
    const ecart = DEMO_ECARTS[e.id];
    if (ecart?.statut === 'na') {
      return [e.id, { decision: 'exclue', motifs: [], justification: ecart.constat, document: '' }];
    }
    const motifs = [LEGAL.includes(e.id) && 'legal', CONTRAT.includes(e.id) && 'contrat'].filter(Boolean);
    if (!motifs.length && !parRisque.has(e.id)) motifs.push('pratique');
    return [e.id, { decision: 'retenue', motifs, justification: '', document: DOCUMENTS[e.id] ?? '' }];
  }),
);

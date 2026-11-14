/**
 * Référentiels réglementaires utilisés pour qualifier l'organisation.
 * Sources : directive (UE) 2022/2555 (NIS2), règlement (UE) 2022/2554 (DORA),
 * règlement (UE) 2016/679 (RGPD), recommandation 2003/361/CE (taille des entreprises).
 */

/** Secteurs des annexes I (haute criticité) et II (autres secteurs critiques) de NIS2. */
export const NIS2_SECTEURS = [
  { id: 'energie', nom: 'Énergie', annexe: 1 },
  { id: 'transports', nom: 'Transports', annexe: 1 },
  { id: 'banque', nom: 'Secteur bancaire', annexe: 1, lexSpecialis: true },
  { id: 'marches-financiers', nom: 'Infrastructures des marchés financiers', annexe: 1, lexSpecialis: true },
  { id: 'sante', nom: 'Santé', annexe: 1 },
  { id: 'eau-potable', nom: 'Eau potable', annexe: 1 },
  { id: 'eaux-usees', nom: 'Eaux usées', annexe: 1 },
  { id: 'infra-numerique', nom: 'Infrastructure numérique (cloud, centres de données, DNS, télécoms)', annexe: 1 },
  { id: 'services-tic', nom: 'Gestion des services TIC entre entreprises (infogérance, sécurité managée)', annexe: 1 },
  { id: 'administration', nom: 'Administration publique', annexe: 1, horsTaille: true },
  { id: 'espace', nom: 'Espace', annexe: 1 },
  { id: 'postal', nom: "Services postaux et d'expédition", annexe: 2 },
  { id: 'dechets', nom: 'Gestion des déchets', annexe: 2 },
  { id: 'chimie', nom: 'Produits chimiques', annexe: 2 },
  { id: 'alimentaire', nom: 'Denrées alimentaires', annexe: 2 },
  { id: 'fabrication', nom: 'Fabrication (dispositifs médicaux, électronique, machines, véhicules)', annexe: 2 },
  { id: 'fournisseurs-numeriques', nom: 'Fournisseurs numériques (places de marché, moteurs de recherche, réseaux sociaux)', annexe: 2 },
  { id: 'recherche', nom: 'Recherche', annexe: 2 },
  { id: 'aucun', nom: 'Aucun secteur des annexes I et II', annexe: 0 },
];

/** Catégories de taille au sens de la recommandation 2003/361/CE. */
export const TAILLES = {
  petite: 'Petite entreprise',
  moyenne: 'Moyenne entreprise',
  grande: 'Grande entreprise',
};

export const NIS2_STATUTS = {
  essentielle: {
    label: 'Entité essentielle',
    regime:
      "Supervision a priori : l'autorité peut contrôler à tout moment. Amende maximale d'au moins 10 M€ ou 2 % du chiffre d'affaires mondial, le montant le plus élevé étant retenu.",
  },
  importante: {
    label: 'Entité importante',
    regime:
      "Supervision a posteriori : contrôle après un incident ou un indice de manquement. Amende maximale d'au moins 7 M€ ou 1,4 % du chiffre d'affaires mondial, le montant le plus élevé étant retenu.",
  },
  'hors-champ': { label: 'Hors champ', regime: '' },
  'a-confirmer': { label: 'À confirmer', regime: '' },
  incomplet: { label: 'Données manquantes', regime: '' },
};

/** Obligations communes aux entités essentielles et importantes. */
export const NIS2_OBLIGATIONS = [
  "Mesures de gestion des risques de l'article 21 (politiques, gestion des incidents, continuité, chaîne d'approvisionnement, chiffrement, MFA…)",
  "Notification des incidents importants : alerte précoce sous 24 h, notification sous 72 h, rapport final sous un mois (article 23)",
  "Approbation des mesures par la direction, qui en répond personnellement et doit être formée (article 20)",
  "Enregistrement auprès de l'autorité nationale (l'ANSSI en France)",
];

export const ROLES_DORA = {
  '': { label: 'Choisir…', portee: '' },
  'entite-financiere': {
    label: "Entité financière (banque, assurance, entreprise d'investissement…)",
    portee:
      "DORA s'applique directement : cadre de gestion du risque TIC, classification et notification des incidents majeurs, tests de résilience, gestion du risque lié aux prestataires TIC et registre d'information.",
  },
  'prestataire-tic': {
    label: "Prestataire de services TIC d'entités financières",
    portee:
      "DORA s'applique indirectement : les entités financières clientes doivent imposer par contrat les clauses de l'article 30 (description des services, localisation des données, niveaux de service, assistance en cas d'incident, droit d'audit, participation aux tests, stratégie de sortie). Les plus gros prestataires peuvent être désignés critiques (article 31) et supervisés directement.",
  },
  aucun: { label: "Aucun lien avec le secteur financier", portee: "Pas d'exigence DORA." },
};

export const ROLES_RGPD = {
  '': { label: 'Choisir…', portee: '' },
  responsable: {
    label: 'Responsable de traitement',
    portee:
      "Registre des traitements, analyses d'impact pour les traitements à risque, sécurité adaptée (article 32), notification des violations à la CNIL sous 72 h (article 33).",
  },
  'sous-traitant': {
    label: 'Sous-traitant pour le compte de clients',
    portee:
      "Traitement sur instruction documentée des clients (article 28), registre des traitements effectués pour leur compte, sécurité adaptée (article 32), alerte du client dans les meilleurs délais en cas de violation (article 33.2).",
  },
  'les-deux': {
    label: 'Responsable et sous-traitant',
    portee:
      "Responsable pour ses propres traitements (RH, prospects) et sous-traitant pour les données de ses clients : les deux régimes s'appliquent, avec deux parties du registre à tenir.",
  },
  aucun: { label: 'Aucune donnée personnelle', portee: 'Pas de traitement de données personnelles identifié.' },
};

/** Vocabulaire des clauses 4.1 à 4.3 d'ISO/IEC 27001:2022. */
export const NATURES_ENJEU = { externe: 'Externe', interne: 'Interne' };

export const CATEGORIES_ENJEU = {
  reglementaire: 'Réglementaire',
  commercial: 'Commercial',
  menaces: 'Menaces',
  fournisseurs: 'Fournisseurs',
  technique: 'Technique',
  organisation: 'Organisation',
  humain: 'Humain',
  climat: 'Climat',
};

export const TRAITEMENTS = {
  oui: 'Oui',
  partiel: 'En partie',
  non: 'Non',
};

export const TYPES_PERIMETRE = {
  activite: 'Activité',
  organisation: 'Entité ou service',
  site: 'Site',
  si: "Système d'information",
};

export const STATUTS_PERIMETRE = { inclus: 'Inclus', exclu: 'Exclu' };

/**
 * Correspondances entre NIS2, DORA et ISO 27001. Elles servent à montrer ce que le travail
 * ISO 27001 couvre déjà, pas à remplacer une analyse juridique : les intitulés sont résumés,
 * et le texte officiel (directive 2022/2555, règlement 2022/2554) et sa transposition font foi.
 */

export const NIS2_EXIGENCES = [
  {
    id: 'nis2-20',
    article: 'Art. 20',
    titre: 'La direction approuve les mesures, supervise leur mise en œuvre et se forme',
    refs: ['5.1', '5.3', '7.2', 'A.5.4'],
  },
  { id: 'nis2-21a', article: 'Art. 21 a', titre: "Politiques d'analyse des risques et de sécurité des systèmes d'information", refs: ['6.1.2', '6.1.3', 'A.5.1'] },
  { id: 'nis2-21b', article: 'Art. 21 b', titre: 'Gestion des incidents', refs: ['A.5.24', 'A.5.25', 'A.5.26', 'A.5.27', 'A.5.28', 'A.6.8'] },
  {
    id: 'nis2-21c',
    article: 'Art. 21 c',
    titre: "Continuité d'activité : sauvegardes, reprise après sinistre, gestion de crise",
    refs: ['A.5.29', 'A.5.30', 'A.8.13', 'A.8.14'],
  },
  { id: 'nis2-21d', article: 'Art. 21 d', titre: "Sécurité de la chaîne d'approvisionnement et des fournisseurs", refs: ['A.5.19', 'A.5.20', 'A.5.21', 'A.5.22', 'A.5.23'] },
  {
    id: 'nis2-21e',
    article: 'Art. 21 e',
    titre: 'Sécurité de l’acquisition, du développement et de la maintenance, traitement des vulnérabilités',
    refs: ['A.8.8', 'A.8.25', 'A.8.26', 'A.8.28', 'A.8.29', 'A.8.32'],
  },
  { id: 'nis2-21f', article: 'Art. 21 f', titre: 'Évaluation de l’efficacité des mesures', refs: ['9.1', '9.2', 'A.5.35', 'A.5.36'] },
  { id: 'nis2-21g', article: 'Art. 21 g', titre: 'Cyberhygiène de base et formation', refs: ['7.3', 'A.6.3', 'A.8.1', 'A.8.7'] },
  { id: 'nis2-21h', article: 'Art. 21 h', titre: 'Cryptographie et chiffrement', refs: ['A.8.24'] },
  {
    id: 'nis2-21i',
    article: 'Art. 21 i',
    titre: 'Sécurité des ressources humaines, contrôle d’accès et gestion des actifs',
    refs: ['A.5.9', 'A.5.15', 'A.5.18', 'A.6.1', 'A.6.5', 'A.8.2'],
  },
  { id: 'nis2-21j', article: 'Art. 21 j', titre: 'Authentification multifacteur et communications sécurisées', refs: ['A.5.14', 'A.8.5', 'A.8.21'] },
  {
    id: 'nis2-23',
    article: 'Art. 23',
    titre: 'Notification des incidents importants : alerte sous 24 h, notification sous 72 h, rapport final sous un mois',
    refs: ['A.5.5', 'A.5.24', 'A.5.26'],
  },
];

/** Ce qu'un prestataire TIC doit accepter dans les contrats de ses clients financiers. */
export const DORA_PRESTATAIRE = [
  { id: 'dora-30-2-services', article: 'Art. 30 § 2', titre: 'Services décrits, lieux de traitement et de stockage des données indiqués', refs: ['A.5.20', 'A.5.23'] },
  {
    id: 'dora-30-2-donnees',
    article: 'Art. 30 § 2',
    titre: 'Disponibilité, intégrité et confidentialité des données, restitution en fin de contrat',
    refs: ['A.5.34', 'A.8.10', 'A.8.13', 'A.8.24'],
  },
  { id: 'dora-30-2-incidents', article: 'Art. 30 § 2', titre: 'Assistance au client en cas d’incident TIC', refs: ['A.5.24', 'A.5.26'] },
  { id: 'dora-30-2-autorites', article: 'Art. 30 § 2', titre: 'Coopération avec les autorités du client', refs: ['A.5.5', 'A.5.31'] },
  { id: 'dora-30-2-formation', article: 'Art. 30 § 2', titre: 'Participation aux programmes de sensibilisation du client', refs: ['A.6.3'] },
  { id: 'dora-30-3-niveaux', article: 'Art. 30 § 3', titre: 'Niveaux de service précis et suivis', refs: ['A.8.6', 'A.8.14', 'A.8.16'] },
  { id: 'dora-30-3-continuite', article: 'Art. 30 § 3', titre: "Plans d'urgence testés", refs: ['A.5.29', 'A.5.30'] },
  { id: 'dora-30-3-tests', article: 'Art. 30 § 3', titre: 'Participation aux tests de résilience du client', refs: ['A.8.29', 'A.5.35'] },
  { id: 'dora-30-3-audit', article: 'Art. 30 § 3', titre: "Droits d'accès, d'inspection et d'audit du client", refs: ['A.5.35', 'A.8.34'] },
  { id: 'dora-30-3-sortie', article: 'Art. 30 § 3', titre: 'Stratégie de sortie et période de transition', refs: ['A.5.23', 'A.5.30'] },
];

/** Les cinq piliers de DORA pour une entité financière. */
export const DORA_ENTITE = [
  { id: 'dora-risques', article: 'Art. 5 à 16', titre: 'Gestion du risque informatique, sous la responsabilité de la direction', refs: ['5.1', '6.1.2', '6.1.3', 'A.5.1', 'A.5.9'] },
  { id: 'dora-incidents', article: 'Art. 17 à 23', titre: 'Gestion, classification et notification des incidents', refs: ['A.5.24', 'A.5.25', 'A.5.26', 'A.5.5'] },
  { id: 'dora-tests', article: 'Art. 24 à 27', titre: 'Tests de résilience opérationnelle numérique', refs: ['A.5.30', 'A.8.8', 'A.8.29', '9.2'] },
  { id: 'dora-tiers', article: 'Art. 28 à 30', titre: 'Risque lié aux prestataires TIC : registre, contrats, stratégie de sortie', refs: ['A.5.19', 'A.5.20', 'A.5.22', 'A.5.23'] },
  { id: 'dora-partage', article: 'Art. 45', titre: 'Partage d’informations sur les menaces', refs: ['A.5.6', 'A.5.7'] },
];

export const ETATS_COUVERTURE = {
  couvert: { label: 'Couvert', classe: 'ok' },
  partiel: { label: 'En partie', classe: 'partiel' },
  'a-couvrir': { label: 'À couvrir', classe: 'ko' },
  'non-evalue': { label: 'Non évalué', classe: 'todo' },
};

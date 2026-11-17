/**
 * Exemple fictif : Néréide Solutions, éditeur SaaS pour courtiers en assurance et banques régionales.
 * Toute ressemblance avec une entreprise existante serait fortuite.
 */

import { DEMO_ECARTS } from './demo-ecarts.js';
import { DEMO_RISQUES } from './demo-risques.js';
import { DEMO_APPLICABILITE } from './demo-applicabilite.js';
import { DEMO_PLAN } from './demo-plan.js';

export const DEMO = {
  app: 'gouvernail',
  schema: 1,
  document: { redacteur: "Consultant GRC (mission d'accompagnement)", date: '2026-11-12', version: '0.3' },
  organisation: {
    nom: 'Néréide Solutions',
    activite:
      "Éditeur de Néréide Courtage, plateforme SaaS de gestion pour les courtiers en assurance et les banques régionales : souscription en ligne, gestion des contrats, contrôles d'identité des clients (KYC). 85 courtiers et 6 banques clientes, environ 1,2 million d'assurés dans la base.",
    sites: "Siège à Nantes (150 personnes), agence commerciale à Lyon (8 personnes), télétravail jusqu'à trois jours par semaine",
    hebergement: 'Cloud public IaaS chez un hébergeur européen, région France, deux zones de disponibilité ; sauvegardes chez un second fournisseur',
    effectif: 160,
    ca: 22,
    bilan: 16,
    secteurNis2: 'infra-numerique',
    roleDora: 'prestataire-tic',
    roleRgpd: 'les-deux',
    commentaire:
      "Le classement d'une offre SaaS comme service d'informatique en nuage au sens de NIS2 est à confirmer avec le juridique, au regard de la loi française de transposition et des lignes directrices de l'ANSSI. Par prudence, le SMSI est conçu pour satisfaire les exigences d'une entité importante.",
  },
  enjeux: [
    {
      id: 'enj-1',
      nature: 'externe',
      categorie: 'reglementaire',
      description:
        "Deux banques clientes répercutent DORA dans leurs contrats : clauses de l'article 30, droit d'audit, notification des incidents, participation à leurs tests de résilience.",
      effet: 'Les engagements contractuels DORA deviennent des exigences du SMSI. Un registre des engagements clients est à tenir.',
    },
    {
      id: 'enj-2',
      nature: 'externe',
      categorie: 'commercial',
      description:
        "Ces deux banques exigent la certification ISO 27001 d'ici 18 mois pour renouveler leurs contrats, soit environ 30 % du chiffre d'affaires.",
      effet: "Fixe l'échéance du projet : audit de certification au plus tard en mai 2028.",
    },
    {
      id: 'enj-3',
      nature: 'externe',
      categorie: 'reglementaire',
      description: "NIS2 : qualification probable en entité importante, en tant que fournisseur de services d'informatique en nuage.",
      effet: "Les mesures de l'article 21 et la notification des incidents sous 24 heures sont intégrées au SMSI.",
    },
    {
      id: 'enj-4',
      nature: 'externe',
      categorie: 'menaces',
      description:
        "Les rançongiciels et les attaques par la chaîne d'approvisionnement visent de plus en plus les éditeurs SaaS, qui ouvrent l'accès à de nombreux clients à la fois.",
      effet: "Priorité aux sauvegardes isolées, au contrôle des accès à la production et à la sécurité de la chaîne de déploiement.",
    },
    {
      id: 'enj-5',
      nature: 'externe',
      categorie: 'fournisseurs',
      description: 'Toute la production repose sur un seul hébergeur cloud.',
      effet: "La dépendance à l'hébergeur et la stratégie de sortie, exigée par DORA, sont à traiter dans l'analyse de risques.",
    },
    {
      id: 'enj-6',
      nature: 'externe',
      categorie: 'climat',
      description:
        "Changement climatique : les centres de données sont exploités par l'hébergeur sur deux zones en France. Les vagues de chaleur peuvent perturber l'alimentation du siège et le télétravail.",
      effet: "Enjeu jugé peu pertinent pour la sécurité de l'information à ce stade, réexaminé à chaque revue de direction.",
    },
    {
      id: 'enj-7',
      nature: 'interne',
      categorie: 'organisation',
      description:
        "L'effectif a doublé en trois ans. Les arrivées, mobilités et départs ne sont pas formalisés et les droits d'accès s'accumulent.",
      effet: 'La gestion des identités et la revue des droits sont à mettre en place en priorité.',
    },
    {
      id: 'enj-8',
      nature: 'interne',
      categorie: 'organisation',
      description: "Un RSSI a été recruté il y a six mois, sans équipe. La sécurité repose surtout sur l'équipe d'exploitation.",
      effet: 'Rôles et responsabilités du SMSI à formaliser, avec un appui externe pour le premier cycle.',
    },
    {
      id: 'enj-9',
      nature: 'interne',
      categorie: 'technique',
      description: 'Culture DevOps avec plusieurs mises en production par jour. Les développeurs ont des accès étendus à la production.',
      effet: 'La séparation des environnements et des droits doit se concilier avec la vitesse de livraison.',
    },
    {
      id: 'enj-10',
      nature: 'interne',
      categorie: 'humain',
      description: "Télétravail jusqu'à trois jours par semaine sur des ordinateurs portables, sensibilisation ponctuelle.",
      effet: 'Programme de sensibilisation régulier et sécurisation des postes nomades.',
    },
  ],
  parties: [
    {
      id: 'pi-1',
      nom: 'Banques clientes',
      attentes:
        "Respect des clauses DORA de l'article 30, droit d'audit, notification rapide des incidents, stratégie de sortie, certification ISO 27001.",
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-2',
      nom: 'Courtiers clients',
      attentes: 'Disponibilité de la plateforme (engagement de 99,9 %), confidentialité des données de leurs assurés, réversibilité.',
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-3',
      nom: 'Assurés (personnes concernées)',
      attentes: 'Protection de leurs données personnelles et respect de leurs droits.',
      traitement: 'partiel',
      justification:
        "La sécurité des données relève du SMSI. L'exercice des droits est porté par les clients, responsables de traitement, avec l'appui du DPO.",
    },
    {
      id: 'pi-4',
      nom: 'Direction et actionnaires',
      attentes: 'Certification dans les délais, maîtrise du budget, protection de la réputation et de la valorisation.',
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-5',
      nom: 'Salariés',
      attentes: 'Outils de travail sûrs et simples à utiliser, télétravail, protection de leurs données RH.',
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-6',
      nom: 'ANSSI (autorité NIS2)',
      attentes: "Mesures de l'article 21, notification des incidents importants, enregistrement de l'entité.",
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-7',
      nom: 'CNIL',
      attentes: 'Conformité au RGPD, comme responsable de traitement et comme sous-traitant.',
      traitement: 'partiel',
      justification:
        "Le SMSI couvre la sécurité des traitements (article 32) et la gestion des violations. Le registre et les analyses d'impact sont tenus par le DPO.",
    },
    {
      id: 'pi-8',
      nom: 'Hébergeur cloud',
      attentes: "Respect des conditions d'utilisation et du modèle de responsabilité partagée.",
      traitement: 'oui',
      justification: '',
    },
    {
      id: 'pi-9',
      nom: 'Assureur cyber',
      attentes: 'Prérequis de souscription : MFA généralisé, sauvegardes hors ligne, EDR sur les postes et les serveurs.',
      traitement: 'oui',
      justification: '',
    },
  ],
  perimetre: {
    elements: [
      {
        id: 'per-1',
        type: 'activite',
        nom: "la conception, le développement, l'exploitation et le support de la plateforme SaaS Néréide Courtage",
        statut: 'inclus',
        justification: '',
      },
      {
        id: 'per-2',
        type: 'organisation',
        nom: 'les équipes produit, développement, exploitation, support et sécurité',
        statut: 'inclus',
        justification: '',
      },
      { id: 'per-3', type: 'site', nom: 'le siège de Nantes', statut: 'inclus', justification: '' },
      { id: 'per-4', type: 'site', nom: 'les postes de travail en télétravail', statut: 'inclus', justification: '' },
      {
        id: 'per-5',
        type: 'si',
        nom: "les environnements de production et de préproduction hébergés chez le fournisseur cloud",
        statut: 'inclus',
        justification: '',
      },
      {
        id: 'per-6',
        type: 'si',
        nom: 'la chaîne de développement et de déploiement (dépôt de code, intégration continue)',
        statut: 'inclus',
        justification: '',
      },
      { id: 'per-7', type: 'si', nom: "l'annuaire, la messagerie et les postes de travail", statut: 'inclus', justification: '' },
      {
        id: 'per-8',
        type: 'site',
        nom: "l'agence commerciale de Lyon",
        statut: 'exclu',
        justification:
          "huit commerciaux sans accès à la production ni aux données des assurés, intégration prévue au deuxième cycle de certification",
      },
      {
        id: 'per-9',
        type: 'activite',
        nom: "la paie et l'administration du personnel",
        statut: 'exclu',
        justification: "externalisées chez un prestataire de paie, l'échange mensuel de fichiers étant traité comme une interface",
      },
    ],
    interfaces: [
      {
        id: 'itf-1',
        tiers: 'Hébergeur cloud (IaaS)',
        nature:
          "Hébergement de la production et de la préproduction. L'hébergeur sécurise l'infrastructure physique et la virtualisation, Néréide tout ce qui est au-dessus.",
        encadrement: "Contrat cloud, matrice de responsabilité partagée, certificat ISO 27001 et rapport SOC 2 de l'hébergeur",
      },
      {
        id: 'itf-2',
        tiers: 'Fournisseur de sauvegarde externalisée',
        nature: 'Copies chiffrées quotidiennes de la production, conservées 35 jours.',
        encadrement: 'Contrat et engagement de niveau de service',
      },
      {
        id: 'itf-3',
        tiers: 'Suite bureautique et messagerie en SaaS',
        nature: 'Messagerie, documents partagés et authentification unique des salariés.',
        encadrement: "Conditions contractuelles de l'éditeur et clauses de sous-traitance RGPD",
      },
      {
        id: 'itf-4',
        tiers: 'Prestataire de paie',
        nature: 'Transfert mensuel des éléments de paie, qui contiennent des données personnelles des salariés.',
        encadrement: 'Contrat de sous-traitance RGPD (article 28)',
      },
      {
        id: 'itf-5',
        tiers: 'Banques et courtiers clients',
        nature: 'Accès à la plateforme par leurs utilisateurs et échanges de données par API.',
        encadrement: "Contrats clients, plan d'assurance sécurité, avenants DORA pour les banques",
      },
      {
        id: 'itf-6',
        tiers: 'Agence commerciale de Lyon',
        nature: "Accès des commerciaux à l'outil de gestion commerciale et à la messagerie.",
        encadrement: '',
      },
    ],
  },
  ecarts: DEMO_ECARTS,
  risques: DEMO_RISQUES,
  applicabilite: DEMO_APPLICABILITE,
  plan: DEMO_PLAN,
};

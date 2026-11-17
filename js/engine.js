/**
 * Moteur de Gouvernail : qualification réglementaire, contrôles de cohérence
 * et validation des fichiers importés. Fonctions pures, sans accès au DOM,
 * pour pouvoir être testées isolément.
 */

import {
  NIS2_SECTEURS,
  ROLES_DORA,
  ROLES_RGPD,
  NATURES_ENJEU,
  CATEGORIES_ENJEU,
  TRAITEMENTS,
  TYPES_PERIMETRE,
  STATUTS_PERIMETRE,
} from './data/reglementaire.js';
import { THEMES, EXIGENCES, EXIGENCES_PAR_ID, STATUTS, NON_EXCLUABLES } from './data/iso27001.js';
import { NIVEAUX, SEUILS, TRAITEMENTS_RISQUE, CRITERES } from './data/risques.js';
import { DECISIONS, MOTIFS, MISE_EN_OEUVRE } from './data/applicabilite.js';
import { STATUTS_ACTION, PRIORITES } from './data/plan.js';
import { NIS2_EXIGENCES, DORA_PRESTATAIRE, DORA_ENTITE } from './data/correspondances.js';

const MISE_EN_OEUVRE_LIBELLES = Object.fromEntries(Object.entries(MISE_EN_OEUVRE).map(([k, v]) => [k, v.label]));

export const APP = 'gouvernail';
export const SCHEMA = 1;

/** Limites appliquées à la saisie comme à l'import. */
export const LIMITES = { texteCourt: 200, texteLong: 2000, elements: 100, effectif: 10_000_000, montant: 1_000_000 };

let compteur = 0;
export function nouvelId(prefixe = 'x') {
  compteur += 1;
  return `${prefixe}-${Date.now().toString(36)}${compteur.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function etatVide() {
  return {
    app: APP,
    schema: SCHEMA,
    document: { redacteur: '', date: '', version: '' },
    organisation: {
      nom: '',
      activite: '',
      sites: '',
      hebergement: '',
      effectif: null,
      ca: null,
      bilan: null,
      secteurNis2: '',
      roleDora: '',
      roleRgpd: '',
      commentaire: '',
    },
    enjeux: [],
    parties: [],
    perimetre: { elements: [], interfaces: [] },
    ecarts: {},
    risques: { seuil: 6, liste: [] },
    applicabilite: {},
    plan: { jalon: '', actions: [] },
  };
}

export const nouveauRisque = () => ({
  id: nouvelId('r'),
  titre: '',
  actif: '',
  menace: '',
  proprietaire: '',
  criteres: { d: false, i: false, c: false },
  consequences: '',
  vulnerabilites: [],
  gravite: null,
  vraisemblance: null,
  traitement: '',
  mesures: [],
  graviteResiduelle: null,
  vraisemblanceResiduelle: null,
  accepte: false,
});

export const nouvelleAction = (refs = []) => ({
  id: nouvelId('pa'),
  titre: '',
  refs,
  responsable: '',
  echeance: '',
  charge: null,
  statut: 'a-faire',
  livrable: '',
});

export const nouvelEnjeu = (nature = 'externe') => ({ id: nouvelId('enj'), nature, categorie: '', description: '', effet: '' });
export const nouvellePartie = () => ({ id: nouvelId('pi'), nom: '', attentes: '', traitement: 'oui', justification: '' });
export const nouvelElement = (statut = 'inclus') => ({ id: nouvelId('per'), type: 'activite', nom: '', statut, justification: '' });
export const nouvelleInterface = () => ({ id: nouvelId('itf'), tiers: '', nature: '', encadrement: '' });

/* ---------- Qualification réglementaire ---------- */

/**
 * Taille au sens de la recommandation 2003/361/CE : un critère d'effectif
 * et un critère financier (chiffre d'affaires OU total de bilan sous le plafond).
 * Sans donnée financière, seule l'effectif compte et le résultat est signalé comme partiel.
 */
export function tailleEntreprise({ effectif, ca, bilan }) {
  if (effectif == null) return null;
  const partielle = ca == null && bilan == null;
  const sousPlafond = (plafondCa, plafondBilan) =>
    partielle || (ca != null && ca <= plafondCa) || (bilan != null && bilan <= plafondBilan);
  let taille = 'grande';
  if (effectif < 50 && sousPlafond(10, 10)) taille = 'petite';
  else if (effectif < 250 && sousPlafond(50, 43)) taille = 'moyenne';
  return { taille, partielle };
}

export function qualifierNis2(org) {
  const secteur = NIS2_SECTEURS.find((s) => s.id === org.secteurNis2);
  if (!secteur) return { statut: 'incomplet', motif: "Choisissez le secteur d'activité au sens de NIS2.", notes: [] };
  if (secteur.annexe === 0) {
    return { statut: 'hors-champ', motif: "Le secteur n'est pas visé par les annexes I et II de la directive.", notes: [] };
  }
  if (secteur.horsTaille) {
    return {
      statut: 'a-confirmer',
      secteur,
      motif: "Les entités de l'administration publique sont qualifiées par la loi nationale de transposition, quelle que soit leur taille.",
      notes: [],
    };
  }
  const t = tailleEntreprise(org);
  if (!t) return { statut: 'incomplet', secteur, motif: "Renseignez au moins l'effectif pour déterminer la taille.", notes: [] };

  const notes = [];
  if (t.partielle) notes.push("Taille estimée sur le seul effectif : ajoutez le chiffre d'affaires et le bilan pour confirmer.");
  if (secteur.lexSpecialis) {
    notes.push("DORA s'applique en priorité (lex specialis) pour la gestion du risque TIC et la notification des incidents.");
  }
  notes.push(
    "Certaines entités sont visées quelle que soit leur taille (fournisseurs DNS, prestataires de confiance qualifiés, registres de noms de domaine, fournisseur unique d'un service essentiel) : à vérifier.",
  );

  if (t.taille === 'petite') {
    return { statut: 'hors-champ', secteur, taille: t.taille, motif: 'En dessous des seuils des moyennes entreprises (50 salariés, 10 M€).', notes };
  }
  const statut = secteur.annexe === 1 && t.taille === 'grande' ? 'essentielle' : 'importante';
  const motif =
    statut === 'essentielle'
      ? "Grande entreprise d'un secteur de l'annexe I (haute criticité)."
      : secteur.annexe === 1
        ? "Moyenne entreprise d'un secteur de l'annexe I (haute criticité)."
        : `${t.taille === 'grande' ? 'Grande' : 'Moyenne'} entreprise d'un secteur de l'annexe II.`;
  return { statut, secteur, taille: t.taille, motif, notes };
}

/* ---------- Déclaration de périmètre ---------- */

/** « a », « a et b », « a, b et c » */
export function listeFr(items) {
  const xs = items.filter(Boolean);
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} et ${xs.at(-1)}`;
}

/**
 * Rédige la déclaration de périmètre telle qu'elle figurerait dans le manuel du SMSI
 * (et, en résumé, sur le certificat), à partir des éléments inclus et exclus.
 */
export function declarationPerimetre(state) {
  const elements = state.perimetre.elements.filter((e) => e.nom.trim());
  const inclus = (type) => elements.filter((e) => e.statut === 'inclus' && e.type === type).map((e) => e.nom.trim());
  const activites = inclus('activite');
  if (!activites.length) return null;

  const nom = state.organisation.nom.trim() || "l'organisation";
  const organisations = inclus('organisation');
  const sites = inclus('site');
  const si = inclus('si');

  let texte = `Le système de management de la sécurité de l'information de ${nom} couvre ${listeFr(activites)}`;
  if (organisations.length) texte += `, assurées par ${listeFr(organisations)}`;
  if (sites.length) texte += `, depuis ${listeFr(sites)}`;
  texte += si.length ? `, ainsi que les systèmes d'information qui les supportent : ${listeFr(si)}.` : '.';

  const exclusions = elements
    .filter((e) => e.statut === 'exclu')
    .map((e) => (e.justification.trim() ? `${e.nom.trim()} (${e.justification.trim()})` : e.nom.trim()));

  return { texte, exclusions };
}

/* ---------- Contrôles de cohérence ---------- */

/**
 * Ce qu'un auditeur de certification relèverait sur les clauses 4.1 à 4.3.
 * Chaque point : { niveau: 'alerte' | 'conseil', clause, message }.
 */
export function controlesContexte(state) {
  const points = [];
  const add = (niveau, clause, message) => points.push({ niveau, clause, message });
  const vide = (s) => !String(s ?? '').trim();
  const org = state.organisation;

  if (vide(org.nom)) add('conseil', '4.1', "Nommez l'organisation.");
  const nis2 = qualifierNis2(org);
  if (nis2.statut === 'incomplet') add('conseil', '4.2', `Qualification NIS2 : ${nis2.motif.charAt(0).toLowerCase()}${nis2.motif.slice(1)}`);
  if (vide(org.roleDora)) add('conseil', '4.2', 'Indiquez la position vis-à-vis de DORA.');
  if (vide(org.roleRgpd)) add('conseil', '4.2', 'Indiquez le rôle au sens du RGPD.');

  const enjeux = state.enjeux.filter((e) => !vide(e.description));
  if (!enjeux.some((e) => e.nature === 'externe')) add('alerte', '4.1', 'Aucun enjeu externe identifié.');
  if (!enjeux.some((e) => e.nature === 'interne')) add('alerte', '4.1', 'Aucun enjeu interne identifié.');
  if (!enjeux.some((e) => e.categorie === 'climat')) {
    add(
      'alerte',
      '4.1',
      "L'amendement 1 de 2024 impose de déterminer si le changement climatique est un enjeu pertinent. Ajoutez un enjeu « Climat », même pour conclure qu'il est peu pertinent.",
    );
  }
  const sansEffet = enjeux.filter((e) => vide(e.effet)).length;
  if (sansEffet) add('conseil', '4.1', `${sansEffet} enjeu(x) sans effet décrit sur le SMSI.`);
  const sansCategorie = enjeux.filter((e) => vide(e.categorie)).length;
  if (sansCategorie) add('conseil', '4.1', `${sansCategorie} enjeu(x) sans catégorie.`);

  const parties = state.parties.filter((p) => !vide(p.nom));
  if (!parties.length) add('alerte', '4.2', 'Aucune partie intéressée identifiée.');
  const sansAttente = parties.filter((p) => vide(p.attentes)).length;
  if (sansAttente) add('alerte', '4.2', `${sansAttente} partie(s) intéressée(s) sans exigence identifiée.`);
  const nonJustifiees = parties.filter((p) => p.traitement !== 'oui' && vide(p.justification)).length;
  if (nonJustifiees) {
    add('alerte', '4.2', `${nonJustifiees} exigence(s) non traitée(s) ou traitée(s) en partie par le SMSI sans justification.`);
  }

  const elements = state.perimetre.elements.filter((e) => !vide(e.nom));
  if (!elements.some((e) => e.statut === 'inclus' && e.type === 'activite')) {
    add('alerte', '4.3', 'Le périmètre doit inclure au moins une activité.');
  }
  const exclusSansJustif = elements.filter((e) => e.statut === 'exclu' && vide(e.justification)).length;
  if (exclusSansJustif) add('alerte', '4.3', `${exclusSansJustif} exclusion(s) sans justification : un auditeur les contestera.`);
  if (!state.perimetre.interfaces.some((i) => !vide(i.tiers))) {
    add('alerte', '4.3', 'Identifiez les interfaces et dépendances avec ce qui est hors périmètre (prestataires, hébergeur, autres entités).');
  }
  const itfSansCadre = state.perimetre.interfaces.filter((i) => !vide(i.tiers) && vide(i.encadrement)).length;
  if (itfSansCadre) add('conseil', '4.3', `${itfSansCadre} interface(s) sans encadrement précisé (contrat, convention, PAS).`);

  return points;
}

/* ---------- Analyse d'écarts ---------- */

export const reponseVide = () => ({ statut: '', constat: '', preuves: '' });

/** « Non applicable » n'est permis que pour les mesures de l'Annexe A. */
export const statutPermis = (exigence, statut) =>
  statut === '' || (Object.hasOwn(STATUTS, statut) && (statut !== 'na' || exigence.theme !== 'clauses'));

/**
 * Taux de conformité d'un ensemble d'exigences : conforme = 1, partiel = 0,5, non conforme = 0.
 * Les mesures non applicables et non évaluées sont exclues du calcul.
 */
export function statsExigences(exigences, ecarts) {
  const s = { total: exigences.length, evaluees: 0, conforme: 0, partiel: 0, 'non-conforme': 0, na: 0, taux: null };
  let points = 0;
  for (const e of exigences) {
    const statut = ecarts[e.id]?.statut;
    if (!statut || !Object.hasOwn(STATUTS, statut)) continue;
    s.evaluees += 1;
    s[statut] += 1;
    if (STATUTS[statut].valeur != null) points += STATUTS[statut].valeur;
  }
  const applicables = s.evaluees - s.na;
  s.taux = applicables ? points / applicables : null;
  return s;
}

export function syntheseEcarts(state) {
  const parTheme = THEMES.map((t) => ({ theme: t, ...statsExigences(EXIGENCES.filter((e) => e.theme === t.id), state.ecarts) }));
  return {
    parTheme,
    clauses: statsExigences(EXIGENCES.filter((e) => e.theme === 'clauses'), state.ecarts),
    annexe: statsExigences(EXIGENCES.filter((e) => e.theme !== 'clauses'), state.ecarts),
    tout: statsExigences(EXIGENCES, state.ecarts),
  };
}

/** Ce qu'un auditeur relèverait sur l'analyse d'écarts elle-même. */
export function controlesEcarts(state) {
  const points = [];
  const add = (niveau, ref, message) => points.push({ niveau, clause: ref, message });
  const vide = (s) => !String(s ?? '').trim();
  const r = (id) => state.ecarts[id] ?? reponseVide();

  for (const t of THEMES) {
    const restantes = EXIGENCES.filter((e) => e.theme === t.id && !r(e.id).statut).length;
    if (restantes) add('conseil', t.code, `${restantes} exigence${restantes > 1 ? 's' : ''} encore à évaluer.`);
  }

  for (const e of EXIGENCES) {
    const { statut, constat, preuves } = r(e.id);
    if (statut === 'na') {
      if (NON_EXCLUABLES[e.id]) add('alerte', e.num, `Exclusion difficile à défendre : ${NON_EXCLUABLES[e.id]}.`);
      else if (e.id === 'A.5.34' && !['', 'aucun'].includes(state.organisation.roleRgpd)) {
        add('alerte', e.num, "Exclusion incohérente : l'organisation traite des données personnelles (étape 1).");
      } else if (vide(constat)) {
        add('alerte', e.num, "Mesure exclue sans justification : elle devra figurer dans la déclaration d'applicabilité.");
      }
    } else if (statut === 'conforme' && vide(preuves)) {
      add('conseil', e.num, "Conforme sans preuve citée : l'auditeur demandera à la voir.");
    } else if ((statut === 'partiel' || statut === 'non-conforme') && vide(constat)) {
      add('conseil', e.num, "Écart sans constat : décrivez-le pour pouvoir le traiter à l'étape 5.");
    }
  }
  return points;
}

/* ---------- Registre des risques ---------- */

/** Niveau d'un risque : score gravité × vraisemblance et catégorie (faible à critique). */
export function niveauRisque(gravite, vraisemblance) {
  if (!gravite || !vraisemblance) return null;
  const score = gravite * vraisemblance;
  const niveau = Object.keys(NIVEAUX).find((k) => score <= NIVEAUX[k].max);
  return { score, niveau };
}

export const niveauBrut = (r) => niveauRisque(r.gravite, r.vraisemblance);
export const niveauResiduel = (r) => niveauRisque(r.graviteResiduelle, r.vraisemblanceResiduelle);
export const refRisque = (index) => `R${index + 1}`;

/** Matrice 4 × 4 : matrice[gravité - 1][vraisemblance - 1] = références des risques. */
export function matriceRisques(liste, residuel = false) {
  const m = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => []));
  liste.forEach((r, i) => {
    const g = residuel ? r.graviteResiduelle : r.gravite;
    const v = residuel ? r.vraisemblanceResiduelle : r.vraisemblance;
    if (g && v) m[g - 1][v - 1].push(refRisque(i));
  });
  return m;
}

export function statsRisques(state) {
  const { liste, seuil } = state.risques;
  const compter = (niveau) => Object.fromEntries(Object.keys(NIVEAUX).map((k) => [k, liste.filter((r) => niveau(r)?.niveau === k).length]));
  return {
    nb: liste.length,
    brut: compter(niveauBrut),
    residuel: compter(niveauResiduel),
    horsSeuil: liste.filter((r) => (niveauResiduel(r)?.score ?? 0) > seuil && !r.accepte).length,
    acceptes: liste.filter((r) => r.accepte).length,
  };
}

/** Ce qu'un auditeur relèverait sur l'appréciation (6.1.2) et le traitement (6.1.3) des risques. */
export function controlesRisques(state) {
  const points = [];
  const add = (niveau, ref, message) => points.push({ niveau, clause: ref, message });
  const vide = (s) => !String(s ?? '').trim();
  const { liste, seuil } = state.risques;

  if (!liste.length) add('alerte', '6.1.2', 'Aucun risque identifié : le registre des risques est la preuve centrale de la clause 6.1.2.');

  liste.forEach((r, i) => {
    const ref = refRisque(i);
    const brut = niveauBrut(r);
    const res = niveauResiduel(r);
    if (vide(r.titre)) add('conseil', ref, 'Décrivez le scénario de risque.');
    if (vide(r.proprietaire)) add('alerte', ref, 'Aucun propriétaire : la norme exige un responsable pour chaque risque (6.1.2).');
    if (!brut) add('conseil', ref, 'Cotez la gravité et la vraisemblance du risque brut.');
    if (!r.traitement) add('conseil', ref, 'Choisissez une option de traitement.');
    if (r.traitement === 'reduire' && !r.mesures.length) add('alerte', ref, 'Réduction prévue sans mesure de l’Annexe A retenue (6.1.3).');
    for (const id of r.mesures) {
      if (state.ecarts[id]?.statut === 'na') add('alerte', ref, `${id} est retenue pour ce risque mais déclarée non applicable à l'étape 2.`);
    }
    if (brut && !res && r.traitement) add('conseil', ref, 'Cotez le risque résiduel, après traitement.');
    if (brut && res) {
      if (res.score > brut.score) add('alerte', ref, 'Le risque résiduel ne peut pas dépasser le risque brut.');
      else if (r.traitement === 'reduire' && res.score === brut.score) add('conseil', ref, 'Les mesures retenues ne baissent pas le niveau du risque.');
      if (res.score > seuil && !r.accepte) {
        add('alerte', ref, 'Risque résiduel au-dessus du seuil d’acceptation, ni réduit davantage ni accepté par son propriétaire (6.1.3).');
      } else if (res.score > seuil) {
        add('conseil', ref, 'Acceptation au-delà du seuil : à présenter en revue de direction.');
      }
    }
  });

  const relies = new Set(liste.flatMap((r) => r.vulnerabilites));
  const orphelines = EXIGENCES.filter((e) => e.theme !== 'clauses' && state.ecarts[e.id]?.statut === 'non-conforme' && !relies.has(e.id)).length;
  if (liste.length && orphelines) {
    add(
      'conseil',
      'A',
      `${orphelines} mesure${orphelines > 1 ? 's' : ''} non conforme${orphelines > 1 ? 's' : ''} de l'Annexe A ne ${orphelines > 1 ? 'sont reliées' : 'est reliée'} à aucun risque : vérifiez qu'aucun scénario ne les exploite.`,
    );
  }
  return points;
}

/* ---------- Déclaration d'applicabilité ---------- */

export const MESURES = EXIGENCES.filter((e) => e.theme !== 'clauses');

export const decisionVide = () => ({ decision: '', motifs: [], justification: '', document: '' });

/** Références des risques (R1, R2…) qui retiennent chaque mesure, d'après le registre. */
export function risquesParMesure(state) {
  const m = {};
  state.risques.liste.forEach((r, i) => {
    for (const id of r.mesures) (m[id] ??= []).push(refRisque(i));
  });
  return m;
}

/** État de mise en œuvre lu dans l'analyse d'écarts : la DdA ne le ressaisit pas. */
export const miseEnOeuvre = (state, id) => state.ecarts[id]?.statut || 'non-evaluee';

/**
 * Propose une décision pour les mesures qui n'en ont pas : exclue si elle a été jugée
 * non applicable à l'étape 2 (avec la même justification), retenue sinon.
 * Les décisions déjà prises ne sont jamais modifiées.
 */
export function propositionApplicabilite(state) {
  const applicabilite = structuredClone(state.applicabilite);
  let ajouts = 0;
  for (const e of MESURES) {
    if (applicabilite[e.id]?.decision) continue;
    const ecart = state.ecarts[e.id];
    const exclue = ecart?.statut === 'na';
    applicabilite[e.id] = {
      ...decisionVide(),
      ...applicabilite[e.id],
      decision: exclue ? 'exclue' : 'retenue',
      justification: applicabilite[e.id]?.justification || (exclue ? ecart.constat : ''),
    };
    ajouts += 1;
  }
  return { applicabilite, ajouts };
}

export function statsApplicabilite(state) {
  const s = { total: MESURES.length, retenues: 0, exclues: 0, sansDecision: 0, etats: { conforme: 0, partiel: 0, 'non-conforme': 0, 'non-evaluee': 0, na: 0 } };
  for (const e of MESURES) {
    const d = state.applicabilite[e.id]?.decision;
    if (d === 'retenue') {
      s.retenues += 1;
      s.etats[miseEnOeuvre(state, e.id)] += 1;
    } else if (d === 'exclue') s.exclues += 1;
    else s.sansDecision += 1;
  }
  return s;
}

/** Ce qu'un auditeur relèverait sur la déclaration d'applicabilité (6.1.3 b à d). */
export function controlesApplicabilite(state) {
  const points = [];
  const add = (niveau, ref, message) => points.push({ niveau, clause: ref, message });
  const vide = (s) => !String(s ?? '').trim();
  const parRisque = risquesParMesure(state);
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

  const sansDecision = MESURES.filter((e) => !state.applicabilite[e.id]?.decision).length;
  if (sansDecision) {
    add('alerte', '6.1.3', `${pluriel(sansDecision, 'mesure')} sans décision : la déclaration doit couvrir les ${MESURES.length} mesures de l'Annexe A.`);
  }

  let sansMotif = 0;
  for (const e of MESURES) {
    const d = state.applicabilite[e.id];
    if (!d?.decision) continue;
    const risques = parRisque[e.id] ?? [];
    if (d.decision === 'exclue') {
      if (NON_EXCLUABLES[e.id]) add('alerte', e.num, `Exclusion difficile à défendre : ${NON_EXCLUABLES[e.id]}.`);
      else if (e.id === 'A.5.34' && !['', 'aucun'].includes(state.organisation.roleRgpd)) {
        add('alerte', e.num, "Exclusion incohérente : l'organisation traite des données personnelles (étape 1).");
      } else if (vide(d.justification)) add('alerte', e.num, 'Mesure exclue sans justification.');
      if (risques.length) add('alerte', e.num, `Exclue alors qu'elle est retenue pour traiter ${risques.join(', ')} (étape 3).`);
      if (['conforme', 'partiel'].includes(state.ecarts[e.id]?.statut)) {
        add('conseil', e.num, "Exclue alors qu'elle est déjà appliquée selon l'analyse d'écarts : la retenir coûte peu.");
      }
    } else {
      if (state.ecarts[e.id]?.statut === 'na') add('alerte', e.num, "Retenue mais déclarée non applicable à l'étape 2 : mettez les deux étapes en accord.");
      if (!risques.length && !d.motifs.length) sansMotif += 1;
    }
  }
  if (sansMotif) {
    add(
      'conseil',
      '6.1.3',
      `${sansMotif > 1 ? `${sansMotif} mesures retenues` : '1 mesure retenue'} sans justification : ni risque, ni obligation, ni bonne pratique. L'auditeur demandera pourquoi elle${sansMotif > 1 ? 's sont' : ' est'} là.`,
    );
  }
  return points;
}

/** Une cellule CSV sûre : guillemets doublés et formules neutralisées pour les tableurs. */
export function celluleCsv(valeur) {
  let v = String(valeur ?? '');
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

/** La déclaration d'applicabilité au format CSV (séparateur point-virgule, pour Excel en français). */
export function csvApplicabilite(state) {
  const parRisque = risquesParMesure(state);
  const entete = ['Mesure', 'Intitulé', 'Décision', "Justification de l'inclusion", "Justification de l'exclusion", 'Mise en œuvre', 'Document de référence'];
  const lignes = MESURES.map((e) => {
    const d = state.applicabilite[e.id] ?? decisionVide();
    const retenue = d.decision === 'retenue';
    const motifs = [
      (parRisque[e.id] ?? []).length ? `Risques ${parRisque[e.id].join(', ')}` : '',
      ...d.motifs.map((m) => MOTIFS[m].label),
      retenue ? d.justification.trim() : '',
    ].filter(Boolean);
    return [
      e.num,
      e.titre,
      DECISIONS[d.decision]?.label ?? 'Sans décision',
      retenue ? motifs.join(' ; ') : '',
      d.decision === 'exclue' ? d.justification.trim() : '',
      retenue ? MISE_EN_OEUVRE_LIBELLES[miseEnOeuvre(state, e.id)] : '',
      d.document.trim(),
    ];
  });
  return [entete, ...lignes].map((l) => l.map(celluleCsv).join(';')).join('\r\n');
}

/* ---------- Plan d'action ---------- */

export const refAction = (index) => `PA${index + 1}`;
const ECART = new Set(['partiel', 'non-conforme']);

/** Date du jour au format AAAA-MM-JJ, en heure locale. */
export function dateDuJour(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Exigences qui demandent une action : écarts de l'étape 2 (partiels ou non conformes),
 * sauf les mesures exclues dans la déclaration d'applicabilité.
 */
export function ecartsACouvrir(state) {
  return EXIGENCES.filter((e) => ECART.has(state.ecarts[e.id]?.statut) && state.applicabilite[e.id]?.decision !== 'exclue').map((e) => e.id);
}

export function couverturePlan(state) {
  const aCouvrir = ecartsACouvrir(state);
  const couverts = new Set(state.plan.actions.flatMap((a) => a.refs));
  return { aCouvrir: aCouvrir.length, couverts: aCouvrir.filter((id) => couverts.has(id)).length, nonCouverts: aCouvrir.filter((id) => !couverts.has(id)) };
}

/** Risques que l'action réduit : ceux dont une mesure retenue ou une vulnérabilité figure dans ses exigences. */
export function risquesAction(state, action) {
  const refs = new Set(action.refs);
  return state.risques.liste
    .map((r, i) => ({ ref: refRisque(i), niveau: niveauBrut(r), r }))
    .filter(({ r }) => [...r.mesures, ...r.vulnerabilites].some((id) => refs.has(id)))
    .map(({ ref, niveau }) => ({ ref, niveau }));
}

/**
 * Priorité déduite, avec ses raisons :
 * P1 pour une clause (obligatoire pour la certification) ou un risque critique,
 * P2 pour un risque élevé ou modéré, ou une mesure retenue pour une loi ou un contrat, P3 sinon.
 */
export function prioriteAction(state, action) {
  const raisons = [];
  const clauses = action.refs.filter((id) => EXIGENCES_PAR_ID[id]?.theme === 'clauses');
  if (clauses.length) raisons.push({ niveau: 1, texte: `Clause${clauses.length > 1 ? 's' : ''} ${listeFr(clauses)} : obligatoire${clauses.length > 1 ? 's' : ''} pour la certification` });
  const risques = risquesAction(state, action).filter((x) => x.niveau);
  const decrire = (xs) => listeFr(xs.map((x) => `${x.ref} (${NIVEAUX[x.niveau.niveau].label.toLowerCase()})`));
  const critiques = risques.filter((x) => x.niveau.niveau === 'critique');
  if (critiques.length) raisons.push({ niveau: 1, texte: `Réduit ${decrire(critiques)}` });
  const autres = risques.filter((x) => ['eleve', 'modere'].includes(x.niveau.niveau));
  if (autres.length) raisons.push({ niveau: 2, texte: `Réduit ${decrire(autres)}` });
  const obligations = action.refs.filter((id) => (state.applicabilite[id]?.motifs ?? []).some((m) => m === 'legal' || m === 'contrat'));
  if (obligations.length) raisons.push({ niveau: 2, texte: `Obligation légale ou contractuelle (${listeFr(obligations)})` });
  const niveau = raisons.length ? Math.min(...raisons.map((r) => r.niveau)) : 3;
  return { niveau, raisons: raisons.map((r) => r.texte) };
}

/** Une action par écart encore non couvert, à regrouper ensuite à la main. */
export function genererActions(state) {
  const { nonCouverts } = couverturePlan(state);
  const actions = nonCouverts.map((id) => {
    const e = EXIGENCES_PAR_ID[id];
    const a = nouvelleAction([id]);
    a.titre = `${state.ecarts[id].statut === 'partiel' ? 'Compléter' : 'Mettre en place'} : ${e.titre.charAt(0).toLowerCase()}${e.titre.slice(1)}`;
    return a;
  });
  return { actions: [...state.plan.actions, ...actions], ajouts: actions.length };
}

export const enRetard = (action, aujourdhui) => Boolean(action.echeance) && action.statut !== 'terminee' && action.echeance < aujourdhui;

/** Trimestre civil d'une date AAAA-MM-JJ : « T1 2027 ». */
export function trimestre(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return `T${Math.ceil(Number(date.slice(5, 7)) / 3)} ${date.slice(0, 4)}`;
}

export function statsPlan(state, aujourdhui) {
  const { actions } = state.plan;
  const parStatut = Object.fromEntries(Object.keys(STATUTS_ACTION).map((k) => [k, actions.filter((a) => a.statut === k).length]));
  const parPriorite = { 1: 0, 2: 0, 3: 0 };
  const calendrier = new Map();
  for (const a of actions) {
    const p = prioriteAction(state, a).niveau;
    parPriorite[p] += 1;
    if (a.statut === 'terminee') continue;
    const t = trimestre(a.echeance) ?? 'Sans échéance';
    if (!calendrier.has(t)) calendrier.set(t, { 1: 0, 2: 0, 3: 0 });
    calendrier.get(t)[p] += 1;
  }
  const cle = (t) => (t === 'Sans échéance' ? '9999' : `${t.slice(3)}${t[1]}`);
  return {
    nb: actions.length,
    parStatut,
    parPriorite,
    enRetard: actions.filter((a) => enRetard(a, aujourdhui)).length,
    charge: actions.reduce((n, a) => n + (a.charge ?? 0), 0),
    resteACharge: actions.filter((a) => a.statut !== 'terminee').reduce((n, a) => n + (a.charge ?? 0), 0),
    calendrier: [...calendrier.entries()].sort(([a], [b]) => cle(a).localeCompare(cle(b))).map(([t, n]) => ({ trimestre: t, ...n })),
    couverture: couverturePlan(state),
  };
}

/** Ce qu'un auditeur relèverait sur le plan de traitement (6.1.3 e) et la planification (6.2). */
export function controlesPlan(state, aujourdhui) {
  const points = [];
  const add = (niveau, ref, message) => points.push({ niveau, clause: ref, message });
  const vide = (s) => !String(s ?? '').trim();
  const { jalon, actions } = state.plan;
  const couverture = couverturePlan(state);

  if (!actions.length && couverture.aCouvrir) add('alerte', '6.1.3', `Aucune action pour traiter les ${couverture.aCouvrir} écarts relevés : le plan de traitement est exigé.`);
  else if (couverture.nonCouverts.length) {
    const n = couverture.nonCouverts.length;
    add('conseil', '6.2', `${n} écart${n > 1 ? 's' : ''} sans action : ${listeFr(couverture.nonCouverts.slice(0, 6))}${n > 6 ? '…' : ''}`);
  }
  if (actions.length && !jalon) add('conseil', '6.2', "Fixez la date visée pour l'audit de certification : elle sert à vérifier les échéances.");

  actions.forEach((a, i) => {
    const ref = refAction(i);
    if (vide(a.titre)) add('conseil', ref, "Décrivez l'action.");
    if (vide(a.responsable)) add('alerte', ref, 'Aucun responsable : la norme exige de dire qui est responsable (6.2).');
    if (!a.echeance) add('conseil', ref, "Fixez une échéance (6.2 : « quand sera-t-elle achevée »).");
    if (!a.refs.length) add('conseil', ref, "Reliez l'action aux écarts qu'elle corrige.");
    if (enRetard(a, aujourdhui)) add('alerte', ref, `En retard : échéance du ${a.echeance.split('-').reverse().join('/')} dépassée.`);
    if (jalon && a.echeance && a.echeance > jalon && a.statut !== 'terminee' && prioriteAction(state, a).niveau === 1) {
      add('alerte', ref, "Action prioritaire prévue après l'audit de certification.");
    }
    const exclues = a.refs.filter((id) => state.applicabilite[id]?.decision === 'exclue');
    if (exclues.length) add('alerte', ref, `${listeFr(exclues)} ${exclues.length > 1 ? 'sont exclues' : 'est exclue'} dans la déclaration d'applicabilité.`);
    if (a.statut === 'terminee') {
      const ouverts = a.refs.filter((id) => ECART.has(state.ecarts[id]?.statut));
      if (ouverts.length) {
        add('conseil', ref, `Action terminée, mais ${listeFr(ouverts)} ${ouverts.length > 1 ? 'restent en écart' : 'reste en écart'} à l'étape 2 : vérifiez la preuve, puis mettez l'évaluation à jour.`);
      }
    }
  });
  return points;
}

export function csvPlan(state) {
  const entete = ['Action', 'Intitulé', 'Priorité', 'Pourquoi', 'Exigences', 'Risques réduits', 'Responsable', 'Échéance', 'Charge (jours)', 'Statut', 'Preuve de clôture'];
  const lignes = state.plan.actions.map((a, i) => {
    const p = prioriteAction(state, a);
    return [
      refAction(i),
      a.titre,
      PRIORITES[p.niveau].label,
      p.raisons.join(' ; '),
      a.refs.join(', '),
      risquesAction(state, a).map((r) => r.ref).join(', '),
      a.responsable,
      a.echeance,
      a.charge ?? '',
      STATUTS_ACTION[a.statut].label,
      a.livrable,
    ];
  });
  return [entete, ...lignes].map((l) => l.map(celluleCsv).join(';')).join('\r\n');
}

/* ---------- Pilotage ---------- */

/** Nombre de jours entre deux dates AAAA-MM-JJ (négatif si la date est passée). */
export function joursEntre(debut, fin) {
  const jour = (d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  return Math.round((jour(fin) - jour(debut)) / 86_400_000);
}

/** Points bloquants et conseils de chaque étape : l'état de préparation à l'audit. */
export function preparation(state, aujourdhui) {
  const compter = (points) => ({ alertes: points.filter((p) => p.niveau === 'alerte').length, conseils: points.filter((p) => p.niveau === 'conseil').length });
  return [
    { id: 'contexte', nom: 'Contexte', ...compter(controlesContexte(state)) },
    { id: 'ecarts', nom: "Analyse d'écarts", ...compter(controlesEcarts(state)) },
    { id: 'risques', nom: 'Risques', ...compter(controlesRisques(state)) },
    { id: 'applicabilite', nom: 'Applicabilité', ...compter(controlesApplicabilite(state)) },
    { id: 'plan', nom: "Plan d'action", ...compter(controlesPlan(state, aujourdhui)) },
  ];
}

/**
 * Couverture d'un référentiel (NIS2, DORA) par l'analyse d'écarts ISO 27001 :
 * taux de conformité des exigences ISO correspondantes et actions ouvertes qui les traitent.
 */
export function couvertureReferentiel(state, lignes) {
  return lignes.map((l) => {
    const st = statsExigences(l.refs.map((id) => EXIGENCES_PAR_ID[id]), state.ecarts);
    let etat = 'non-evalue';
    if (st.taux === 1) etat = 'couvert';
    else if (st.taux != null) etat = st.taux >= 0.5 ? 'partiel' : 'a-couvrir';
    const refs = new Set(l.refs);
    const actions = state.plan.actions.flatMap((a, i) => (a.statut !== 'terminee' && a.refs.some((r) => refs.has(r)) ? [refAction(i)] : []));
    return { ...l, taux: st.taux, etat, actions };
  });
}

/** Le référentiel DORA à suivre selon le rôle de l'organisation (étape 1), ou null. */
export function referentielDora(state) {
  if (state.organisation.roleDora === 'prestataire-tic') return { titre: 'Clauses que les clients financiers doivent inclure (article 30)', lignes: DORA_PRESTATAIRE };
  if (state.organisation.roleDora === 'entite-financiere') return { titre: 'Les cinq piliers de DORA', lignes: DORA_ENTITE };
  return null;
}

/** Les prochaines actions ouvertes, de la plus proche à la plus lointaine échéance. */
export function prochainesEcheances(state, aujourdhui, n = 5) {
  return state.plan.actions
    .map((a, i) => ({ a, ref: refAction(i) }))
    .filter(({ a }) => a.statut !== 'terminee' && a.echeance)
    .sort((x, y) => x.a.echeance.localeCompare(y.a.echeance))
    .slice(0, n)
    .map(({ a, ref }) => ({ ref, titre: a.titre, responsable: a.responsable, echeance: a.echeance, retard: enRetard(a, aujourdhui), priorite: prioriteAction(state, a).niveau }));
}

/** Résumé pour la direction, en phrases simples, à partir de toutes les étapes. */
export function syntheseDirection(state, aujourdhui) {
  const fmt = (t) => `${Math.round(t * 100)} %`;
  const s = (n, mot, pluriel = `${mot}s`) => `${n} ${n > 1 ? pluriel : mot}`;
  const nom = state.organisation.nom.trim() || "L'organisation";
  const phrases = [];

  const { jalon } = state.plan;
  if (jalon) {
    const jours = joursEntre(aujourdhui, jalon);
    const date = jalon.split('-').reverse().join('/');
    phrases.push(
      jours >= 0
        ? `${nom} vise la certification ISO 27001 avec un audit prévu le ${date}, dans ${jours > 60 ? `environ ${Math.round(jours / 30.4)} mois` : s(jours, 'jour')}.`
        : `${nom} visait un audit de certification le ${date} : cette date est dépassée.`,
    );
  } else phrases.push(`${nom} prépare la certification ISO 27001. La date de l'audit reste à fixer.`);

  const e = syntheseEcarts(state);
  if (e.tout.evaluees) {
    const ecarts = e.tout.partiel + e.tout['non-conforme'];
    phrases.push(
      `L'analyse d'écarts donne ${e.clauses.taux == null ? 'un taux encore inconnu' : fmt(e.clauses.taux)} de conformité sur les clauses du système de management et ${e.annexe.taux == null ? 'un taux encore inconnu' : fmt(e.annexe.taux)} sur les mesures de l'Annexe A, avec ${s(ecarts, 'écart')} à traiter.`,
    );
  } else phrases.push("L'analyse d'écarts n'a pas commencé.");

  const r = statsRisques(state);
  if (r.nb) {
    const graves = r.brut.critique + r.brut.eleve;
    const apres = r.residuel.critique + r.residuel.eleve;
    phrases.push(
      `${s(r.nb, 'risque identifié', 'risques identifiés')}, dont ${graves} élevé${graves > 1 ? 's' : ''} ou critique${graves > 1 ? 's' : ''} aujourd'hui. Avec les mesures prévues, ${apres ? `${apres} le resteraient` : 'aucun ne le resterait'}${r.horsSeuil ? `, et ${s(r.horsSeuil, 'risque reste', 'risques restent')} au-dessus du seuil sans être accepté${r.horsSeuil > 1 ? 's' : ''}` : ''}.`,
    );
  }

  const p = statsPlan(state, aujourdhui);
  if (p.nb) {
    phrases.push(
      `Le plan d'action compte ${s(p.nb, 'action')}, dont ${p.parPriorite[1]} prioritaire${p.parPriorite[1] > 1 ? 's' : ''}. ${p.parStatut.terminee} ${p.parStatut.terminee > 1 ? 'sont terminées' : 'est terminée'} et ${p.parStatut['en-cours']} en cours. ${p.enRetard ? `${s(p.enRetard, 'action est', 'actions sont')} en retard.` : "Aucune n'est en retard."}`,
    );
  }

  const nis2 = qualifierNis2(state.organisation);
  if (['essentielle', 'importante'].includes(nis2.statut)) {
    const c = couvertureReferentiel(state, NIS2_EXIGENCES);
    const couvertes = c.filter((x) => x.etat === 'couvert').length;
    const enPartie = c.filter((x) => x.etat === 'partiel').length;
    const sansAction = c.filter((x) => x.etat !== 'couvert' && !x.actions.length).length;
    phrases.push(
      `Au titre de NIS2 (entité ${nis2.statut}), ${couvertes ? `${couvertes} des ${c.length} exigences ${couvertes > 1 ? 'sont entièrement couvertes' : 'est entièrement couverte'}` : `aucune des ${c.length} exigences n'est encore entièrement couverte`} par le SMSI, ${enPartie} ${enPartie > 1 ? 'le sont' : "l'est"} en partie. ${sansAction ? `${s(sansAction, 'exigence non couverte n’a', 'exigences non couvertes n’ont')} pas d'action ouverte.` : "Les autres sont traitées par le plan d'action."}`,
    );
  }
  return phrases;
}

/* ---------- Validation des fichiers importés ---------- */

const texte = (v, max = LIMITES.texteCourt) => (typeof v === 'string' ? v.slice(0, max) : '');
const parmi = (v, autorises, defaut = '') => (typeof v === 'string' && Object.hasOwn(autorises, v) ? v : defaut);
const id = (v, prefixe) => (typeof v === 'string' && /^[a-z0-9-]{1,48}$/i.test(v) ? v : nouvelId(prefixe));
const nombre = (v, max) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const liste = (v, nettoyer) =>
  (Array.isArray(v) ? v : [])
    .filter((x) => x && typeof x === 'object' && !Array.isArray(x))
    .slice(0, LIMITES.elements)
    .map(nettoyer);

/** Ne reprend que les champs connus, avec types, listes de valeurs et longueurs contrôlés. */
export function nettoyerEtat(brut) {
  if (!brut || typeof brut !== 'object' || brut.app !== APP) {
    throw new Error("Fichier non reconnu : ce n'est pas un dossier Gouvernail.");
  }
  if (!Number.isInteger(brut.schema) || brut.schema > SCHEMA) {
    throw new Error("Ce dossier vient d'une version plus récente de Gouvernail.");
  }
  const etat = etatVide();
  const doc = brut.document ?? {};
  etat.document = { redacteur: texte(doc.redacteur), date: date(doc.date), version: texte(doc.version, 20) };

  const o = brut.organisation ?? {};
  etat.organisation = {
    nom: texte(o.nom),
    activite: texte(o.activite, LIMITES.texteLong),
    sites: texte(o.sites),
    hebergement: texte(o.hebergement),
    effectif: nombre(o.effectif, LIMITES.effectif),
    ca: nombre(o.ca, LIMITES.montant),
    bilan: nombre(o.bilan, LIMITES.montant),
    secteurNis2: NIS2_SECTEURS.some((s) => s.id === o.secteurNis2) ? o.secteurNis2 : '',
    roleDora: parmi(o.roleDora, ROLES_DORA),
    roleRgpd: parmi(o.roleRgpd, ROLES_RGPD),
    commentaire: texte(o.commentaire, LIMITES.texteLong),
  };
  if (etat.organisation.effectif != null) etat.organisation.effectif = Math.round(etat.organisation.effectif);

  etat.enjeux = liste(brut.enjeux, (e) => ({
    id: id(e.id, 'enj'),
    nature: parmi(e.nature, NATURES_ENJEU, 'externe'),
    categorie: parmi(e.categorie, CATEGORIES_ENJEU),
    description: texte(e.description, LIMITES.texteLong),
    effet: texte(e.effet, LIMITES.texteLong),
  }));
  etat.parties = liste(brut.parties, (p) => ({
    id: id(p.id, 'pi'),
    nom: texte(p.nom),
    attentes: texte(p.attentes, LIMITES.texteLong),
    traitement: parmi(p.traitement, TRAITEMENTS, 'oui'),
    justification: texte(p.justification, LIMITES.texteLong),
  }));
  const per = brut.perimetre ?? {};
  etat.perimetre.elements = liste(per.elements, (e) => ({
    id: id(e.id, 'per'),
    type: parmi(e.type, TYPES_PERIMETRE, 'activite'),
    nom: texte(e.nom, LIMITES.texteLong),
    statut: parmi(e.statut, STATUTS_PERIMETRE, 'inclus'),
    justification: texte(e.justification, LIMITES.texteLong),
  }));
  etat.perimetre.interfaces = liste(per.interfaces, (i) => ({
    id: id(i.id, 'itf'),
    tiers: texte(i.tiers),
    nature: texte(i.nature, LIMITES.texteLong),
    encadrement: texte(i.encadrement),
  }));

  // Ordre du référentiel ; identifiants inconnus ignorés ; « non applicable » refusé sur les clauses.
  const ecarts = brut.ecarts && typeof brut.ecarts === 'object' && !Array.isArray(brut.ecarts) ? brut.ecarts : {};
  for (const e of EXIGENCES) {
    const r = Object.hasOwn(ecarts, e.id) ? ecarts[e.id] : null;
    if (!r || typeof r !== 'object' || Array.isArray(r)) continue;
    etat.ecarts[e.id] = {
      statut: typeof r.statut === 'string' && statutPermis(e, r.statut) ? r.statut : '',
      constat: texte(r.constat, LIMITES.texteLong),
      preuves: texte(r.preuves, LIMITES.texteLong),
    };
  }

  const risques = brut.risques ?? {};
  const seuil = Number(risques.seuil);
  etat.risques.seuil = Object.hasOwn(SEUILS, String(seuil)) ? seuil : 6;
  const cote = (v) => (Number.isInteger(v) && v >= 1 && v <= 4 ? v : null);
  const refs = (v, filtre) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && Object.hasOwn(EXIGENCES_PAR_ID, x) && filtre(EXIGENCES_PAR_ID[x])))].slice(0, 40);
  etat.risques.liste = liste(risques.liste, (r) => {
    const c = r.criteres && typeof r.criteres === 'object' ? r.criteres : {};
    return {
      id: id(r.id, 'r'),
      titre: texte(r.titre),
      actif: texte(r.actif),
      menace: texte(r.menace),
      proprietaire: texte(r.proprietaire),
      criteres: Object.fromEntries(Object.keys(CRITERES).map((k) => [k, c[k] === true])),
      consequences: texte(r.consequences, LIMITES.texteLong),
      vulnerabilites: refs(r.vulnerabilites, () => true),
      gravite: cote(r.gravite),
      vraisemblance: cote(r.vraisemblance),
      traitement: parmi(r.traitement, TRAITEMENTS_RISQUE),
      mesures: refs(r.mesures, (e) => e.theme !== 'clauses'),
      graviteResiduelle: cote(r.graviteResiduelle),
      vraisemblanceResiduelle: cote(r.vraisemblanceResiduelle),
      accepte: r.accepte === true,
    };
  });

  // Déclaration d'applicabilité : mesures de l'Annexe A uniquement, dans l'ordre du référentiel.
  const applicabilite = brut.applicabilite && typeof brut.applicabilite === 'object' && !Array.isArray(brut.applicabilite) ? brut.applicabilite : {};
  for (const e of MESURES) {
    const d = Object.hasOwn(applicabilite, e.id) ? applicabilite[e.id] : null;
    if (!d || typeof d !== 'object' || Array.isArray(d)) continue;
    etat.applicabilite[e.id] = {
      decision: parmi(d.decision, DECISIONS),
      motifs: Object.keys(MOTIFS).filter((m) => Array.isArray(d.motifs) && d.motifs.includes(m)),
      justification: texte(d.justification, LIMITES.texteLong),
      document: texte(d.document),
    };
  }

  const plan = brut.plan && typeof brut.plan === 'object' && !Array.isArray(brut.plan) ? brut.plan : {};
  etat.plan.jalon = date(plan.jalon);
  etat.plan.actions = liste(plan.actions, (a) => ({
    id: id(a.id, 'pa'),
    titre: texte(a.titre),
    refs: refs(a.refs, () => true),
    responsable: texte(a.responsable),
    echeance: date(a.echeance),
    charge: nombre(a.charge, 1000),
    statut: parmi(a.statut, STATUTS_ACTION, 'a-faire'),
    livrable: texte(a.livrable, LIMITES.texteLong),
  }));
  return etat;
}

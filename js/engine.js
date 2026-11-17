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
  return etat;
}

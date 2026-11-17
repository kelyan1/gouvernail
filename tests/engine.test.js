import {
  etatVide,
  tailleEntreprise,
  qualifierNis2,
  listeFr,
  declarationPerimetre,
  controlesContexte,
  nettoyerEtat,
  syntheseEcarts,
  controlesEcarts,
  nouveauRisque,
  niveauRisque,
  matriceRisques,
  controlesRisques,
  statsRisques,
  LIMITES,
  MESURES,
  risquesParMesure,
  miseEnOeuvre,
  propositionApplicabilite,
  statsApplicabilite,
  controlesApplicabilite,
  celluleCsv,
  csvApplicabilite,
  nouvelleAction,
  ecartsACouvrir,
  couverturePlan,
  risquesAction,
  prioriteAction,
  genererActions,
  trimestre,
  statsPlan,
  controlesPlan,
  csvPlan,
  joursEntre,
  preparation,
  couvertureReferentiel,
  referentielDora,
  prochainesEcheances,
  syntheseDirection,
} from '../js/engine.js';
import { NIS2_EXIGENCES, DORA_PRESTATAIRE, DORA_ENTITE } from '../js/data/correspondances.js';
import { EXIGENCES } from '../js/data/iso27001.js';
import { DEMO } from '../js/data/demo.js';

const results = [];

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
  }
}

function eq(actual, expected, msg = '') {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg} attendu ${b}, obtenu ${a}`);
}

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}

function throws(fn, msg = '') {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error(`${msg} : une erreur était attendue`);
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const org = (champs) => ({ ...etatVide().organisation, ...champs });

/* ---------- Taille d'entreprise (recommandation 2003/361/CE) ---------- */

test('Taille : 49 salariés et 8 M€ de CA, petite entreprise', () => {
  eq(tailleEntreprise({ effectif: 49, ca: 8, bilan: 12 }).taille, 'petite');
});

test('Taille : moins de 50 salariés mais CA et bilan au-dessus de 10 M€, moyenne entreprise', () => {
  eq(tailleEntreprise({ effectif: 30, ca: 15, bilan: 12 }).taille, 'moyenne');
});

test('Taille : un seul critère financier sous le plafond suffit', () => {
  eq(tailleEntreprise({ effectif: 200, ca: 80, bilan: 40 }).taille, 'moyenne');
});

test('Taille : 250 salariés, grande entreprise quel que soit le CA', () => {
  eq(tailleEntreprise({ effectif: 250, ca: 5, bilan: 5 }).taille, 'grande');
});

test('Taille : moins de 250 salariés mais CA > 50 M€ et bilan > 43 M€, grande entreprise', () => {
  eq(tailleEntreprise({ effectif: 180, ca: 60, bilan: 50 }).taille, 'grande');
});

test("Taille : sans donnée financière, calcul sur l'effectif et résultat signalé partiel", () => {
  eq(tailleEntreprise({ effectif: 120, ca: null, bilan: null }), { taille: 'moyenne', partielle: true });
});

test("Taille : sans effectif, pas de calcul", () => {
  eq(tailleEntreprise({ effectif: null, ca: 20, bilan: 20 }), null);
});

/* ---------- Qualification NIS2 ---------- */

test('NIS2 : grande entreprise de l’annexe I, entité essentielle', () => {
  eq(qualifierNis2(org({ secteurNis2: 'energie', effectif: 900, ca: 300, bilan: 200 })).statut, 'essentielle');
});

test('NIS2 : moyenne entreprise de l’annexe I, entité importante', () => {
  eq(qualifierNis2(org({ secteurNis2: 'infra-numerique', effectif: 160, ca: 22, bilan: 16 })).statut, 'importante');
});

test('NIS2 : grande entreprise de l’annexe II, entité importante', () => {
  eq(qualifierNis2(org({ secteurNis2: 'alimentaire', effectif: 2000, ca: 500, bilan: 400 })).statut, 'importante');
});

test('NIS2 : petite entreprise, hors champ', () => {
  eq(qualifierNis2(org({ secteurNis2: 'sante', effectif: 20, ca: 3, bilan: 2 })).statut, 'hors-champ');
});

test('NIS2 : secteur hors annexes, hors champ', () => {
  eq(qualifierNis2(org({ secteurNis2: 'aucun', effectif: 5000, ca: 900, bilan: 900 })).statut, 'hors-champ');
});

test('NIS2 : administration publique, à confirmer selon la transposition', () => {
  eq(qualifierNis2(org({ secteurNis2: 'administration', effectif: 10 })).statut, 'a-confirmer');
});

test('NIS2 : secteur bancaire, DORA signalé en lex specialis', () => {
  const q = qualifierNis2(org({ secteurNis2: 'banque', effectif: 3000, ca: 900, bilan: 9000 }));
  eq(q.statut, 'essentielle');
  ok(q.notes.some((n) => n.includes('lex specialis')), 'note lex specialis absente');
});

test('NIS2 : secteur ou effectif manquant, qualification incomplète', () => {
  eq(qualifierNis2(org({})).statut, 'incomplet');
  eq(qualifierNis2(org({ secteurNis2: 'energie' })).statut, 'incomplet');
});

/* ---------- Déclaration de périmètre ---------- */

test('listeFr : virgules et « et » final', () => {
  eq(listeFr([]), '');
  eq(listeFr(['a']), 'a');
  eq(listeFr(['a', 'b']), 'a et b');
  eq(listeFr(['a', 'b', 'c']), 'a, b et c');
});

test("Déclaration : rien à rédiger sans activité incluse", () => {
  eq(declarationPerimetre(etatVide()), null);
});

test('Déclaration : phrase complète et exclusions justifiées sur l’exemple', () => {
  const d = declarationPerimetre(nettoyerEtat(clone(DEMO)));
  ok(d.texte.startsWith("Le système de management de la sécurité de l'information de Néréide Solutions couvre la conception"), d.texte);
  ok(d.texte.includes('depuis le siège de Nantes et les postes de travail en télétravail'), d.texte);
  ok(d.texte.endsWith('.'), 'la phrase doit se terminer par un point');
  eq(d.exclusions.length, 2);
  ok(d.exclusions[0].startsWith("l'agence commerciale de Lyon ("), d.exclusions[0]);
});

/* ---------- Contrôles de l'auditeur ---------- */

test('Contrôles : un dossier vide remonte les points bloquants des clauses 4.1 à 4.3', () => {
  const points = controlesContexte(etatVide());
  for (const clause of ['4.1', '4.2', '4.3']) {
    ok(points.some((p) => p.niveau === 'alerte' && p.clause === clause), `alerte ${clause} manquante`);
  }
});

test('Contrôles : l’enjeu climatique (amendement 2024) est exigé', () => {
  const e = nettoyerEtat(clone(DEMO));
  e.enjeux = e.enjeux.filter((x) => x.categorie !== 'climat');
  ok(controlesContexte(e).some((p) => p.message.includes('changement climatique')), 'contrôle climat absent');
});

test('Contrôles : une exclusion non justifiée est signalée', () => {
  const e = nettoyerEtat(clone(DEMO));
  e.perimetre.elements.find((x) => x.statut === 'exclu').justification = '  ';
  ok(controlesContexte(e).some((p) => p.niveau === 'alerte' && p.message.includes('exclusion')), 'exclusion non signalée');
});

test('Contrôles : exigence prise en charge en partie sans justification', () => {
  const e = nettoyerEtat(clone(DEMO));
  e.parties[0].traitement = 'non';
  ok(controlesContexte(e).some((p) => p.message.includes('sans justification')), 'justification non exigée');
});

test("Contrôles : l'exemple ne garde qu'un conseil, l'interface de Lyon sans encadrement", () => {
  const points = controlesContexte(nettoyerEtat(clone(DEMO)));
  eq(points.length, 1, 'nombre de points');
  eq(points[0].niveau, 'conseil');
});

/* ---------- Validation des imports ---------- */

test("Import : l'exemple passe la validation sans perte", () => {
  eq(nettoyerEtat(clone(DEMO)), DEMO);
});

test('Import : un fichier étranger est refusé', () => {
  throws(() => nettoyerEtat({ schema: 1 }), 'sans marqueur');
  throws(() => nettoyerEtat({ app: 'boussole', schema: 1 }), 'autre application');
  throws(() => nettoyerEtat(null), 'null');
  throws(() => nettoyerEtat({ app: 'gouvernail', schema: 99 }), 'version future');
});

test('Import : champs inconnus ignorés, valeurs hors liste remplacées', () => {
  const brut = clone(DEMO);
  brut.pirate = '<script>';
  brut.organisation.secteurNis2 = 'inexistant';
  brut.organisation.roleDora = '__proto__';
  brut.enjeux[0].nature = 'autre';
  brut.enjeux[0].onclick = 'alert(1)';
  const e = nettoyerEtat(brut);
  eq(e.pirate, undefined);
  eq(e.organisation.secteurNis2, '');
  eq(e.organisation.roleDora, '');
  eq(e.enjeux[0].nature, 'externe');
  eq(e.enjeux[0].onclick, undefined);
});

test('Import : textes tronqués, nombres bornés, listes plafonnées', () => {
  const brut = clone(DEMO);
  brut.organisation.nom = 'x'.repeat(5000);
  brut.organisation.effectif = -5;
  brut.organisation.ca = 'beaucoup';
  brut.organisation.bilan = 1e12;
  brut.enjeux = Array.from({ length: 500 }, () => clone(DEMO.enjeux[0]));
  brut.parties = 'pas une liste';
  const e = nettoyerEtat(brut);
  eq(e.organisation.nom.length, LIMITES.texteCourt);
  eq(e.organisation.effectif, null);
  eq(e.organisation.ca, null);
  eq(e.organisation.bilan, null);
  eq(e.enjeux.length, LIMITES.elements);
  eq(e.parties, []);
});

test('Import : identifiants invalides régénérés', () => {
  const brut = clone(DEMO);
  brut.enjeux[0].id = '"><img src=x>';
  const e = nettoyerEtat(brut);
  ok(/^enj-[a-z0-9]+$/.test(e.enjeux[0].id), e.enjeux[0].id);
});

/* ---------- Référentiel ISO 27001 ---------- */

test('Référentiel : 25 exigences de clauses et 93 mesures (37, 8, 14, 34)', () => {
  const compte = (t) => EXIGENCES.filter((e) => e.theme === t).length;
  eq([compte('clauses'), compte('A5'), compte('A6'), compte('A7'), compte('A8')], [25, 37, 8, 14, 34]);
});

test('Référentiel : identifiants uniques', () => {
  eq(new Set(EXIGENCES.map((e) => e.id)).size, EXIGENCES.length);
});

test('Référentiel : les 11 nouvelles mesures de 2022 sont signalées', () => {
  eq(
    EXIGENCES.filter((e) => e.nouvelle && e.theme !== 'clauses').map((e) => e.id),
    ['A.5.7', 'A.5.23', 'A.5.30', 'A.7.4', 'A.8.9', 'A.8.10', 'A.8.11', 'A.8.12', 'A.8.16', 'A.8.23', 'A.8.28'],
  );
});

/* ---------- Analyse d'écarts ---------- */

const avecEcarts = (ecarts) => ({ ...etatVide(), ecarts });

test('Écarts : conforme 1, partiel 0,5, non conforme 0, non applicable exclu', () => {
  const s = syntheseEcarts(
    avecEcarts({
      'A.6.1': { statut: 'conforme', constat: '', preuves: 'x' },
      'A.6.2': { statut: 'partiel', constat: 'x', preuves: '' },
      'A.6.3': { statut: 'non-conforme', constat: 'x', preuves: '' },
      'A.6.4': { statut: 'na', constat: 'x', preuves: '' },
    }),
  );
  const a6 = s.parTheme.find((t) => t.theme.id === 'A6');
  eq([a6.evaluees, a6.na], [4, 1]);
  ok(Math.abs(a6.taux - 0.5) < 1e-9, `taux ${a6.taux}`);
});

test('Écarts : sans évaluation, pas de taux', () => {
  eq(syntheseEcarts(etatVide()).tout.taux, null);
});

test("Écarts : l'exemple évalue les 118 exigences", () => {
  const s = syntheseEcarts(nettoyerEtat(clone(DEMO)));
  eq([s.tout.evaluees, s.tout.total, s.annexe.na], [118, 118, 2]);
  ok(s.clauses.taux < s.annexe.taux, 'la gouvernance doit être plus faible que la technique');
});

test("Écarts : l'exemple ne déclenche aucun point de l'auditeur", () => {
  eq(controlesEcarts(nettoyerEtat(clone(DEMO))), []);
});

test("Écarts : un dossier vide signale ce qui reste à évaluer, par ensemble", () => {
  const points = controlesEcarts(etatVide());
  eq(points.length, 5);
  ok(points[0].message.startsWith('25 exigences'), points[0].message);
});

test('Écarts : exclusion sans justification, ou indéfendable, signalée', () => {
  const pts = controlesEcarts(
    avecEcarts({
      'A.7.6': { statut: 'na', constat: ' ', preuves: '' },
      'A.5.24': { statut: 'na', constat: 'Pas besoin', preuves: '' },
    }),
  ).filter((p) => p.niveau === 'alerte');
  eq(pts.map((p) => p.clause), ['A.5.24', 'A.7.6']);
});

test('Écarts : exclure la protection des données alors que des données personnelles sont traitées', () => {
  const e = avecEcarts({ 'A.5.34': { statut: 'na', constat: 'Hors sujet', preuves: '' } });
  e.organisation.roleRgpd = 'sous-traitant';
  ok(controlesEcarts(e).some((p) => p.clause === 'A.5.34' && p.niveau === 'alerte'), 'incohérence non signalée');
});

test('Écarts : conforme sans preuve et écart sans constat donnent un conseil', () => {
  const pts = controlesEcarts(
    avecEcarts({
      'A.8.1': { statut: 'conforme', constat: '', preuves: '' },
      'A.8.2': { statut: 'non-conforme', constat: '', preuves: '' },
    }),
  ).filter((p) => p.clause.startsWith('A.8.'));
  eq(pts.map((p) => p.niveau), ['conseil', 'conseil']);
});

test('Import : « non applicable » refusé sur une clause, identifiants inconnus ignorés', () => {
  const brut = clone(DEMO);
  brut.ecarts['9.2'] = { statut: 'na', constat: 'Pas le temps', preuves: '' };
  brut.ecarts['A.9.9'] = { statut: 'conforme', constat: '', preuves: '' };
  brut.ecarts['__proto__'] = { statut: 'conforme' };
  brut.ecarts['A.8.1'] = { statut: 'excellent', constat: 42, preuves: ['x'] };
  const e = nettoyerEtat(brut);
  eq(e.ecarts['9.2'].statut, '');
  eq(Object.hasOwn(e.ecarts, 'A.9.9'), false);
  eq(e.ecarts['A.8.1'], { statut: '', constat: '', preuves: '' });
  eq(Object.keys(e.ecarts).length, 118);
});

/* ---------- Registre des risques ---------- */

const avecRisques = (liste, seuil = 6) => ({ ...etatVide(), risques: { seuil, liste } });
const risqueComplet = (champs = {}) => ({
  ...nouveauRisque(),
  titre: 'Scénario',
  proprietaire: 'Propriétaire',
  gravite: 3,
  vraisemblance: 3,
  traitement: 'reduire',
  mesures: ['A.8.13'],
  graviteResiduelle: 3,
  vraisemblanceResiduelle: 1,
  accepte: true,
  ...champs,
});

test('Risques : score = gravité × vraisemblance et niveaux', () => {
  eq(niveauRisque(1, 3), { score: 3, niveau: 'faible' });
  eq(niveauRisque(2, 2), { score: 4, niveau: 'modere' });
  eq(niveauRisque(2, 3), { score: 6, niveau: 'modere' });
  eq(niveauRisque(2, 4), { score: 8, niveau: 'eleve' });
  eq(niveauRisque(3, 3), { score: 9, niveau: 'eleve' });
  eq(niveauRisque(4, 3), { score: 12, niveau: 'critique' });
  eq(niveauRisque(null, 3), null);
});

test('Risques : placement sur la carte de chaleur, brute et résiduelle', () => {
  const liste = [risqueComplet({ gravite: 4, vraisemblance: 3 }), risqueComplet({ gravite: 4, vraisemblance: 3, graviteResiduelle: 2, vraisemblanceResiduelle: 2 })];
  eq(matriceRisques(liste)[3][2], ['R1', 'R2']);
  eq(matriceRisques(liste, true)[2][0], ['R1']);
  eq(matriceRisques(liste, true)[1][1], ['R2']);
});

test("Risques : un risque complet ne déclenche aucune remarque", () => {
  eq(controlesRisques(avecRisques([risqueComplet()])), []);
});

test('Risques : registre vide signalé sur la clause 6.1.2', () => {
  const p = controlesRisques(etatVide());
  eq([p.length, p[0].niveau, p[0].clause], [1, 'alerte', '6.1.2']);
});

test('Risques : propriétaire manquant et réduction sans mesure', () => {
  const p = controlesRisques(avecRisques([risqueComplet({ proprietaire: ' ', mesures: [] })]));
  eq(p.filter((x) => x.niveau === 'alerte').length, 2);
});

test('Risques : résiduel supérieur au brut refusé', () => {
  const p = controlesRisques(avecRisques([risqueComplet({ graviteResiduelle: 4, vraisemblanceResiduelle: 4 })]));
  ok(p.some((x) => x.message.includes('ne peut pas dépasser')), 'incohérence non signalée');
});

test("Risques : résiduel au-dessus du seuil, alerte s'il n'est pas accepté, conseil sinon", () => {
  const hors = { gravite: 4, vraisemblance: 3, graviteResiduelle: 3, vraisemblanceResiduelle: 3 };
  eq(controlesRisques(avecRisques([risqueComplet({ ...hors, accepte: false })])).map((x) => x.niveau), ['alerte']);
  eq(controlesRisques(avecRisques([risqueComplet({ ...hors, accepte: true })])).map((x) => x.niveau), ['conseil']);
  eq(controlesRisques(avecRisques([risqueComplet({ ...hors, accepte: false })], 9)), []);
});

test("Risques : mesure retenue mais déclarée non applicable à l'étape 2", () => {
  const e = avecRisques([risqueComplet({ mesures: ['A.8.30'] })]);
  e.ecarts['A.8.30'] = { statut: 'na', constat: 'Aucun développement externalisé', preuves: '' };
  ok(controlesRisques(e).some((x) => x.niveau === 'alerte' && x.message.startsWith('A.8.30')), 'incohérence non signalée');
});

test("Risques : l'exemple ne garde qu'un conseil sur les non-conformités non reliées", () => {
  const e = nettoyerEtat(clone(DEMO));
  const p = controlesRisques(e);
  eq(p.map((x) => [x.niveau, x.clause]), [['conseil', 'A']]);
  const s = statsRisques(e);
  eq([s.nb, s.horsSeuil, s.brut.critique, s.residuel.critique + s.residuel.eleve], [11, 0, 3, 0]);
});

test('Import : risques nettoyés (cotations, références, seuil, traitement)', () => {
  const brut = clone(DEMO);
  brut.risques.seuil = 5;
  Object.assign(brut.risques.liste[0], {
    gravite: 7,
    vraisemblance: '3',
    traitement: 'ignorer',
    mesures: ['A.8.13', 'A.8.13', '6.1.2', 'A.99.1', 42],
    vulnerabilites: ['A.8.7', '<img>'],
    criteres: { d: 'oui', i: true, x: true },
    accepte: 'true',
  });
  const r = nettoyerEtat(brut);
  const r1 = r.risques.liste[0];
  eq(r.risques.seuil, 6);
  eq([r1.gravite, r1.vraisemblance, r1.traitement, r1.accepte], [null, null, '', false]);
  eq(r1.mesures, ['A.8.13']);
  eq(r1.vulnerabilites, ['A.8.7']);
  eq(r1.criteres, { d: false, i: true, c: false });
});

test('Import : un dossier sans registre des risques reste valide', () => {
  const brut = clone(DEMO);
  delete brut.risques;
  eq(nettoyerEtat(brut).risques, { seuil: 6, liste: [] });
});

/* ---------- Déclaration d'applicabilité ---------- */

const demoNettoyee = () => nettoyerEtat(clone(DEMO));

test('DdA : 93 mesures, sans les clauses', () => {
  eq(MESURES.length, 93);
  ok(MESURES.every((e) => e.id.startsWith('A.')), 'une clause s’est glissée dans les mesures');
});

test('DdA : risques déduits du registre (R1 et R9 retiennent A.5.24)', () => {
  const m = risquesParMesure(demoNettoyee());
  eq(m['A.5.24'], ['R1', 'R9']);
  eq(m['A.7.6'], undefined);
});

test('DdA : mise en œuvre lue dans l’analyse d’écarts', () => {
  const s = demoNettoyee();
  eq(miseEnOeuvre(s, 'A.5.17'), 'conforme');
  eq(miseEnOeuvre(s, 'A.7.6'), 'na');
  eq(miseEnOeuvre(etatVide(), 'A.5.17'), 'non-evaluee');
});

test('DdA : la démo couvre les 93 mesures, 91 retenues, 2 exclues, sans point bloquant', () => {
  const s = demoNettoyee();
  const st = statsApplicabilite(s);
  eq([st.retenues, st.exclues, st.sansDecision], [91, 2, 0]);
  eq(controlesApplicabilite(s), []);
});

test('DdA : proposition à partir de l’étape 2, sans toucher aux décisions prises', () => {
  const s = etatVide();
  s.ecarts['A.7.6'] = { statut: 'na', constat: 'Pas de zone sécurisée', preuves: '' };
  s.applicabilite['A.5.1'] = { decision: 'exclue', motifs: [], justification: 'test', document: '' };
  const { applicabilite, ajouts } = propositionApplicabilite(s);
  eq(ajouts, 92);
  eq(applicabilite['A.5.1'].decision, 'exclue');
  eq([applicabilite['A.7.6'].decision, applicabilite['A.7.6'].justification], ['exclue', 'Pas de zone sécurisée']);
  eq(applicabilite['A.8.13'].decision, 'retenue');
  eq(s.applicabilite['A.8.13'], undefined, 'l’état d’origine ne doit pas être modifié');
});

test('DdA : mesures sans décision signalées', () => {
  const pts = controlesApplicabilite(etatVide());
  ok(pts.some((p) => p.niveau === 'alerte' && p.message.startsWith('93 mesures sans décision')), 'alerte attendue');
});

test('DdA : exclusion d’une mesure utilisée par un risque', () => {
  const s = demoNettoyee();
  s.applicabilite['A.8.13'].decision = 'exclue';
  s.applicabilite['A.8.13'].justification = 'test';
  const pts = controlesApplicabilite(s).filter((p) => p.clause === 'A.8.13');
  ok(pts.some((p) => p.niveau === 'alerte' && p.message.includes('R1')), 'alerte attendue sur R1');
  ok(pts.some((p) => p.niveau === 'conseil'), 'conseil attendu : la mesure est déjà en partie appliquée');
});

test('DdA : exclusions indéfendables ou sans justification', () => {
  const s = demoNettoyee();
  s.applicabilite['A.6.3'].decision = 'exclue';
  s.applicabilite['A.5.34'].decision = 'exclue';
  s.applicabilite['A.7.6'].justification = ' ';
  const msgs = controlesApplicabilite(s).filter((p) => p.niveau === 'alerte').map((p) => `${p.clause} ${p.message}`);
  ok(msgs.some((m) => m.startsWith('A.6.3 Exclusion difficile')), 'A.6.3 non excluable');
  ok(msgs.some((m) => m.startsWith('A.5.34 Exclusion incohérente')), 'A.5.34 et RGPD');
  ok(msgs.some((m) => m.startsWith('A.7.6 Mesure exclue sans justification')), 'justification vide');
});

test('DdA : mesure retenue sans aucune raison, puis retenue alors que non applicable à l’étape 2', () => {
  const s = demoNettoyee();
  s.applicabilite['A.7.1'].motifs = [];
  s.applicabilite['A.8.30'].decision = 'retenue';
  const pts = controlesApplicabilite(s);
  ok(pts.some((p) => p.niveau === 'conseil' && p.message.startsWith('2 mesures retenues sans justification')), 'A.7.1 et A.8.30 sans raison');
  ok(pts.some((p) => p.clause === 'A.8.30' && p.niveau === 'alerte'), 'incohérence avec l’étape 2');
});

test('DdA : export CSV avec cellules neutralisées pour les tableurs', () => {
  eq(celluleCsv('=1+1'), `"'=1+1"`);
  eq(celluleCsv('-cmd'), `"'-cmd"`);
  eq(celluleCsv('dit "oui"'), '"dit ""oui"""');
  const lignes = csvApplicabilite(demoNettoyee()).split('\r\n');
  eq(lignes.length, 94);
  ok(lignes[0].startsWith('"Mesure";"Intitulé";"Décision"'), 'en-tête');
  ok(lignes.find((l) => l.startsWith('"A.8.13"')).includes('Risques R1'), 'risques dans la justification');
  ok(lignes.find((l) => l.startsWith('"A.7.6"')).includes('"Exclue"'), 'exclusion');
});

test('Import : déclaration d’applicabilité nettoyée', () => {
  const brut = clone(DEMO);
  brut.applicabilite['A.5.1'] = { decision: 'peut-etre', motifs: ['legal', 'legal', 'x', 3], justification: 42, document: 'Doc' };
  brut.applicabilite['4.1'] = { decision: 'exclue' };
  brut.applicabilite['A.99.1'] = { decision: 'exclue' };
  const r = nettoyerEtat(brut);
  eq(r.applicabilite['A.5.1'], { decision: '', motifs: ['legal'], justification: '', document: 'Doc' });
  eq([r.applicabilite['4.1'], r.applicabilite['A.99.1']], [undefined, undefined]);
  delete brut.applicabilite;
  eq(nettoyerEtat(brut).applicabilite, {});
});

/* ---------- Plan d'action ---------- */

const JOUR = '2026-11-17';

test('Plan : écarts à couvrir = partiels et non conformes, sauf les mesures exclues', () => {
  const s = demoNettoyee();
  eq(ecartsACouvrir(s).length, 103);
  s.applicabilite['A.7.10'].decision = 'exclue';
  eq(ecartsACouvrir(s).length, 102);
});

test('Plan : la démo couvre les 103 écarts avec 21 actions', () => {
  const s = demoNettoyee();
  const c = couverturePlan(s);
  eq([s.plan.actions.length, c.aCouvrir, c.couverts, c.nonCouverts], [21, 103, 103, []]);
});

test('Plan : risques réduits par une action (mesures et vulnérabilités)', () => {
  const s = demoNettoyee();
  eq(risquesAction(s, { refs: ['A.8.13'] }).map((r) => r.ref), ['R1']);
  eq(risquesAction(s, { refs: ['A.5.11'] }).map((r) => r.ref), ['R8']);
  eq(risquesAction(s, { refs: ['A.7.14'] }), []);
});

test('Plan : priorité P1 pour une clause, avec sa raison', () => {
  const p = prioriteAction(demoNettoyee(), { refs: ['9.2'] });
  eq(p.niveau, 1);
  ok(p.raisons[0].includes('obligatoire pour la certification'), p.raisons[0]);
});

test('Plan : P1 pour un risque critique, P2 pour un risque élevé ou une obligation, P3 sinon', () => {
  const s = demoNettoyee();
  const r1 = prioriteAction(s, { refs: ['A.8.13'] });
  eq(r1.niveau, 1);
  ok(r1.raisons.some((x) => x.startsWith('Réduit R1')), 'R1 cité');
  eq(prioriteAction(s, { refs: ['A.5.34'] }).niveau, 2);
  eq(prioriteAction(s, { refs: ['A.8.25'] }), { niveau: 2, raisons: ['Réduit R6 (élevé)', 'Obligation légale ou contractuelle (A.8.25)'] });
  eq(prioriteAction(s, { refs: ['A.7.14'] }), { niveau: 3, raisons: [] });
});

test('Plan : génération d’une action par écart non couvert, sans toucher aux autres', () => {
  const s = demoNettoyee();
  s.plan.actions.splice(20, 1);
  const { actions, ajouts } = genererActions(s);
  eq(ajouts, 6);
  eq(actions.length, 26);
  eq(actions[20].refs, ['A.7.1']);
  ok(actions[20].titre.startsWith('Compléter : périmètres'), actions[20].titre);
});

test('Plan : trimestres', () => {
  eq([trimestre('2027-01-31'), trimestre('2027-06-30'), trimestre('2027-12-15'), trimestre('')], ['T1 2027', 'T2 2027', 'T4 2027', null]);
});

test('Plan : statistiques de la démo', () => {
  const st = statsPlan(demoNettoyee(), JOUR);
  eq([st.nb, st.parStatut.terminee, st.parStatut['en-cours'], st.enRetard], [21, 1, 3, 0]);
  eq(st.charge, 169);
  eq(st.resteACharge, 161);
  eq(st.calendrier[0].trimestre, 'T1 2027');
  eq(st.calendrier.at(-1).trimestre, 'T1 2028');
});

test('Plan : la démo ne relève qu’un conseil (action terminée, écarts encore ouverts)', () => {
  const pts = controlesPlan(demoNettoyee(), JOUR);
  eq(pts.length, 1);
  eq([pts[0].niveau, pts[0].clause], ['conseil', 'PA11']);
});

test('Plan : responsable manquant, retard et action prioritaire après l’audit', () => {
  const s = demoNettoyee();
  Object.assign(s.plan.actions[2], { responsable: '', echeance: '2026-10-01' });
  s.plan.actions[6].echeance = '2028-09-30';
  const pts = controlesPlan(s, JOUR).filter((p) => p.niveau === 'alerte').map((p) => `${p.clause} ${p.message}`);
  ok(pts.some((m) => m.startsWith('PA3 Aucun responsable')), 'responsable');
  ok(pts.some((m) => m.startsWith('PA3 En retard : échéance du 01/10/2026')), 'retard');
  ok(pts.some((m) => m.startsWith('PA7 Action prioritaire prévue après')), 'après l’audit');
});

test('Plan : aucun plan alors qu’il y a des écarts', () => {
  const s = demoNettoyee();
  s.plan.actions = [];
  const pts = controlesPlan(s, JOUR);
  eq(pts.map((p) => p.niveau), ['alerte']);
});

test('Plan : export CSV', () => {
  const lignes = csvPlan(demoNettoyee()).split('\r\n');
  eq(lignes.length, 22);
  ok(lignes[11].startsWith('"PA11";"Mettre en place des sauvegardes isolées'), lignes[11]);
  ok(lignes[11].includes('"Terminée"'), 'statut');
});

test('Import : plan d’action nettoyé', () => {
  const brut = clone(DEMO);
  Object.assign(brut.plan.actions[0], { refs: ['4.1', '4.1', 'A.99', 7], statut: 'abandonnee', charge: -3, echeance: '31/01/2027' });
  brut.plan.jalon = 'bientôt';
  const r = nettoyerEtat(brut);
  const a = r.plan.actions[0];
  eq([a.refs, a.statut, a.charge, a.echeance, r.plan.jalon], [['4.1'], 'a-faire', null, '', '']);
  delete brut.plan;
  eq(nettoyerEtat(brut).plan, { jalon: '', actions: [] });
  eq(nouvelleAction().statut, 'a-faire');
});

/* ---------- Pilotage ---------- */

test('Pilotage : jours entre deux dates, années bissextiles comprises', () => {
  eq([joursEntre('2026-11-17', '2028-05-15'), joursEntre('2028-02-28', '2028-03-01'), joursEntre('2027-01-02', '2027-01-01')], [545, 2, -1]);
});

test('Pilotage : correspondances valides (exigences ISO existantes)', () => {
  const toutes = [...NIS2_EXIGENCES, ...DORA_PRESTATAIRE, ...DORA_ENTITE];
  ok(toutes.every((l) => l.refs.length && l.refs.every((id) => EXIGENCES.some((e) => e.id === id))), 'référence inconnue');
  eq(new Set(toutes.map((l) => l.id)).size, toutes.length);
  eq(NIS2_EXIGENCES.filter((l) => l.article.startsWith('Art. 21')).length, 10);
});

test('Pilotage : la démo n’a aucun point bloquant, trois conseils', () => {
  const prep = preparation(demoNettoyee(), JOUR);
  eq(prep.map((x) => x.alertes), [0, 0, 0, 0, 0]);
  eq(prep.map((x) => x.conseils), [1, 0, 1, 0, 1]);
});

test('Pilotage : couverture d’un référentiel', () => {
  const s = demoNettoyee();
  const h = couvertureReferentiel(s, NIS2_EXIGENCES).find((l) => l.id === 'nis2-21h');
  eq([h.etat, h.taux, h.actions], ['partiel', 0.5, ['PA18']]);
  s.ecarts['A.8.24'].statut = 'conforme';
  eq(couvertureReferentiel(s, NIS2_EXIGENCES).find((l) => l.id === 'nis2-21h').etat, 'couvert');
  eq(couvertureReferentiel(etatVide(), NIS2_EXIGENCES)[0].etat, 'non-evalue');
});

test('Pilotage : référentiel DORA selon le rôle de l’étape 1', () => {
  const s = demoNettoyee();
  eq(referentielDora(s).lignes, DORA_PRESTATAIRE);
  s.organisation.roleDora = 'entite-financiere';
  eq(referentielDora(s).lignes, DORA_ENTITE);
  s.organisation.roleDora = 'aucun';
  eq(referentielDora(s), null);
});

test('Pilotage : prochaines échéances, sans les actions terminées', () => {
  eq(prochainesEcheances(demoNettoyee(), JOUR).map((x) => x.ref), ['PA1', 'PA2', 'PA3', 'PA9', 'PA6']);
});

test('Pilotage : synthèse pour la direction', () => {
  const t = syntheseDirection(demoNettoyee(), JOUR);
  eq(t.length, 5);
  ok(t[0].includes('dans environ 18 mois'), t[0]);
  ok(t[1].includes('22 %') && t[1].includes('42 %') && t[1].includes('103 écarts'), t[1]);
  ok(t[3].includes('21 actions, dont 15 prioritaires'), t[3]);
  ok(t[4].startsWith('Au titre de NIS2 (entité importante), aucune des 12 exigences'), t[4]);
});

test('Pilotage : synthèse d’un dossier vide', () => {
  eq(syntheseDirection(etatVide(), JOUR), [
    "L'organisation prépare la certification ISO 27001. La date de l'audit reste à fixer.",
    "L'analyse d'écarts n'a pas commencé.",
  ]);
});

export default results;

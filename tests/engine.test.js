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
  LIMITES,
} from '../js/engine.js';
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

export default results;

import {
  etatVide,
  tailleEntreprise,
  qualifierNis2,
  listeFr,
  declarationPerimetre,
  controlesContexte,
  nettoyerEtat,
  LIMITES,
} from '../js/engine.js';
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

export default results;

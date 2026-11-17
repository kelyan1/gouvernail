import {
  NIS2_SECTEURS,
  NIS2_STATUTS,
  NIS2_OBLIGATIONS,
  TAILLES,
  ROLES_DORA,
  ROLES_RGPD,
  NATURES_ENJEU,
  CATEGORIES_ENJEU,
  TRAITEMENTS,
  TYPES_PERIMETRE,
  STATUTS_PERIMETRE,
} from './data/reglementaire.js';
import {
  etatVide,
  nettoyerEtat,
  qualifierNis2,
  declarationPerimetre,
  controlesContexte,
  nouvelEnjeu,
  nouvellePartie,
  nouvelElement,
  nouvelleInterface,
  LIMITES,
  syntheseEcarts,
  controlesEcarts,
  reponseVide,
  statutPermis,
  nouveauRisque,
  niveauBrut,
  niveauResiduel,
  refRisque,
  matriceRisques,
  statsRisques,
  controlesRisques,
  niveauRisque,
  MESURES,
  decisionVide,
  risquesParMesure,
  miseEnOeuvre,
  propositionApplicabilite,
  statsApplicabilite,
  controlesApplicabilite,
  csvApplicabilite,
  nouvelleAction,
  refAction,
  dateDuJour,
  ecartsACouvrir,
  couverturePlan,
  risquesAction,
  prioriteAction,
  genererActions,
  enRetard,
  statsPlan,
  controlesPlan,
  csvPlan,
  joursEntre,
  preparation,
  couvertureReferentiel,
  referentielDora,
  prochainesEcheances,
  syntheseDirection,
} from './engine.js';
import { THEMES, EXIGENCES, EXIGENCES_PAR_ID, STATUTS } from './data/iso27001.js';
import { GRAVITES, VRAISEMBLANCES, NIVEAUX, SEUILS, TRAITEMENTS_RISQUE, CRITERES } from './data/risques.js';
import { DECISIONS, MOTIFS, MISE_EN_OEUVRE } from './data/applicabilite.js';
import { STATUTS_ACTION, PRIORITES } from './data/plan.js';
import { NIS2_EXIGENCES, ETATS_COUVERTURE } from './data/correspondances.js';
import { h, mount } from './dom.js';
import { DEMO } from './data/demo.js';

const CLE_STOCKAGE = 'gouvernail:etat';
const TAILLE_MAX_IMPORT = 1024 * 1024;

const ETAPES = [
  { id: 'contexte', nom: 'Contexte', prete: true },
  { id: 'ecarts', nom: "Analyse d'écarts", prete: true },
  { id: 'risques', nom: 'Risques', prete: true },
  { id: 'applicabilite', nom: 'Applicabilité', prete: true },
  { id: 'plan', nom: "Plan d'action", prete: true },
  { id: 'pilotage', nom: 'Pilotage', prete: true },
];

let etat = charger();

/* ---------- Persistance (navigateur uniquement) ---------- */

function charger() {
  try {
    const brut = localStorage.getItem(CLE_STOCKAGE);
    if (brut) return nettoyerEtat(JSON.parse(brut));
  } catch {
    /* stockage indisponible ou corrompu : on repart d'un dossier vide */
  }
  return etatVide();
}

function enregistrer() {
  try {
    localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat));
  } catch {
    /* navigation privée : le dossier reste en mémoire */
  }
}

/** Après chaque saisie : on enregistre, puis on recalcule les zones dérivées. */
const derivees = new Set();
function changer() {
  enregistrer();
  for (const maj of derivees) maj();
}

/* ---------- Formats ---------- */

const fmtEntier = new Intl.NumberFormat('fr-FR');
const fmtMontant = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/* ---------- Composants ---------- */

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function champ({ label, valeur, auChangement, type = 'text', multiligne = false, placeholder, max = LIMITES.texteCourt, large = false, attrs = {} }) {
  const commun = {
    placeholder: placeholder ?? null,
    oninput: (e) => {
      auChangement(e.target.value);
      changer();
    },
    ...attrs,
  };
  const saisie = multiligne
    ? h('textarea', { rows: Math.min(5, Math.max(2, Math.ceil(String(valeur ?? '').length / 90))), maxlength: max, value: valeur ?? '', ...commun })
    : h('input', { type, maxlength: type === 'text' ? max : null, value: valeur ?? '', ...commun });
  return h('label', { class: `field${large ? ' field-wide' : ''}` }, h('span', {}, label), saisie);
}

function liste({ label, valeur, options, auChangement, large = false }) {
  return h(
    'label',
    { class: `field${large ? ' field-wide' : ''}` },
    h('span', {}, label),
    h(
      'select',
      {
        value: valeur,
        onchange: (e) => {
          auChangement(e.target.value);
          changer();
        },
      },
      Object.entries(options).map(([cle, libelle]) => h('option', { value: cle }, typeof libelle === 'string' ? libelle : libelle.label)),
    ),
  );
}

/** Champ numérique : vide = non renseigné, sinon borné entre 0 et max. */
function champNombre({ label, cle, max, entier = false, suffixe }) {
  return champ({
    label: suffixe ? `${label} (${suffixe})` : label,
    type: 'number',
    valeur: etat.organisation[cle] ?? '',
    attrs: { min: 0, max, step: entier ? 1 : 0.1, inputmode: entier ? 'numeric' : 'decimal' },
    auChangement: (v) => {
      const n = Number(v);
      etat.organisation[cle] = v === '' || !Number.isFinite(n) ? null : Math.min(max, Math.max(0, entier ? Math.round(n) : n));
    },
  });
}

function pourquoi(...texte) {
  return h('p', { class: 'why' }, ...texte);
}

function enteteCarte(titre, clause) {
  return h('div', { class: 'card-head' }, h('h2', {}, titre), clause && h('span', { class: 'clause' }, `ISO 27001 · ${clause}`));
}

/**
 * Éditeur de liste : une carte par élément, des boutons d'ajout, un bouton de suppression par ligne.
 * Seule la liste est redessinée à l'ajout ou à la suppression ; la saisie ne redessine rien.
 */
function editeurListe({ elements, champs, ajouts, vide, libelle }) {
  const zone = h('div', { class: 'rows' });

  function dessiner(focusIndex = null) {
    const items = elements();
    mount(
      zone,
      items.length
        ? items.map((item, i) =>
            h(
              'div',
              { class: 'row-card' },
              h(
                'div',
                { class: 'row-fields' },
                champs.map((c) =>
                  c.options
                    ? liste({ label: c.label, valeur: item[c.cle], options: c.options, large: c.large, auChangement: (v) => (item[c.cle] = v) })
                    : champ({
                        label: c.label,
                        valeur: item[c.cle],
                        multiligne: c.multiligne,
                        max: c.multiligne ? LIMITES.texteLong : LIMITES.texteCourt,
                        large: c.large,
                        placeholder: c.placeholder,
                        auChangement: (v) => (item[c.cle] = v),
                      }),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'btn btn-ghost btn-remove',
                  'aria-label': `Supprimer ${libelle} ${i + 1}`,
                  onclick: () => {
                    items.splice(i, 1);
                    changer();
                    dessiner();
                  },
                },
                'Supprimer',
              ),
            ),
          )
        : h('p', { class: 'muted empty-list' }, vide),
      h(
        'div',
        { class: 'row-actions' },
        ajouts.map((a) =>
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => {
                items.push(a.creer());
                changer();
                dessiner(items.length - 1);
              },
            },
            `+ ${a.label}`,
          ),
        ),
      ),
    );
    if (focusIndex != null) zone.querySelectorAll('.row-card')[focusIndex]?.querySelector('input, textarea, select')?.focus();
  }

  dessiner();
  return zone;
}

/** Zone recalculée après chaque saisie (qualification, contrôles, déclaration). */
function zoneDerivee(dessiner) {
  const el = h('div', {});
  const maj = () => mount(el, dessiner());
  derivees.add(maj);
  maj();
  return el;
}

function listeControles(points, messageOk) {
  if (!points.length) return h('p', { class: 'ok-line' }, messageOk);
  const alertes = points.filter((p) => p.niveau === 'alerte').length;
  const conseils = points.length - alertes;
  return [
    h(
      'p',
      { class: 'muted' },
      `${alertes} point${alertes > 1 ? 's' : ''} bloquant${alertes > 1 ? 's' : ''} et ${conseils} conseil${conseils > 1 ? 's' : ''}. Ils se mettent à jour pendant la saisie.`,
    ),
    h(
      'ul',
      { class: 'checks' },
      points.map((p) =>
        h('li', { class: `check check-${p.niveau}` }, h('span', { class: 'check-tag' }, p.niveau === 'alerte' ? 'À corriger' : 'Conseil'), h('span', { class: 'clause' }, p.clause), h('span', {}, p.message)),
      ),
    ),
  ];
}

/** Groupe de boutons à choix unique ; un second clic sur l'option active la désélectionne, sauf si le choix est obligatoire. */
function segmente({ label, options, valeur, auChangement, obligatoire = false }) {
  let courant = valeur;
  const boutons = options.map((o) =>
    h(
      'button',
      {
        type: 'button',
        class: `seg seg-${o.valeur}`,
        'aria-pressed': String(o.valeur === courant),
        onclick: () => {
          if (obligatoire && o.valeur === courant) return;
          courant = o.valeur === courant ? '' : o.valeur;
          boutons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i].valeur === courant)));
          auChangement(courant);
        },
      },
      o.label,
    ),
  );
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label }, boutons);
}

/* ---------- Étape 1 : contexte ---------- */

function vueContexte() {
  const org = etat.organisation;
  return [
    h(
      'div',
      { class: 'card intro' },
      h('p', { class: 'eyebrow' }, 'Étape 1 sur 6'),
      h('h2', {}, "Contexte de l'organisation"),
      h(
        'p',
        {},
        "Avant d'évaluer quoi que ce soit, ISO 27001 demande de comprendre l'organisation : ce qui pèse sur elle (4.1), qui attend quoi d'elle (4.2) et ce que le SMSI couvre (4.3). Les risques, les mesures retenues et le plan d'action découlent de ce socle.",
      ),
      h(
        'div',
        { class: 'form-grid' },
        champ({ label: 'Rédacteur', valeur: etat.document.redacteur, placeholder: 'ex. Consultant GRC', auChangement: (v) => (etat.document.redacteur = v) }),
        champ({ label: 'Date', type: 'date', valeur: etat.document.date, auChangement: (v) => (etat.document.date = v) }),
        champ({ label: 'Version du document', valeur: etat.document.version, max: 20, placeholder: 'ex. 0.1', auChangement: (v) => (etat.document.version = v) }),
      ),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte("Ce que relèverait l'auditeur"),
      zoneDerivee(() =>
        listeControles(controlesContexte(etat), "Rien à signaler sur les clauses 4.1 à 4.3 : le contexte est prêt pour l'analyse d'écarts."),
      ),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Organisation', '4.1'),
      pourquoi(
        "Ces informations servent à qualifier l'organisation au regard de NIS2, de DORA et du RGPD. En mission, on les recueille lors de la réunion de lancement.",
      ),
      h(
        'div',
        { class: 'form-grid' },
        champ({ label: 'Nom', valeur: org.nom, placeholder: 'ex. Néréide Solutions', auChangement: (v) => (org.nom = v) }),
        champNombre({ label: 'Effectif', cle: 'effectif', max: LIMITES.effectif, entier: true, suffixe: 'salariés' }),
        champNombre({ label: "Chiffre d'affaires", cle: 'ca', max: LIMITES.montant, suffixe: 'M€' }),
        champNombre({ label: 'Total du bilan', cle: 'bilan', max: LIMITES.montant, suffixe: 'M€' }),
        champ({ label: 'Activité', valeur: org.activite, multiligne: true, large: true, max: LIMITES.texteLong, auChangement: (v) => (org.activite = v) }),
        champ({ label: 'Sites et modes de travail', valeur: org.sites, large: true, auChangement: (v) => (org.sites = v) }),
        champ({ label: 'Hébergement du SI', valeur: org.hebergement, large: true, auChangement: (v) => (org.hebergement = v) }),
        liste({
          label: 'Secteur au sens de NIS2',
          valeur: org.secteurNis2,
          large: true,
          options: { '': 'Choisir…', ...Object.fromEntries(NIS2_SECTEURS.map((s) => [s.id, s.annexe ? `${s.nom} (annexe ${s.annexe === 1 ? 'I' : 'II'})` : s.nom])) },
          auChangement: (v) => (org.secteurNis2 = v),
        }),
        liste({ label: 'Position vis-à-vis de DORA', valeur: org.roleDora, options: ROLES_DORA, auChangement: (v) => (org.roleDora = v) }),
        liste({ label: 'Rôle au sens du RGPD', valeur: org.roleRgpd, options: ROLES_RGPD, auChangement: (v) => (org.roleRgpd = v) }),
      ),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Qualification réglementaire', '4.2'),
      pourquoi(
        "Les lois et règlements applicables sont des exigences de parties intéressées. Les qualifier tôt évite de découvrir en fin de projet qu'une obligation de notification à 24 heures n'a pas été prévue.",
      ),
      zoneDerivee(() => blocsQualification(org)),
      champ({
        label: 'Points à confirmer avec le juridique',
        valeur: org.commentaire,
        multiligne: true,
        large: true,
        max: LIMITES.texteLong,
        auChangement: (v) => (org.commentaire = v),
      }),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Enjeux externes et internes', '4.1'),
      pourquoi(
        "On identifie ce qui, dehors comme dedans, influence la capacité du SMSI à atteindre ses objectifs. Pour chaque enjeu, l'effet sur le SMSI fait le lien avec l'analyse de risques de l'étape 3.",
      ),
      editeurListe({
        elements: () => etat.enjeux,
        libelle: "l'enjeu",
        vide: 'Aucun enjeu pour le moment.',
        champs: [
          { cle: 'nature', label: 'Nature', options: NATURES_ENJEU },
          { cle: 'categorie', label: 'Catégorie', options: { '': 'Choisir…', ...CATEGORIES_ENJEU } },
          { cle: 'description', label: 'Enjeu', multiligne: true, large: true },
          { cle: 'effet', label: 'Effet sur le SMSI', multiligne: true, large: true },
        ],
        ajouts: [
          { label: 'Enjeu externe', creer: () => nouvelEnjeu('externe') },
          { label: 'Enjeu interne', creer: () => nouvelEnjeu('interne') },
        ],
      }),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Parties intéressées', '4.2'),
      pourquoi(
        "Qui attend quelque chose de l'organisation en matière de sécurité, et quoi ? Depuis la version 2022, il faut aussi décider lesquelles de ces exigences le SMSI prend en charge, et justifier les autres.",
      ),
      editeurListe({
        elements: () => etat.parties,
        libelle: 'la partie intéressée',
        vide: 'Aucune partie intéressée pour le moment.',
        champs: [
          { cle: 'nom', label: 'Partie intéressée' },
          { cle: 'traitement', label: 'Prise en charge par le SMSI', options: TRAITEMENTS },
          { cle: 'attentes', label: 'Exigences et attentes', multiligne: true, large: true },
          { cle: 'justification', label: 'Justification', multiligne: true, large: true, placeholder: 'Obligatoire si la prise en charge est partielle ou nulle' },
        ],
        ajouts: [{ label: 'Partie intéressée', creer: nouvellePartie }],
      }),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Périmètre du SMSI', '4.3'),
      pourquoi(
        "Le périmètre fixe ce que l'auditeur viendra vérifier. Exclure une activité ou un site est permis si c'est justifié et si les interfaces avec ce qui est exclu sont maîtrisées. Rédigez chaque élément pour qu'il se lise dans une phrase, par exemple « le siège de Nantes ».",
      ),
      h('h3', {}, 'Éléments inclus et exclus'),
      editeurListe({
        elements: () => etat.perimetre.elements,
        libelle: "l'élément",
        vide: 'Aucun élément pour le moment.',
        champs: [
          { cle: 'type', label: 'Type', options: TYPES_PERIMETRE },
          { cle: 'statut', label: 'Statut', options: STATUTS_PERIMETRE },
          { cle: 'nom', label: 'Élément', large: true },
          { cle: 'justification', label: 'Justification', multiligne: true, large: true, placeholder: 'Obligatoire pour une exclusion' },
        ],
        ajouts: [
          { label: 'Élément inclus', creer: () => nouvelElement('inclus') },
          { label: 'Exclusion', creer: () => nouvelElement('exclu') },
        ],
      }),
      h('h3', {}, 'Interfaces et dépendances'),
      editeurListe({
        elements: () => etat.perimetre.interfaces,
        libelle: "l'interface",
        vide: 'Aucune interface pour le moment.',
        champs: [
          { cle: 'tiers', label: 'Tiers ou entité' },
          { cle: 'encadrement', label: 'Encadrement' , placeholder: 'Contrat, convention, PAS…' },
          { cle: 'nature', label: "Nature de l'échange", multiligne: true, large: true },
        ],
        ajouts: [{ label: 'Interface', creer: nouvelleInterface }],
      }),
      h('h3', {}, 'Déclaration de périmètre'),
      zoneDerivee(() => {
        const d = declarationPerimetre(etat);
        if (!d) return h('p', { class: 'muted' }, 'Ajoutez au moins une activité incluse pour rédiger la déclaration.');
        return [
          h('blockquote', { class: 'statement' }, d.texte),
          d.exclusions.length && h('p', { class: 'small' }, h('strong', {}, 'Exclusions : '), d.exclusions.join(' ; '), '.'),
          h(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => {
                const texte = d.exclusions.length ? `${d.texte}\nExclusions : ${d.exclusions.join(' ; ')}.` : d.texte;
                navigator.clipboard?.writeText(texte).then(
                  () => toast('Déclaration copiée.'),
                  () => toast('Copie impossible dans ce navigateur.'),
                );
              },
            },
            'Copier la déclaration',
          ),
        ];
      }),
    ),

    h('div', { class: 'next' }, h('a', { class: 'btn btn-primary', href: '#ecarts' }, "Étape 2 : analyse d'écarts →")),
  ];
}

function blocsQualification(org) {
  const nis2 = qualifierNis2(org);
  const statut = NIS2_STATUTS[nis2.statut];
  const chiffres = [
    org.effectif != null && `${fmtEntier.format(org.effectif)} salariés`,
    org.ca != null && `${fmtMontant.format(org.ca)} M€ de chiffre d'affaires`,
    org.bilan != null && `${fmtMontant.format(org.bilan)} M€ de bilan`,
  ].filter(Boolean);
  const dora = ROLES_DORA[org.roleDora];
  const rgpd = ROLES_RGPD[org.roleRgpd];

  return h(
    'div',
    { class: 'qualif' },
    h(
      'div',
      { class: 'qualif-block' },
      h('div', { class: 'qualif-head' }, h('h3', {}, 'NIS2'), h('span', { class: `status status-${nis2.statut}` }, statut.label)),
      nis2.taille && h('p', { class: 'small muted' }, `${TAILLES[nis2.taille]}${chiffres.length ? ` (${chiffres.join(', ')})` : ''}`),
      h('p', {}, nis2.motif),
      statut.regime && h('p', { class: 'small' }, statut.regime),
      ['essentielle', 'importante'].includes(nis2.statut) && h('ul', { class: 'small obligations' }, NIS2_OBLIGATIONS.map((o) => h('li', {}, o))),
      nis2.notes.length && h('ul', { class: 'small muted notes' }, nis2.notes.map((n) => h('li', {}, n))),
    ),
    h(
      'div',
      { class: 'qualif-block' },
      h('div', { class: 'qualif-head' }, h('h3', {}, 'DORA'), org.roleDora && h('span', { class: `status status-dora-${org.roleDora}` }, org.roleDora === 'aucun' ? 'Non concerné' : org.roleDora === 'entite-financiere' ? 'Application directe' : 'Application indirecte')),
      h('p', {}, org.roleDora ? dora.portee : 'Indiquez la position de l’organisation vis-à-vis du secteur financier.'),
    ),
    h(
      'div',
      { class: 'qualif-block' },
      h('div', { class: 'qualif-head' }, h('h3', {}, 'RGPD'), org.roleRgpd && h('span', { class: 'status status-neutre' }, rgpd.label)),
      h('p', {}, org.roleRgpd ? rgpd.portee : 'Indiquez si l’organisation traite des données personnelles, et pour le compte de qui.'),
    ),
  );
}

/* ---------- Étape 2 : analyse d'écarts ---------- */

const fmtPct = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
const pct = (taux) => (taux == null ? '–' : fmtPct.format(taux));

const FILTRES = [
  { valeur: 'tous', label: 'Toutes', garde: () => true },
  { valeur: 'a-evaluer', label: 'À évaluer', garde: (r) => !r.statut },
  { valeur: 'ecarts', label: 'Écarts', garde: (r) => r.statut === 'partiel' || r.statut === 'non-conforme' },
  { valeur: 'conformes', label: 'Conformes', garde: (r) => r.statut === 'conforme' },
  { valeur: 'na', label: 'Non applicables', garde: (r) => r.statut === 'na' },
];

let themeActif = THEMES[0].id;
let filtreActif = 'tous';

const reponse = (id) => etat.ecarts[id] ?? reponseVide();
const modifierReponse = (id, cle, valeur) => {
  etat.ecarts[id] ??= reponseVide();
  etat.ecarts[id][cle] = valeur;
};

/** Barre empilée : conformes, partiels, non conformes, non applicables, puis reste à évaluer. */
function barreStatuts(s) {
  const part = (n) => `${(n / s.total) * 100}%`;
  return h(
    'div',
    { class: 'stack', role: 'img', 'aria-label': `${s.conforme} conformes, ${s.partiel} partiels, ${s['non-conforme']} non conformes, ${s.na} non applicables, ${s.total - s.evaluees} à évaluer` },
    ['conforme', 'partiel', 'non-conforme', 'na'].map((k) => s[k] > 0 && h('span', { class: `stack-${k}`, style: { width: part(s[k]) } })),
  );
}

function tuile(label, valeur, sous, modif = '') {
  return h('div', { class: `tile ${modif}` }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, valeur), sous && h('div', { class: 'tile-sub' }, sous));
}

function syntheseVue() {
  const s = syntheseEcarts(etat);
  const ecarts = s.tout.partiel + s.tout['non-conforme'];
  const evalues = s.parTheme.filter((t) => t.taux != null);
  const plusFaible = evalues.length > 1 ? evalues.reduce((a, b) => (b.taux < a.taux ? b : a)) : null;
  return [
    h(
      'div',
      { class: 'tiles' },
      tuile('Clauses du SMSI', pct(s.clauses.taux), `${s.clauses.evaluees} sur ${s.clauses.total} évaluées`, 'tile-accent'),
      tuile("Mesures de l'Annexe A", pct(s.annexe.taux), `${s.annexe.evaluees} sur ${s.annexe.total} évaluées, ${s.annexe.na} non applicable${s.annexe.na > 1 ? 's' : ''}`, 'tile-accent'),
      tuile('Écarts à traiter', String(ecarts), `dont ${s.tout['non-conforme']} non conforme${s.tout['non-conforme'] > 1 ? 's' : ''}`),
      tuile('Avancement', pct(s.tout.evaluees / s.tout.total), `${s.tout.evaluees} exigences sur ${s.tout.total}`),
    ),
    h(
      'div',
      { class: 'table-scroll' },
      h(
        'table',
        { class: 'table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Ensemble'), h('th', { scope: 'col' }, 'Répartition'), h('th', { scope: 'col', class: 'num' }, 'Conformité'))),
        h(
          'tbody',
          {},
          s.parTheme.map((t) =>
            h('tr', {}, h('th', { scope: 'row' }, h('span', { class: 'theme-code' }, t.theme.code), t.theme.nom), h('td', { class: 'bar-cell' }, barreStatuts(t)), h('td', { class: 'num' }, pct(t.taux))),
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'legend' },
      Object.entries(STATUTS).map(([k, v]) => h('span', { class: `key key-${k}` }, v.label)),
      h('span', { class: 'key key-todo' }, 'À évaluer'),
    ),
    h(
      'p',
      { class: 'small muted' },
      'Conformité = (conformes + moitié des partiels) ÷ exigences applicables évaluées.',
      plusFaible && ` Point le plus faible : ${plusFaible.theme.nom.toLowerCase()} (${pct(plusFaible.taux)}).`,
    ),
  ];
}

function carteExigence(e, pointsContexte) {
  const r = reponse(e.id);
  const carte = h('article', { class: `req req-${r.statut || 'todo'}`, id: `req-${e.id}` });
  const options = Object.entries(STATUTS)
    .filter(([k]) => statutPermis(e, k))
    .map(([k, v]) => ({ valeur: k, label: v.court }));

  mount(
    carte,
    h(
      'div',
      { class: 'req-head' },
      h('span', { class: 'req-num' }, e.num),
      h('h3', {}, e.titre),
      e.nouvelle && h('span', { class: 'badge badge-new', title: "Mesure ou clause introduite par la version 2022" }, 'Nouveau 2022'),
    ),
    h('p', { class: 'req-proof' }, h('strong', {}, 'Preuves attendues : '), e.preuves),
    ['4.1', '4.2', '4.3'].includes(e.id) &&
      h('p', { class: 'req-link' }, `Travaillé à l'étape 1 : ${pointsContexte} point${pointsContexte > 1 ? 's' : ''} bloquant${pointsContexte > 1 ? 's' : ''} restant${pointsContexte > 1 ? 's' : ''}. `, h('a', { href: '#contexte' }, 'Voir le contexte')),
    segmente({
      label: `Statut de ${e.num}`,
      options,
      valeur: r.statut,
      auChangement: (v) => {
        modifierReponse(e.id, 'statut', v);
        carte.className = `req req-${v || 'todo'}`;
        changer();
      },
    }),
    h(
      'div',
      { class: 'req-fields' },
      champ({
        label: 'Constat',
        valeur: r.constat,
        multiligne: true,
        max: LIMITES.texteLong,
        placeholder: e.theme === 'clauses' ? "Ce qui existe, ce qui manque" : "Ce qui existe, ce qui manque, ou la justification d'une exclusion",
        auChangement: (v) => modifierReponse(e.id, 'constat', v),
      }),
      champ({
        label: 'Preuves consultées',
        valeur: r.preuves,
        multiligne: true,
        max: LIMITES.texteLong,
        placeholder: 'Documents, captures, entretiens',
        auChangement: (v) => modifierReponse(e.id, 'preuves', v),
      }),
    ),
  );
  return carte;
}

function vueEcarts() {
  const panneau = h('div', { class: 'eval-panel' });
  const nav = h('nav', { class: 'theme-nav', 'aria-label': "Ensembles d'exigences" });

  const dessinerNav = () =>
    mount(
      nav,
      THEMES.map((t) => {
        const items = EXIGENCES.filter((e) => e.theme === t.id);
        const faites = items.filter((e) => reponse(e.id).statut).length;
        return h(
          'button',
          {
            type: 'button',
            class: 'theme-link',
            'aria-current': String(t.id === themeActif),
            onclick: () => {
              themeActif = t.id;
              dessinerNav();
              dessinerPanneau();
              nav.scrollIntoView({ block: 'start', behavior: 'smooth' });
            },
          },
          h('span', {}, h('span', { class: 'theme-code' }, t.code), t.court),
          h('span', { class: `progress${faites === items.length ? ' complete' : ''}` }, `${faites}/${items.length}`),
        );
      }),
    );

  function dessinerPanneau() {
    const theme = THEMES.find((t) => t.id === themeActif);
    const garde = FILTRES.find((f) => f.valeur === filtreActif).garde;
    const items = EXIGENCES.filter((e) => e.theme === theme.id && garde(reponse(e.id)));
    const pointsContexte = controlesContexte(etat).filter((p) => p.niveau === 'alerte').length;
    mount(
      panneau,
      h('div', { class: 'panel-head' }, h('div', {}, h('p', { class: 'eyebrow' }, theme.code), h('h2', {}, theme.nom), h('p', { class: 'muted small' }, theme.description))),
      h(
        'div',
        { class: 'filters' },
        h('span', { class: 'small muted' }, 'Afficher'),
        segmente({
          label: 'Filtrer les exigences',
          options: FILTRES,
          valeur: filtreActif,
          auChangement: (v) => {
            filtreActif = v || 'tous';
            dessinerPanneau();
          },
        }),
      ),
      items.length ? items.map((e) => carteExigence(e, pointsContexte)) : h('p', { class: 'card muted' }, 'Aucune exigence ne correspond à ce filtre.'),
    );
  }

  derivees.add(dessinerNav);
  dessinerNav();
  dessinerPanneau();

  return [
    h(
      'div',
      { class: 'card intro' },
      h('p', { class: 'eyebrow' }, 'Étape 2 sur 6'),
      h('h2', {}, "Analyse d'écarts ISO 27001"),
      h(
        'p',
        {},
        "On confronte l'existant à chaque exigence de la norme : les 25 exigences des clauses 4 à 10, qui décrivent le système de management, puis les 93 mesures de l'Annexe A. Pour chacune, on note un statut, ce qu'on a constaté et les preuves consultées. Un constat sans preuve ne vaut rien face à un auditeur.",
      ),
      h(
        'p',
        { class: 'small muted' },
        "Seules les mesures de l'Annexe A peuvent être déclarées non applicables, avec une justification reprise dans la déclaration d'applicabilité (étape 4). Les écarts relevés ici alimentent l'analyse de risques (étape 3) et le plan d'action (étape 5).",
      ),
    ),
    h('div', { class: 'card' }, enteteCarte('Synthèse'), zoneDerivee(syntheseVue)),
    h(
      'div',
      { class: 'card' },
      enteteCarte("Ce que relèverait l'auditeur"),
      zoneDerivee(() => listeControles(controlesEcarts(etat), "Rien à signaler : chaque exigence est évaluée, chaque exclusion justifiée et chaque conformité appuyée par une preuve.")),
    ),
    h('div', { class: 'eval-layout' }, nav, panneau),
    h(
      'div',
      { class: 'pager' },
      h('a', { class: 'btn', href: '#contexte' }, '← Étape 1 : contexte'),
      h('a', { class: 'btn btn-primary', href: '#risques' }, 'Étape 3 : risques →'),
    ),
  ];
}

/* ---------- Étape 3 : registre des risques ---------- */

function badgeNiveau(n, vide = 'Non coté') {
  if (!n) return h('span', { class: 'lvl lvl-vide' }, vide);
  return h('span', { class: `lvl lvl-${n.niveau}` }, `${n.score} · ${NIVEAUX[n.niveau].label}`);
}

/** Carte de chaleur : gravité en lignes (de critique à mineure), vraisemblance en colonnes. */
function carteChaleur(titre, residuel) {
  const m = matriceRisques(etat.risques.liste, residuel);
  return h(
    'figure',
    { class: 'heat' },
    h('figcaption', {}, titre),
    h(
      'table',
      { class: 'heat-table' },
      h(
        'thead',
        {},
        h('tr', {}, h('th', { scope: 'col', class: 'heat-corner' }, 'Gravité ↓ / Vraisemblance →'), VRAISEMBLANCES.map((v) => h('th', { scope: 'col', title: v.nom }, `${v.valeur}. ${v.nom}`))),
      ),
      h(
        'tbody',
        {},
        [...GRAVITES].reverse().map((g) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, `${g.valeur}. ${g.nom}`),
            VRAISEMBLANCES.map((v) => {
              const refs = m[g.valeur - 1][v.valeur - 1];
              const n = niveauRisque(g.valeur, v.valeur);
              return h('td', { class: `heat-cell bg-${n.niveau}`, title: `Score ${n.score}` }, refs.join(' '));
            }),
          ),
        ),
      ),
    ),
  );
}

function syntheseRisques() {
  const s = statsRisques(etat);
  const graves = s.brut.critique + s.brut.eleve;
  return [
    h(
      'div',
      { class: 'tiles' },
      tuile('Risques identifiés', String(s.nb), `${s.acceptes} accepté${s.acceptes > 1 ? 's' : ''} par leur propriétaire`, 'tile-accent'),
      tuile('Élevés ou critiques avant traitement', String(graves), `dont ${s.brut.critique} critique${s.brut.critique > 1 ? 's' : ''}`),
      tuile('Élevés ou critiques après traitement', String(s.residuel.critique + s.residuel.eleve), 'selon les mesures prévues'),
      tuile('Hors seuil, non acceptés', String(s.horsSeuil), `seuil : ${NIVEAUX[Object.keys(NIVEAUX).find((k) => etat.risques.seuil <= NIVEAUX[k].max)].label.toLowerCase()}`),
    ),
    h('div', { class: 'heat-grid' }, carteChaleur('Risques bruts, avant traitement', false), carteChaleur('Risques résiduels, après traitement', true)),
    h('div', { class: 'legend' }, Object.entries(NIVEAUX).map(([k, v]) => h('span', { class: `key key-lvl-${k}` }, v.label))),
  ];
}

/** Liste de références (écarts ou mesures) sous forme d'étiquettes, avec un menu pour en ajouter. */
function selecteurRefs({ label, valeurs, options, auChangement }) {
  const zone = h('div', { class: 'refs' });
  function dessiner() {
    const dispo = options().filter((o) => !valeurs.includes(o.id));
    mount(
      zone,
      h('span', { class: 'refs-label' }, label),
      h(
        'div',
        { class: 'chips' },
        valeurs.length ? null : h('span', { class: 'muted small' }, 'Aucune pour le moment.'),
        valeurs.map((id, i) => {
          const e = EXIGENCES_PAR_ID[id];
          const statut = etat.ecarts[id]?.statut;
          return h(
            'span',
            { class: `chip chip-${statut || 'todo'}`, title: `${e.titre}${statut ? ` (${STATUTS[statut].label.toLowerCase()} à l'étape 2)` : ''}` },
            h('strong', {}, e.num),
            ` ${e.titre}`,
            h(
              'button',
              {
                type: 'button',
                class: 'chip-x',
                'aria-label': `Retirer ${e.num}`,
                onclick: () => {
                  valeurs.splice(i, 1);
                  auChangement();
                  dessiner();
                },
              },
              '×',
            ),
          );
        }),
      ),
      dispo.length &&
        h(
          'select',
          {
            class: 'refs-add',
            'aria-label': `Ajouter : ${label}`,
            onchange: (ev) => {
              if (!ev.target.value) return;
              valeurs.push(ev.target.value);
              auChangement();
              dessiner();
            },
          },
          h('option', { value: '' }, '+ Ajouter…'),
          dispo.map((o) => h('option', { value: o.id }, o.label)),
        ),
    );
  }
  dessiner();
  return zone;
}

function choixCote({ label, echelle, valeur, auChangement }) {
  return h(
    'div',
    { class: 'control' },
    h('span', { class: 'control-label' }, label),
    segmente({
      label,
      valeur: valeur ? String(valeur) : '',
      options: echelle.map((x) => ({ valeur: String(x.valeur), label: `${x.valeur}. ${x.nom}` })),
      auChangement: (v) => auChangement(v ? Number(v) : null),
    }),
  );
}

const libelleExigence = (e) => `${e.num} ${e.titre}`;

function carteRisque(r, index, { retirer, ouvert }) {
  const resume = h('span', { class: 'risk-summary' });
  const majResume = () =>
    mount(
      resume,
      h('span', { class: 'risk-ref' }, refRisque(index)),
      h('span', { class: 'risk-title' }, r.titre.trim() || 'Nouveau risque'),
      h('span', { class: 'risk-levels' }, badgeNiveau(niveauBrut(r)), h('span', { 'aria-hidden': 'true' }, '→'), badgeNiveau(niveauResiduel(r), 'Résiduel non coté')),
    );
  const maj = () => {
    majResume();
    changer();
  };
  const niveauBrutZone = h('span', {});
  const niveauResZone = h('span', {});
  const majNiveaux = () => {
    mount(niveauBrutZone, badgeNiveau(niveauBrut(r)));
    mount(niveauResZone, badgeNiveau(niveauResiduel(r)));
  };
  const majTout = () => {
    majNiveaux();
    maj();
  };
  majResume();
  majNiveaux();

  const texteChamp = (cle, label, opts = {}) =>
    champ({
      label,
      valeur: r[cle],
      large: opts.large,
      multiligne: opts.multiligne,
      max: opts.multiligne ? LIMITES.texteLong : LIMITES.texteCourt,
      placeholder: opts.placeholder,
      auChangement: (v) => {
        r[cle] = v;
        majResume();
      },
    });

  const ecartsEtape2 = () => {
    const ecarts = EXIGENCES.filter((e) => e.theme !== 'clauses' && ['partiel', 'non-conforme'].includes(etat.ecarts[e.id]?.statut));
    return (ecarts.length ? ecarts : EXIGENCES.filter((e) => e.theme !== 'clauses')).map((e) => ({ id: e.id, label: libelleExigence(e) }));
  };
  const toutesMesures = () => EXIGENCES.filter((e) => e.theme !== 'clauses').map((e) => ({ id: e.id, label: libelleExigence(e) }));

  return h(
    'details',
    { class: 'risk', open: ouvert || null },
    h('summary', {}, resume),
    h(
      'div',
      { class: 'risk-body' },
      h(
        'div',
        { class: 'form-grid' },
        texteChamp('titre', 'Scénario de risque', { large: true, placeholder: 'ex. Rançongiciel chiffrant la production et les sauvegardes' }),
        texteChamp('actif', 'Actif concerné'),
        texteChamp('menace', 'Source de menace'),
        texteChamp('proprietaire', 'Propriétaire du risque', { placeholder: 'ex. Directeur technique' }),
      ),
      h(
        'fieldset',
        { class: 'criteres' },
        h('legend', {}, 'Critères atteints'),
        Object.entries(CRITERES).map(([k, libelle]) =>
          h(
            'label',
            { class: 'check-inline' },
            h('input', {
              type: 'checkbox',
              checked: r.criteres[k],
              onchange: (e) => {
                r.criteres[k] = e.target.checked;
                maj();
              },
            }),
            libelle,
          ),
        ),
      ),
      texteChamp('consequences', 'Conséquences', { large: true, multiligne: true }),
      selecteurRefs({ label: "Vulnérabilités exploitées (écarts de l'étape 2)", valeurs: r.vulnerabilites, options: ecartsEtape2, auChangement: maj }),

      h('h4', {}, 'Risque brut ', niveauBrutZone),
      choixCote({ label: 'Gravité', echelle: GRAVITES, valeur: r.gravite, auChangement: (v) => ((r.gravite = v), majTout()) }),
      choixCote({ label: 'Vraisemblance', echelle: VRAISEMBLANCES, valeur: r.vraisemblance, auChangement: (v) => ((r.vraisemblance = v), majTout()) }),

      h('h4', {}, 'Traitement'),
      liste({
        label: 'Option de traitement',
        valeur: r.traitement,
        options: { '': 'Choisir…', ...Object.fromEntries(Object.entries(TRAITEMENTS_RISQUE).map(([k, v]) => [k, `${v.label} : ${v.aide}`])) },
        auChangement: (v) => {
          r.traitement = v;
          majResume();
        },
      }),
      selecteurRefs({ label: "Mesures de l'Annexe A retenues", valeurs: r.mesures, options: toutesMesures, auChangement: maj }),

      h('h4', {}, 'Risque résiduel ', niveauResZone),
      choixCote({ label: 'Gravité', echelle: GRAVITES, valeur: r.graviteResiduelle, auChangement: (v) => ((r.graviteResiduelle = v), majTout()) }),
      choixCote({ label: 'Vraisemblance', echelle: VRAISEMBLANCES, valeur: r.vraisemblanceResiduelle, auChangement: (v) => ((r.vraisemblanceResiduelle = v), majTout()) }),
      h(
        'label',
        { class: 'check-inline accept' },
        h('input', {
          type: 'checkbox',
          checked: r.accepte,
          onchange: (e) => {
            r.accepte = e.target.checked;
            maj();
          },
        }),
        'Risque résiduel accepté par son propriétaire',
      ),
      h('div', { class: 'risk-actions' }, h('button', { type: 'button', class: 'btn btn-ghost btn-remove', onclick: retirer }, `Supprimer ${refRisque(index)}`)),
    ),
  );
}

function vueRisques() {
  const zoneListe = h('div', { class: 'risks' });
  function dessinerListe(ouvrir = null) {
    const items = etat.risques.liste;
    mount(
      zoneListe,
      items.length
        ? items.map((r, i) =>
            carteRisque(r, i, {
              ouvert: i === ouvrir,
              retirer: () => {
                if (!confirm(`Supprimer ${refRisque(i)} ? Les risques suivants seront renumérotés.`)) return;
                items.splice(i, 1);
                changer();
                dessinerListe();
              },
            }),
          )
        : h('p', { class: 'muted' }, 'Aucun risque pour le moment.'),
      h(
        'div',
        { class: 'row-actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              items.push(nouveauRisque());
              changer();
              dessinerListe(items.length - 1);
              zoneListe.querySelector('details[open] input')?.focus();
            },
          },
          '+ Risque',
        ),
      ),
    );
  }
  dessinerListe();

  return [
    h(
      'div',
      { class: 'card intro' },
      h('p', { class: 'eyebrow' }, 'Étape 3 sur 6'),
      h('h2', {}, 'Registre des risques'),
      h(
        'p',
        {},
        "Un risque relie un actif à protéger, une menace et une vulnérabilité qu'elle exploite. Ici, les vulnérabilités sont les écarts relevés à l'étape 2. On cote le risque brut, on choisit un traitement et des mesures de l'Annexe A, puis on cote le risque résiduel que le propriétaire du risque accepte. C'est le cœur des clauses 6.1.2 et 6.1.3.",
      ),
    ),
    h(
      'div',
      { class: 'card' },
      enteteCarte("Méthode d'appréciation", '6.1.2'),
      pourquoi(
        "La norme exige une méthode documentée qui donne des résultats cohérents d'une appréciation à l'autre. Les échelles ont quatre niveaux pour éviter la case du milieu, et le niveau de risque est le produit de la gravité par la vraisemblance.",
      ),
      h(
        'div',
        { class: 'scales' },
        [
          ['Gravité', GRAVITES],
          ['Vraisemblance', VRAISEMBLANCES],
        ].map(([titre, echelle]) =>
          h(
            'div',
            {},
            h('h3', {}, titre),
            h('ol', { class: 'scale' }, echelle.map((x) => h('li', {}, h('strong', {}, `${x.valeur}. ${x.nom}`), ` ${x.description}`))),
          ),
        ),
      ),
      h(
        'div',
        { class: 'form-grid' },
        liste({
          label: "Critère d'acceptation : niveau résiduel acceptable sans validation particulière",
          valeur: String(etat.risques.seuil),
          options: SEUILS,
          large: true,
          auChangement: (v) => (etat.risques.seuil = Number(v)),
        }),
      ),
    ),
    h('div', { class: 'card' }, enteteCarte('Cartographie'), zoneDerivee(syntheseRisques)),
    h(
      'div',
      { class: 'card' },
      enteteCarte("Ce que relèverait l'auditeur"),
      zoneDerivee(() => listeControles(controlesRisques(etat), 'Rien à signaler : chaque risque a un propriétaire, une cotation, un traitement et un résiduel accepté.')),
    ),
    h('div', { class: 'card' }, enteteCarte('Risques', '6.1.2 · 6.1.3'), zoneListe),
    h(
      'div',
      { class: 'pager' },
      h('a', { class: 'btn', href: '#ecarts' }, "← Étape 2 : analyse d'écarts"),
      h('a', { class: 'btn btn-primary', href: '#applicabilite' }, 'Étape 4 : applicabilité →'),
    ),
  ];
}

/* ---------- Étape 4 : déclaration d'applicabilité ---------- */

const FILTRES_DDA = [
  { valeur: 'tous', label: 'Toutes', garde: () => true },
  { valeur: 'sans-decision', label: 'Sans décision', garde: (d) => !d.decision },
  { valeur: 'retenue', label: 'Retenues', garde: (d) => d.decision === 'retenue' },
  { valeur: 'exclue', label: 'Exclues', garde: (d) => d.decision === 'exclue' },
];
const THEMES_ANNEXE = THEMES.filter((t) => t.id !== 'clauses');

let themeDdA = THEMES_ANNEXE[0].id;
let filtreDdA = 'tous';

const decision = (id) => etat.applicabilite[id] ?? decisionVide();
const decisionModifiable = (id) => (etat.applicabilite[id] ??= decisionVide());

function badgeMiseEnOeuvre(id) {
  const k = miseEnOeuvre(etat, id);
  return h('span', { class: `moe moe-${MISE_EN_OEUVRE[k].classe}`, title: "Lu dans l'analyse d'écarts (étape 2)" }, MISE_EN_OEUVRE[k].label);
}

function syntheseApplicabilite() {
  const s = statsApplicabilite(etat);
  const aFaire = s.etats.partiel + s.etats['non-conforme'];
  const barre = { total: s.retenues || 1, evaluees: s.retenues - s.etats['non-evaluee'], conforme: s.etats.conforme, partiel: s.etats.partiel, 'non-conforme': s.etats['non-conforme'], na: s.etats.na };
  return [
    h(
      'div',
      { class: 'tiles' },
      tuile('Mesures retenues', `${s.retenues}/${s.total}`, s.sansDecision ? `${s.sansDecision} sans décision` : 'toutes les mesures sont décidées', 'tile-accent'),
      tuile('Mesures exclues', String(s.exclues), 'chacune avec sa justification'),
      tuile('Déjà mises en œuvre', String(s.etats.conforme), 'conformes à l’étape 2'),
      tuile('À mettre en œuvre', String(aFaire), "en partie ou pas du tout : elles alimentent le plan d'action"),
    ),
    s.retenues > 0 &&
      h(
        'div',
        { class: 'moe-bar' },
        h('span', { class: 'small muted' }, 'Mise en œuvre des mesures retenues'),
        barreStatuts(barre),
        h(
          'div',
          { class: 'legend' },
          h('span', { class: 'key key-conforme' }, 'Mise en œuvre'),
          h('span', { class: 'key key-partiel' }, 'En partie'),
          h('span', { class: 'key key-non-conforme' }, 'À mettre en œuvre'),
          h('span', { class: 'key key-todo' }, 'Non évaluée'),
        ),
      ),
  ];
}

function carteMesure(e, parRisque) {
  const carte = h('article', { class: `req dda dda-${decision(e.id).decision || 'todo'}`, id: `dda-${e.id}` });
  const corps = h('div', {});

  function dessinerCorps() {
    const d = decision(e.id);
    const risques = parRisque[e.id] ?? [];
    if (!d.decision) {
      mount(corps, h('p', { class: 'small muted dda-hint' }, risques.length ? `Retenue pour traiter ${risques.join(', ')} à l'étape 3 : elle devrait être retenue.` : 'Décidez si la mesure est retenue ou exclue.'));
      return;
    }
    if (d.decision === 'exclue') {
      mount(
        corps,
        h(
          'div',
          { class: 'req-fields' },
          champ({
            label: "Justification de l'exclusion",
            valeur: d.justification,
            multiligne: true,
            large: true,
            max: LIMITES.texteLong,
            placeholder: "ex. Aucun développement externalisé : toute l'équipe est salariée.",
            auChangement: (v) => (decisionModifiable(e.id).justification = v),
          }),
        ),
      );
      return;
    }
    mount(
      corps,
      h(
        'fieldset',
        { class: 'criteres motifs' },
        h('legend', {}, 'Retenue parce que'),
        h('span', { class: `chip chip-risk${risques.length ? '' : ' chip-vide'}`, title: 'Déduit du registre des risques (étape 3)' }, risques.length ? `Risques ${risques.join(', ')}` : 'Aucun risque'),
        Object.entries(MOTIFS).map(([k, m]) =>
          h(
            'label',
            { class: 'check-inline', title: m.aide },
            h('input', {
              type: 'checkbox',
              checked: d.motifs.includes(k),
              onchange: (ev) => {
                const cible = decisionModifiable(e.id);
                cible.motifs = Object.keys(MOTIFS).filter((x) => (x === k ? ev.target.checked : cible.motifs.includes(x)));
                changer();
              },
            }),
            m.label,
          ),
        ),
      ),
      h(
        'div',
        { class: 'req-fields' },
        champ({
          label: 'Précision (facultatif)',
          valeur: d.justification,
          max: LIMITES.texteLong,
          placeholder: 'ex. Exigée par l’avenant DORA de la banque X',
          auChangement: (v) => (decisionModifiable(e.id).justification = v),
        }),
        champ({
          label: 'Document de référence',
          valeur: d.document,
          placeholder: 'ex. Politique de contrôle d’accès v1.0',
          auChangement: (v) => (decisionModifiable(e.id).document = v),
        }),
      ),
    );
  }

  mount(
    carte,
    h('div', { class: 'req-head' }, h('span', { class: 'req-num' }, e.num), h('h3', {}, e.titre), badgeMiseEnOeuvre(e.id)),
    segmente({
      label: `Décision pour ${e.num}`,
      options: Object.entries(DECISIONS).map(([k, v]) => ({ valeur: k, label: v.court })),
      valeur: decision(e.id).decision,
      auChangement: (v) => {
        decisionModifiable(e.id).decision = v;
        carte.className = `req dda dda-${v || 'todo'}`;
        dessinerCorps();
        changer();
      },
    }),
    corps,
  );
  dessinerCorps();
  return carte;
}

function telechargerCsv() {
  const nom = nomFichier();
  const blob = new Blob(['﻿', csvApplicabilite(etat)], { type: 'text/csv;charset=utf-8' });
  telecharger(blob, `gouvernail-dda-${nom}.csv`);
  toast("Déclaration d'applicabilité exportée.");
}

function vueApplicabilite() {
  const panneau = h('div', { class: 'eval-panel' });
  const nav = h('nav', { class: 'theme-nav', 'aria-label': "Thèmes de l'Annexe A" });

  const dessinerNav = () =>
    mount(
      nav,
      THEMES_ANNEXE.map((t) => {
        const items = MESURES.filter((e) => e.theme === t.id);
        const faites = items.filter((e) => decision(e.id).decision).length;
        return h(
          'button',
          {
            type: 'button',
            class: 'theme-link',
            'aria-current': String(t.id === themeDdA),
            onclick: () => {
              themeDdA = t.id;
              dessinerNav();
              dessinerPanneau();
              nav.scrollIntoView({ block: 'start', behavior: 'smooth' });
            },
          },
          h('span', {}, h('span', { class: 'theme-code' }, t.code), t.court),
          h('span', { class: `progress${faites === items.length ? ' complete' : ''}` }, `${faites}/${items.length}`),
        );
      }),
    );

  function dessinerPanneau() {
    const theme = THEMES_ANNEXE.find((t) => t.id === themeDdA);
    const garde = FILTRES_DDA.find((f) => f.valeur === filtreDdA).garde;
    const items = MESURES.filter((e) => e.theme === theme.id && garde(decision(e.id)));
    const parRisque = risquesParMesure(etat);
    mount(
      panneau,
      h('div', { class: 'panel-head' }, h('div', {}, h('p', { class: 'eyebrow' }, theme.code), h('h2', {}, theme.nom), h('p', { class: 'muted small' }, theme.description))),
      h(
        'div',
        { class: 'filters' },
        h('span', { class: 'small muted' }, 'Afficher'),
        segmente({
          label: 'Filtrer les mesures',
          options: FILTRES_DDA,
          valeur: filtreDdA,
          auChangement: (v) => {
            filtreDdA = v || 'tous';
            dessinerPanneau();
          },
        }),
      ),
      items.length ? items.map((e) => carteMesure(e, parRisque)) : h('p', { class: 'card muted' }, 'Aucune mesure ne correspond à ce filtre.'),
    );
  }

  const actions = h('div', { class: 'row-actions' });
  const dessinerActions = () => {
    const sansDecision = statsApplicabilite(etat).sansDecision;
    mount(
      actions,
      sansDecision > 0 &&
        h(
          'button',
          {
            type: 'button',
            class: 'btn btn-primary',
            onclick: () => {
              const { applicabilite, ajouts } = propositionApplicabilite(etat);
              etat.applicabilite = applicabilite;
              changer();
              dessinerPanneau();
              toast(`${ajouts} décision${ajouts > 1 ? 's' : ''} proposée${ajouts > 1 ? 's' : ''} : vérifiez-les une à une.`);
            },
          },
          `Proposer les ${sansDecision} décisions manquantes`,
        ),
      h('button', { type: 'button', class: 'btn', onclick: telechargerCsv }, 'Exporter pour Excel (CSV)'),
    );
  };

  derivees.add(dessinerNav);
  derivees.add(dessinerActions);
  dessinerNav();
  dessinerPanneau();
  dessinerActions();

  return [
    h(
      'div',
      { class: 'card intro' },
      h('p', { class: 'eyebrow' }, 'Étape 4 sur 6'),
      h('h2', {}, "Déclaration d'applicabilité"),
      h(
        'p',
        {},
        "La déclaration d'applicabilité (DdA, ou SoA en anglais) reprend les 93 mesures de l'Annexe A. Pour chacune, elle dit si l'entreprise la retient ou l'exclut, pourquoi, et où elle en est. C'est un document obligatoire : l'auditeur le lit en premier, et le certificat cite sa version.",
      ),
      h(
        'p',
        { class: 'small muted' },
        "Rien n'est ressaisi : les risques qui justifient une mesure viennent de l'étape 3, et l'état de mise en œuvre vient de l'analyse d'écarts. Il reste à décider, à cocher les autres raisons (loi, contrat, bonne pratique) et à justifier chaque exclusion.",
      ),
    ),
    h('div', { class: 'card' }, enteteCarte('Synthèse', '6.1.3 d'), zoneDerivee(syntheseApplicabilite), actions),
    h(
      'div',
      { class: 'card' },
      enteteCarte("Ce que relèverait l'auditeur"),
      zoneDerivee(() =>
        listeControles(controlesApplicabilite(etat), "Rien à signaler : chaque mesure est décidée, chaque exclusion justifiée, et aucune mesure exclue n'est utilisée pour traiter un risque."),
      ),
    ),
    h('div', { class: 'eval-layout' }, nav, panneau),
    h(
      'div',
      { class: 'pager' },
      h('a', { class: 'btn', href: '#risques' }, '← Étape 3 : risques'),
      h('a', { class: 'btn btn-primary', href: '#plan' }, "Étape 5 : plan d'action →"),
    ),
  ];
}

/* ---------- Étape 5 : plan d'action ---------- */

const FILTRES_PLAN = [
  { valeur: 'ouvertes', label: 'Ouvertes', garde: (a) => a.statut !== 'terminee' },
  { valeur: 'tous', label: 'Toutes', garde: () => true },
  { valeur: 'terminee', label: 'Terminées', garde: (a) => a.statut === 'terminee' },
];
let filtrePlan = 'ouvertes';

const fmtDate = (d) => (d ? d.split('-').reverse().join('/') : 'Sans échéance');

function badgePriorite(p) {
  return h('span', { class: `prio prio-${p.niveau}`, title: PRIORITES[p.niveau].aide }, PRIORITES[p.niveau].label);
}

function syntheseAvancement() {
  const s = statsPlan(etat, dateDuJour());
  const { couverture } = s;
  const termine = s.nb ? s.parStatut.terminee / s.nb : null;
  return [
    h(
      'div',
      { class: 'tiles' },
      tuile('Actions', String(s.nb), `${s.parStatut['en-cours']} en cours, ${s.parStatut.terminee} terminée${s.parStatut.terminee > 1 ? 's' : ''} (${pct(termine)})`, 'tile-accent'),
      tuile('Prioritaires (P1)', String(s.parPriorite[1]), `${s.parPriorite[2]} en P2, ${s.parPriorite[3]} en P3`, 'tile-accent'),
      tuile('Écarts couverts', `${couverture.couverts}/${couverture.aCouvrir}`, couverture.nonCouverts.length ? `${couverture.nonCouverts.length} sans action` : 'chaque écart a une action'),
      tuile('En retard', String(s.enRetard), s.charge ? `charge restante : ${fmtMontant.format(s.resteACharge)} j sur ${fmtMontant.format(s.charge)} j` : 'charge non estimée', s.enRetard ? 'tile-danger' : ''),
    ),
    s.calendrier.length > 0 &&
      h(
        'div',
        { class: 'table-scroll' },
        h(
          'table',
          { class: 'table calendar' },
          h('caption', { class: 'small muted' }, 'Actions ouvertes par trimestre d’échéance'),
          h(
            'thead',
            {},
            h('tr', {}, h('th', { scope: 'col' }, 'Échéance'), [1, 2, 3].map((p) => h('th', { scope: 'col', class: 'num' }, PRIORITES[p].label)), h('th', { scope: 'col', class: 'num' }, 'Total')),
          ),
          h(
            'tbody',
            {},
            s.calendrier.map((t) => {
              const apres = etat.plan.jalon && t.trimestre !== 'Sans échéance' && t.trimestre.slice(3) + t.trimestre[1] > `${etat.plan.jalon.slice(0, 4)}${Math.ceil(Number(etat.plan.jalon.slice(5, 7)) / 3)}`;
              return h(
                'tr',
                { class: apres ? 'after-audit' : null },
                h('th', { scope: 'row' }, t.trimestre, apres && h('span', { class: 'small muted' }, ' après l’audit')),
                [1, 2, 3].map((p) => h('td', { class: 'num' }, t[p] ? h('span', { class: `prio prio-${p}` }, String(t[p])) : '–')),
                h('td', { class: 'num' }, String(t[1] + t[2] + t[3])),
              );
            }),
          ),
        ),
      ),
  ];
}

function carteAction(a, index, { retirer, ouvert }) {
  const resume = h('span', { class: 'risk-summary' });
  const pourquoiZone = h('div', {});
  const majResume = () => {
    const p = prioriteAction(etat, a);
    mount(
      resume,
      h('span', { class: 'risk-ref' }, refAction(index)),
      h('span', { class: 'risk-title' }, a.titre.trim() || 'Nouvelle action'),
      h(
        'span',
        { class: 'risk-levels' },
        badgePriorite(p),
        h('span', { class: `due${enRetard(a, dateDuJour()) ? ' due-late' : ''}` }, fmtDate(a.echeance)),
        h('span', { class: `st st-${a.statut}` }, STATUTS_ACTION[a.statut].label),
      ),
    );
    const risques = risquesAction(etat, a);
    mount(
      pourquoiZone,
      h(
        'div',
        { class: 'prio-why' },
        h('p', {}, h('strong', {}, `Priorité ${PRIORITES[p.niveau].label} · ${PRIORITES[p.niveau].nom}. `), p.raisons.length ? `${p.raisons.join('. ')}.` : 'Aucun risque ni obligation ne la presse.'),
        h('p', { class: 'small muted' }, risques.length ? `Risques concernés : ${risques.map((r) => r.ref).join(', ')}.` : "Aucun risque du registre n'est concerné."),
      ),
    );
  };
  const maj = () => {
    majResume();
    changer();
  };
  majResume();

  const texteChamp = (cle, label, opts = {}) =>
    champ({
      label,
      valeur: a[cle],
      large: opts.large,
      multiligne: opts.multiligne,
      type: opts.type,
      max: opts.multiligne ? LIMITES.texteLong : LIMITES.texteCourt,
      placeholder: opts.placeholder,
      auChangement: (v) => {
        a[cle] = v;
        majResume();
      },
    });

  const ecartsOptions = () => {
    const ids = ecartsACouvrir(etat);
    return (ids.length ? ids : EXIGENCES.map((e) => e.id)).map((id) => ({ id, label: libelleExigence(EXIGENCES_PAR_ID[id]) }));
  };

  return h(
    'details',
    { class: 'risk action', open: ouvert || null },
    h('summary', {}, resume),
    h(
      'div',
      { class: 'risk-body' },
      h(
        'div',
        { class: 'form-grid' },
        texteChamp('titre', 'Action', { large: true, placeholder: 'ex. Mettre en place des sauvegardes isolées' }),
        texteChamp('responsable', 'Responsable', { placeholder: 'ex. Directeur technique' }),
        texteChamp('echeance', 'Échéance', { type: 'date' }),
        champ({
          label: 'Charge estimée (jours)',
          type: 'number',
          valeur: a.charge ?? '',
          attrs: { min: 0, max: 1000, step: 0.5, inputmode: 'decimal' },
          auChangement: (v) => {
            const n = Number(v);
            a.charge = v === '' || !Number.isFinite(n) ? null : Math.min(1000, Math.max(0, n));
          },
        }),
      ),
      h(
        'div',
        { class: 'control' },
        h('span', { class: 'control-label' }, 'Statut'),
        segmente({
          label: `Statut de ${refAction(index)}`,
          options: Object.entries(STATUTS_ACTION).map(([k, v]) => ({ valeur: k, label: v.court })),
          valeur: a.statut,
          obligatoire: true,
          auChangement: (v) => {
            a.statut = v;
            maj();
          },
        }),
      ),
      selecteurRefs({ label: "Écarts corrigés (étape 2)", valeurs: a.refs, options: ecartsOptions, auChangement: maj }),
      pourquoiZone,
      texteChamp('livrable', 'Preuve attendue à la clôture', { large: true, multiligne: true, placeholder: 'ex. Procès-verbal du test de restauration' }),
      h('div', { class: 'risk-actions' }, h('button', { type: 'button', class: 'btn btn-ghost btn-remove', onclick: retirer }, `Supprimer ${refAction(index)}`)),
    ),
  );
}

function vuePlan() {
  const zoneListe = h('div', { class: 'risks' });
  const filtres = h('div', { class: 'filters' });

  function dessinerListe(ouvrir = null) {
    const items = etat.plan.actions;
    const garde = FILTRES_PLAN.find((f) => f.valeur === filtrePlan).garde;
    const visibles = items
      .map((a, i) => ({ a, i, p: prioriteAction(etat, a).niveau }))
      .filter(({ a, i }) => garde(a) || i === ouvrir)
      .sort((x, y) => x.p - y.p || (x.a.echeance || '9999').localeCompare(y.a.echeance || '9999') || x.i - y.i);
    const nonCouverts = couverturePlan(etat).nonCouverts.length;
    mount(
      zoneListe,
      visibles.length
        ? visibles.map(({ a, i }) =>
            carteAction(a, i, {
              ouvert: i === ouvrir,
              retirer: () => {
                if (!confirm(`Supprimer ${refAction(i)} ? Les actions suivantes seront renumérotées.`)) return;
                items.splice(i, 1);
                changer();
                dessinerListe();
              },
            }),
          )
        : h('p', { class: 'muted' }, items.length ? 'Aucune action ne correspond à ce filtre.' : 'Aucune action pour le moment.'),
      h(
        'div',
        { class: 'row-actions' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              items.push(nouvelleAction());
              changer();
              dessinerListe(items.length - 1);
              zoneListe.querySelector('details[open] input')?.focus();
            },
          },
          '+ Action',
        ),
        nonCouverts > 0 &&
          h(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              onclick: () => {
                const { actions, ajouts } = genererActions(etat);
                etat.plan.actions = actions;
                changer();
                dessinerListe();
                toast(`${ajouts} action${ajouts > 1 ? 's' : ''} créée${ajouts > 1 ? 's' : ''} : regroupez-les et nommez un responsable.`);
              },
            },
            `Créer une action par écart sans action (${nonCouverts})`,
          ),
        h('button', { type: 'button', class: 'btn', onclick: () => {
          telecharger(new Blob(['﻿', csvPlan(etat)], { type: 'text/csv;charset=utf-8' }), `gouvernail-plan-${nomFichier()}.csv`);
          toast("Plan d'action exporté.");
        } }, 'Exporter pour Excel (CSV)'),
      ),
    );
  }

  mount(
    filtres,
    h('span', { class: 'small muted' }, 'Afficher'),
    segmente({
      label: 'Filtrer les actions',
      options: FILTRES_PLAN,
      valeur: filtrePlan,
      auChangement: (v) => {
        filtrePlan = v || 'ouvertes';
        dessinerListe();
      },
    }),
  );
  dessinerListe();

  return [
    h(
      'div',
      { class: 'card intro' },
      h('p', { class: 'eyebrow' }, 'Étape 5 sur 6'),
      h('h2', {}, "Plan d'action"),
      h(
        'p',
        {},
        "Le plan d'action transforme les écarts en travail concret. Pour chaque action, la norme demande ce qui sera fait, avec quelles ressources, qui en est responsable, pour quand, et comment on vérifiera le résultat. C'est le plan de traitement des risques (6.1.3) et la planification des objectifs (6.2).",
      ),
      h(
        'p',
        { class: 'small muted' },
        "La priorité n'est pas choisie à la main : P1 si l'action corrige une clause, obligatoire pour la certification, ou réduit un risque critique ; P2 pour un risque élevé ou modéré, ou une obligation légale ou contractuelle ; P3 sinon. On regroupe plusieurs écarts dans une même action quand c'est le même chantier.",
      ),
    ),
    h(
      'div',
      { class: 'card' },
      enteteCarte('Objectif', '6.2'),
      pourquoi("En mission, tout se cale sur la date de l'audit de certification. Une action prioritaire prévue après cette date est un signal d'alerte."),
      h(
        'div',
        { class: 'form-grid' },
        champ({ label: "Date visée pour l'audit de certification", type: 'date', valeur: etat.plan.jalon, auChangement: (v) => (etat.plan.jalon = v) }),
      ),
    ),
    h('div', { class: 'card' }, enteteCarte('Avancement'), zoneDerivee(syntheseAvancement)),
    h(
      'div',
      { class: 'card' },
      enteteCarte("Ce que relèverait l'auditeur"),
      zoneDerivee(() => listeControles(controlesPlan(etat, dateDuJour()), 'Rien à signaler : chaque écart a une action, un responsable et une échéance tenable.')),
    ),
    h('div', { class: 'card' }, enteteCarte('Actions', '6.1.3 · 6.2'), filtres, zoneListe),
    h(
      'div',
      { class: 'pager' },
      h('a', { class: 'btn', href: '#applicabilite' }, '← Étape 4 : applicabilité'),
      h('a', { class: 'btn btn-primary', href: '#pilotage' }, 'Étape 6 : pilotage →'),
    ),
  ];
}

/* ---------- Étape 6 : pilotage ---------- */

function badgeCouverture(ligne) {
  const e = ETATS_COUVERTURE[ligne.etat];
  return h('span', { class: `moe moe-${e.classe}` }, e.label, ligne.taux != null && ligne.etat !== 'couvert' ? ` · ${pct(ligne.taux)}` : '');
}

function tableCouverture(lignes) {
  return h(
    'div',
    { class: 'table-scroll' },
    h(
      'table',
      { class: 'table mapping' },
      h(
        'thead',
        {},
        h('tr', {}, h('th', { scope: 'col' }, 'Exigence'), h('th', { scope: 'col' }, 'ISO 27001'), h('th', { scope: 'col' }, 'Couverture'), h('th', { scope: 'col' }, 'Actions ouvertes')),
      ),
      h(
        'tbody',
        {},
        lignes.map((l) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, h('span', { class: 'art' }, l.article), l.titre),
            h('td', { class: 'small refs-cell' }, l.refs.join(', ')),
            h('td', {}, badgeCouverture(l)),
            h('td', { class: 'small' }, l.actions.length ? l.actions.join(', ') : '–'),
          ),
        ),
      ),
    ),
  );
}

function vuePilotage() {
  const jour = dateDuJour();
  const org = etat.organisation;
  const e = syntheseEcarts(etat);
  const r = statsRisques(etat);
  const p = statsPlan(etat, jour);
  const jalon = etat.plan.jalon;
  const jours = jalon ? joursEntre(jour, jalon) : null;
  const prep = preparation(etat, jour);
  const echeances = prochainesEcheances(etat, jour);
  const nis2 = qualifierNis2(org);
  const dora = referentielDora(etat);
  const imprimer = () => h('button', { type: 'button', class: 'btn btn-primary no-print', onclick: () => window.print() }, 'Imprimer le rapport (PDF)');

  return [
    h(
      'div',
      { class: 'print-only print-head' },
      h('p', { class: 'eyebrow' }, 'Rapport de pilotage du SMSI'),
      h('h1', {}, org.nom || 'Organisation'),
      h(
        'p',
        { class: 'small muted' },
        [etat.document.redacteur && `Rédigé par : ${etat.document.redacteur}`, etat.document.version && `version ${etat.document.version}`, `édité le ${fmtDate(jour)}`].filter(Boolean).join(' · '),
      ),
    ),
    h(
      'div',
      { class: 'card intro no-print' },
      h('p', { class: 'eyebrow' }, 'Étape 6 sur 6'),
      h('h2', {}, 'Pilotage du SMSI'),
      h(
        'p',
        {},
        "Cette page rassemble les cinq étapes pour la direction : où en est-on, qu'est-ce qui bloque encore la certification, et ce que le travail ISO 27001 couvre déjà de NIS2 et de DORA. C'est le support de la revue de direction (9.3) et le rapport qu'on remet en fin de mission.",
      ),
      h('p', { class: 'small muted' }, "Rien n'est saisi ici : tout se recalcule à partir des étapes précédentes."),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Synthèse pour la direction', '9.3'),
      h('div', { class: 'exec' }, syntheseDirection(etat, jour).map((t) => h('p', {}, t))),
      h('div', { class: 'row-actions' }, imprimer()),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Indicateurs', '9.1'),
      h(
        'div',
        { class: 'tiles tiles-5' },
        tuile("Avant l'audit", jours == null ? '–' : jours >= 0 ? `${fmtEntier.format(jours)} j` : 'Dépassé', jalon ? `audit visé le ${fmtDate(jalon)}` : 'date à fixer à l’étape 5', 'tile-accent'),
        tuile('Conformité des clauses', pct(e.clauses.taux), 'obligatoires pour la certification', 'tile-accent'),
        tuile("Conformité de l'Annexe A", pct(e.annexe.taux), `${e.annexe.evaluees} mesures évaluées`),
        tuile('Risques graves après traitement', String(r.residuel.critique + r.residuel.eleve), `contre ${r.brut.critique + r.brut.eleve} aujourd'hui`),
        tuile("Plan d'action", pct(p.nb ? p.parStatut.terminee / p.nb : null), `${p.parStatut.terminee} action${p.parStatut.terminee > 1 ? 's' : ''} terminée${p.parStatut.terminee > 1 ? 's' : ''} sur ${p.nb}`, p.enRetard ? 'tile-danger' : ''),
      ),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte("Préparation à l'audit"),
      pourquoi("Un point bloquant, c'est ce qu'un auditeur relèverait comme non-conformité. L'objectif est d'arriver à zéro partout avant l'audit de certification."),
      h(
        'div',
        { class: 'table-scroll' },
        h(
          'table',
          { class: 'table' },
          h(
            'thead',
            {},
            h('tr', {}, h('th', { scope: 'col' }, 'Étape'), h('th', { scope: 'col', class: 'num' }, 'Points bloquants'), h('th', { scope: 'col', class: 'num' }, 'Conseils'), h('th', { scope: 'col' }, 'État')),
          ),
          h(
            'tbody',
            {},
            prep.map((x, i) =>
              h(
                'tr',
                {},
                h('th', { scope: 'row' }, h('a', { href: `#${x.id}` }, `${i + 1}. ${x.nom}`)),
                h('td', { class: 'num' }, String(x.alertes)),
                h('td', { class: 'num' }, String(x.conseils)),
                h('td', {}, h('span', { class: `moe moe-${x.alertes ? 'ko' : x.conseils ? 'partiel' : 'ok'}` }, x.alertes ? 'À corriger' : x.conseils ? 'À améliorer' : 'Prêt')),
              ),
            ),
          ),
        ),
      ),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('Prochaines échéances', '6.2'),
      echeances.length
        ? h(
            'div',
            { class: 'table-scroll' },
            h(
              'table',
              { class: 'table' },
              h(
                'thead',
                {},
                h('tr', {}, h('th', { scope: 'col' }, 'Échéance'), h('th', { scope: 'col' }, 'Action'), h('th', { scope: 'col' }, 'Responsable'), h('th', { scope: 'col' }, 'Priorité')),
              ),
              h(
                'tbody',
                {},
                echeances.map((x) =>
                  h(
                    'tr',
                    {},
                    h('td', { class: `due${x.retard ? ' due-late' : ''}` }, fmtDate(x.echeance), x.retard && ' (en retard)'),
                    h('th', { scope: 'row' }, h('span', { class: 'art' }, x.ref), x.titre || 'Action sans titre'),
                    h('td', {}, x.responsable || '–'),
                    h('td', {}, h('span', { class: `prio prio-${x.priorite}` }, PRIORITES[x.priorite].label)),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, "Aucune action ouverte avec une échéance. Le plan d'action se construit à l'étape 5."),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte('NIS2 : ce que le SMSI couvre déjà'),
      pourquoi(
        ['essentielle', 'importante'].includes(nis2.statut)
          ? `Qualification à l'étape 1 : entité ${nis2.statut}. Les mesures de l'article 21 recoupent largement l'Annexe A d'ISO 27001 : chaque ligne reprend le taux de conformité des exigences ISO correspondantes.`
          : "Selon l'étape 1, l'organisation n'est pas, ou pas encore, qualifiée au titre de NIS2. La correspondance reste utile : les clients et les assureurs posent souvent les mêmes questions.",
      ),
      tableCouverture(couvertureReferentiel(etat, NIS2_EXIGENCES)),
    ),

    h(
      'div',
      { class: 'card' },
      enteteCarte(dora ? `DORA : ${dora.titre.charAt(0).toLowerCase()}${dora.titre.slice(1)}` : 'DORA'),
      dora
        ? [
            pourquoi(
              org.roleDora === 'prestataire-tic'
                ? "DORA ne s'applique pas directement à un prestataire, mais ses clients financiers doivent faire figurer ces clauses dans leurs contrats. Pouvoir montrer qu'on les tient déjà est un argument commercial fort."
                : "Pour une entité financière, DORA s'applique directement. ISO 27001 en couvre une bonne partie, mais pas les obligations propres au secteur (classification des incidents, registre d'information des prestataires, tests avancés).",
            ),
            tableCouverture(couvertureReferentiel(etat, dora.lignes)),
          ]
        : h('p', { class: 'muted' }, "Aucun lien avec le secteur financier n'est indiqué à l'étape 1."),
    ),

    h('p', { class: 'small muted' }, "Correspondances indicatives entre textes, à confirmer avec le juridique : les intitulés sont résumés, le texte officiel fait foi."),

    h('div', { class: 'pager' }, h('a', { class: 'btn', href: '#plan' }, "← Étape 5 : plan d'action"), imprimer()),
  ];
}

/* ---------- Navigation ---------- */

function etapeCourante() {
  const id = location.hash.slice(1);
  return ETAPES.find((e) => e.id === id && e.prete) ?? ETAPES[0];
}

function afficher() {
  const courante = etapeCourante();
  mount(
    document.getElementById('tabs'),
    ETAPES.map((e, i) =>
      e.prete
        ? h('a', { href: `#${e.id}`, 'aria-current': e === courante ? 'page' : null }, h('span', { class: 'tab-num' }, i + 1), e.nom)
        : h('span', { class: 'tab-off', 'aria-disabled': 'true', title: 'Étape à venir' }, h('span', { class: 'tab-num' }, i + 1), e.nom),
    ),
  );
  derivees.clear();
  const vues = { contexte: vueContexte, ecarts: vueEcarts, risques: vueRisques, applicabilite: vueApplicabilite, plan: vuePlan, pilotage: vuePilotage };
  mount(document.getElementById('main'), vues[courante.id]());
}

/* ---------- Barre d'outils ---------- */

function dossierNonVide() {
  const o = etat.organisation;
  return Boolean(o.nom || o.activite || etat.enjeux.length || etat.parties.length || etat.perimetre.elements.length || Object.keys(etat.ecarts).length || etat.risques.liste.length || Object.keys(etat.applicabilite).length || etat.plan.actions.length);
}

function remplacer(nouvel, message) {
  etat = nouvel;
  enregistrer();
  afficher();
  toast(message);
}

document.getElementById('btn-demo').addEventListener('click', () => {
  if (dossierNonVide() && !confirm("Remplacer le dossier en cours par l'exemple Néréide Solutions ?")) return;
  remplacer(nettoyerEtat(structuredClone(DEMO)), 'Exemple fictif chargé : Néréide Solutions.');
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (!confirm('Effacer tout le dossier ? Pensez à l’exporter avant si vous voulez le garder.')) return;
  remplacer(etatVide(), 'Dossier réinitialisé.');
});

function nomFichier() {
  const nom = (etat.organisation.nom || 'dossier')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return nom || 'dossier';
}

function telecharger(blob, nom) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.getElementById('btn-export').addEventListener('click', () => {
  telecharger(new Blob([JSON.stringify(etat, null, 2)], { type: 'application/json' }), `gouvernail-${nomFichier()}.json`);
  toast('Dossier exporté.');
});

const fichier = document.getElementById('file-input');
document.getElementById('btn-import').addEventListener('click', () => fichier.click());
fichier.addEventListener('change', async () => {
  const f = fichier.files?.[0];
  fichier.value = '';
  if (!f) return;
  if (f.size > TAILLE_MAX_IMPORT) return toast('Fichier trop volumineux (1 Mo maximum).');
  try {
    const nouvel = nettoyerEtat(JSON.parse(await f.text()));
    if (dossierNonVide() && !confirm('Remplacer le dossier en cours par le fichier importé ?')) return;
    remplacer(nouvel, 'Dossier importé.');
  } catch (e) {
    toast(e instanceof SyntaxError ? 'Fichier illisible : JSON invalide.' : e.message);
  }
});

window.addEventListener('hashchange', () => {
  afficher();
  window.scrollTo(0, 0);
});
afficher();

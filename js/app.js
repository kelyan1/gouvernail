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
} from './engine.js';
import { h, mount } from './dom.js';
import { DEMO } from './data/demo.js';

const CLE_STOCKAGE = 'gouvernail:etat';
const TAILLE_MAX_IMPORT = 1024 * 1024;

const ETAPES = [
  { id: 'contexte', nom: 'Contexte', prete: true },
  { id: 'ecarts', nom: "Analyse d'écarts" },
  { id: 'risques', nom: 'Risques' },
  { id: 'applicabilite', nom: 'Applicabilité' },
  { id: 'plan', nom: "Plan d'action" },
  { id: 'pilotage', nom: 'Pilotage' },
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
      zoneDerivee(() => {
        const points = controlesContexte(etat);
        if (!points.length) return h('p', { class: 'ok-line' }, 'Rien à signaler sur les clauses 4.1 à 4.3 : le contexte est prêt pour l’analyse d’écarts.');
        const alertes = points.filter((p) => p.niveau === 'alerte').length;
        return [
          h(
            'p',
            { class: 'muted' },
            `${alertes} point${alertes > 1 ? 's' : ''} bloquant${alertes > 1 ? 's' : ''} et ${points.length - alertes} conseil${points.length - alertes > 1 ? 's' : ''}. Ils se mettent à jour pendant la saisie.`,
          ),
          h(
            'ul',
            { class: 'checks' },
            points.map((p) =>
              h('li', { class: `check check-${p.niveau}` }, h('span', { class: 'check-tag' }, p.niveau === 'alerte' ? 'À corriger' : 'Conseil'), h('span', { class: 'clause' }, p.clause), h('span', {}, p.message)),
            ),
          ),
        ];
      }),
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

    h('div', { class: 'next' }, h('span', { class: 'btn btn-disabled', 'aria-disabled': 'true' }, "Étape 2 : analyse d'écarts (à venir)")),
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
  mount(document.getElementById('main'), vueContexte());
}

/* ---------- Barre d'outils ---------- */

function dossierNonVide() {
  const o = etat.organisation;
  return Boolean(o.nom || o.activite || etat.enjeux.length || etat.parties.length || etat.perimetre.elements.length);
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

document.getElementById('btn-export').addEventListener('click', () => {
  const nom = (etat.organisation.nom || 'dossier')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const blob = new Blob([JSON.stringify(etat, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: `gouvernail-${nom || 'dossier'}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

window.addEventListener('hashchange', afficher);
afficher();

# Gouvernail

Un outil pour piloter un projet de certification ISO 27001, de l'analyse du contexte jusqu'au rapport pour la direction, avec les liens vers NIS2 et DORA.

👉 **[Tester l'outil en ligne](https://kelyan1.github.io/gouvernail/)**. Rien à installer, il suffit de cliquer sur « Charger l'exemple » pour parcourir un dossier complet.

| Analyse d'écarts | Risques |
| --- | --- |
| ![Analyse d'écarts](docs/ecarts.jpg) | ![Cartographie des risques](docs/risques.jpg) |

| Plan d'action | Pilotage |
| --- | --- |
| ![Plan d'action](docs/plan-action.jpg) | ![Pilotage](docs/pilotage.jpg) |

## Pourquoi ce projet

Je cherche un premier poste en GRC, en cabinet de conseil puis dans le secteur bancaire. Pendant mon stage en conseil cybersécurité, j'ai travaillé sur un diagnostic de maturité Zero Trust : questionnaires, analyse d'écarts et feuilles de route. Je n'ai donc vu qu'une partie du sujet.

Je voulais comprendre le cycle complet d'un projet ISO 27001, du jour où le client dit « nos banques exigent la certification » jusqu'à la revue de direction. J'ai donc construit l'outil que j'aurais aimé avoir en mission, et je l'ai appliqué à une entreprise fictive du début à la fin.

## L'exemple fourni

Néréide Solutions est un éditeur SaaS fictif de 160 personnes, basé à Nantes. Il édite une plateforme de gestion pour des courtiers en assurance et des banques régionales. Deux de ces banques exigent la certification ISO 27001 sous 18 mois pour renouveler leurs contrats, soit environ 30 % du chiffre d'affaires. Elles répercutent aussi les clauses de DORA dans leurs contrats, et Néréide serait une entité importante au sens de NIS2.

J'ai rempli les six étapes pour cette entreprise. J'ai aussi laissé quelques erreurs volontaires, comme une interface sans contrat avec l'agence de Lyon ou une action marquée terminée alors que l'écart n'a pas été revérifié. Ce sont les points qu'un auditeur relèverait, et l'outil les signale.

## Les six étapes

1. Je décris d'abord l'entreprise, ses enjeux internes et externes, les parties intéressées et le périmètre du SMSI (clauses 4.1 à 4.3). L'outil en déduit la qualification NIS2, la position vis-à-vis de DORA et le rôle au sens du RGPD.
2. L'analyse d'écarts confronte l'existant aux 25 exigences des clauses 4 à 10 et aux 93 mesures de l'Annexe A. Pour chacune, je note un statut, le constat et les preuves consultées.
3. Le registre des risques relie chaque scénario aux écarts qu'il exploite. Chaque risque est coté avant et après traitement, avec un propriétaire et une des quatre options de l'ISO 27005 (réduire, partager, éviter, accepter).
4. La déclaration d'applicabilité reprend les 93 mesures. Elle dit lesquelles sont retenues et pourquoi (un risque, une loi, un contrat ou une bonne pratique), et justifie chaque exclusion.
5. Le plan d'action regroupe les écarts en chantiers, avec un responsable, une échéance, une charge et la preuve attendue à la clôture. Pour Néréide, les 103 écarts tiennent en 21 actions.
6. La page de pilotage rassemble tout pour la direction. On y trouve une synthèse rédigée automatiquement, les indicateurs, la préparation à l'audit étape par étape, la correspondance avec NIS2 et DORA, et un rapport à imprimer en PDF.

Les étapes s'alimentent entre elles. Les vulnérabilités d'un risque sont les écarts de l'étape 2, les risques justifient les mesures de la déclaration d'applicabilité, et la priorité d'une action se déduit des risques qu'elle réduit. Rien n'est saisi deux fois.

## Les règles de calcul

| Élément | Règle |
| --- | --- |
| Taux de conformité | Conforme vaut 1, partiel 0,5, non conforme 0. Les mesures non applicables ne comptent pas |
| Niveau d'un risque | Gravité × vraisemblance, chacune notée de 1 à 4. Faible jusqu'à 3, modéré jusqu'à 6, élevé jusqu'à 9, critique au-delà |
| Seuil d'acceptation | 6 par défaut. Un risque résiduel au-dessus doit être réduit ou accepté par écrit par son propriétaire |
| Priorité d'une action | P1 si elle corrige une clause ou réduit un risque critique, P2 pour un risque élevé ou modéré ou une obligation légale ou contractuelle, P3 sinon |
| Couverture NIS2 et DORA | Taux de conformité des exigences ISO 27001 qui correspondent à chaque article |

## Ce que l'outil vérifie

Chaque étape a un encadré « Ce que relèverait l'auditeur ». Il se met à jour pendant la saisie et sépare les points bloquants des simples conseils. Voici quelques exemples parmi la cinquantaine de contrôles.

- Une clause des chapitres 4 à 10 ne peut pas être déclarée non applicable, l'outil le refuse.
- Un risque sans propriétaire, ou un risque résiduel plus élevé que le risque brut, est signalé.
- Une mesure exclue de la déclaration d'applicabilité alors qu'un risque l'utilise est une incohérence classique en audit.
- Une action prioritaire prévue après la date de l'audit de certification est signalée comme bloquante.
- Depuis l'amendement de 2024, la norme demande de se prononcer sur le changement climatique. L'outil le rappelle si la question n'est pas traitée.

## La sécurité de l'outil lui-même

Un dossier ISO 27001 liste les faiblesses d'une entreprise, il ne doit pas fuiter. J'ai essayé d'appliquer à l'outil ce que je recommanderais à un client.

- Tout reste dans le navigateur. Il n'y a pas de serveur et aucune donnée n'est envoyée nulle part.
- Je n'utilise aucune bibliothèque externe, pour ne pas dépendre d'une chaîne d'approvisionnement.
- Une politique CSP stricte bloque les scripts, les styles et les connexions non prévus.
- Le texte saisi n'est jamais interprété comme du HTML, ce qui ferme la porte aux injections de script.
- Les fichiers importés sont vérifiés champ par champ (types, listes de valeurs, longueurs, 1 Mo au maximum).
- Les exports pour Excel neutralisent les cellules qui commencent par `=`, `+`, `-` ou `@`, pour éviter l'injection de formules.

## Ce que l'outil ne fait pas

- Il ne remplace pas la norme. Les intitulés des mesures sont reformulés et les preuves attendues sont les miennes, car le texte de l'ISO est protégé.
- Les correspondances avec NIS2 et DORA sont indicatives. En mission, elles seraient à valider avec le juridique, et la loi française de transposition de NIS2 peut préciser certains points.
- Il gère un seul dossier à la fois, sans comptes ni travail à plusieurs.
- Les données sont stockées en clair dans le navigateur. Sur un poste partagé, mieux vaut exporter le dossier puis cliquer sur « Réinitialiser ».

## Lancer le projet en local

Il n'y a rien à installer, un petit serveur web suffit.

```bash
python3 -m http.server 8733 --bind 127.0.0.1
```

Ouvrez ensuite <http://localhost:8733>. Les tests du moteur se lancent sur <http://localhost:8733/tests/> ou avec `node tests/node.mjs`. Ils tournent aussi automatiquement sur GitHub à chaque modification.

<details>
<summary>Organisation des fichiers</summary>

```
index.html                      Page principale
css/styles.css                  Styles (thème clair et sombre, impression)
js/app.js                       Interface des six étapes
js/engine.js                    Calculs, contrôles de cohérence, validation des imports
js/dom.js                       Création des éléments sans innerHTML
js/data/iso27001.js             Clauses et mesures de l'Annexe A
js/data/reglementaire.js        Secteurs NIS2, rôles DORA et RGPD
js/data/risques.js              Échelles de gravité et de vraisemblance
js/data/applicabilite.js        Décisions et motifs de la déclaration d'applicabilité
js/data/plan.js                 Statuts et priorités des actions
js/data/correspondances.js      Correspondances NIS2 et DORA
js/data/demo*.js                Dossier fictif de Néréide Solutions
tests/                          Tests du moteur
```
</details>

---

Projet personnel. Néréide Solutions est une entreprise fictive. Les qualifications réglementaires et les correspondances sont indicatives. Licence [MIT](LICENSE).

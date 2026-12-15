/* ================= protocole écrit dans le dépôt de données (LISEZMOI-AGENTS.md) ================= */
const PROTO_V=2;
const PROTOCOLE=`# Studio de jeux — protocole v2 pour les agents et l'orchestrateur

Ce dépôt (privé) contient les données de l'appli « Demandes de jeux ». Chaque élément est un fichier JSON.
L'appli lit et écrit ces fichiers avec l'API GitHub ; l'orchestrateur et les agents (Claude, Codex, ChatGPT…) font de même,
en respectant les règles ci-dessous. Version du protocole : ${PROTO_V}.

## Fichiers

| Fichier | Contenu |
|---|---|
| \`studio.json\` | Réglages : \`gameDirector\` (id d'agent), \`autoAudit\`, \`quotas\` par moteur (\`claude\`, \`codex\`, \`chatgpt\` : \`jusqua\` AAAA-MM-JJ), \`modeles\` de projet |
| \`jeux/<id>.json\` | Un jeu : \`nom\`, \`depot\` (« propriétaire/dépôt »), \`etape\`, \`gdd\` (Markdown), \`decisions\`, \`jalons\`, \`builds\`, \`sections\` |
| \`taches/<id>.json\` | Une tâche : \`jeu\`, \`titre\`, \`description\`, \`section\`, \`etape\`, \`competence\`, \`dependDe\` (ids de tâches), \`debut\`, \`echeance\`, \`missions\` (ids, dans l'ordre), \`mission\` (mission en cours), \`qualite\` |
| \`agents/<id>.json\` | Un agent (rôle logique) : \`nom\`, \`type\` (moteur : claude, codex, chatgpt, humain, autre), \`role\`, \`competences\`, \`disponible\`, \`compteGithub\`, \`perimetre\` (\`jeux\`, \`dossiers\`, \`actions\`), \`consignes\` |
| \`missions/<id>.json\` | L'exécution d'une tâche par un agent : \`type\` (\`production\` ou \`audit\`), \`tache\`, \`jeu\`, \`agent\`, \`statut\`, \`priorite\`, \`tentative\`, \`branche\`, \`pr\`, \`instructions\`, \`verrou\`, \`executions\`, \`messages\`, \`preuves\` |
| \`assets/<id>.json\` | Un élément de la bibliothèque commune : \`categorie\`, \`version\`, \`auteur\`, \`licence\`, \`source\`, \`triangles\`, \`lods\`, \`unity\`, \`test\`, \`projets\`, \`media\` |
| \`medias/<id>.jpg\` | Capture d'un asset |
| \`pc/etat.json\` | (écrit par l'orchestrateur) état de l'ordinateur de production |

Dates : \`maj\`, \`cree\`, \`date\`, \`debut\`/\`fin\` d'exécution et \`jusqua\` d'un verrou sont en millisecondes depuis 1970 ;
\`echeance\`, \`debut\` d'une tâche et les dates de jalons sont au format \`AAAA-MM-JJ\`.
Un élément avec \`supprime\` > 0 est dans la corbeille : l'ignorer.

## Valeurs possibles

- Étape d'un jeu : \`demande\`, \`etude\`, \`validee\`, \`conception\`, \`dev\`, \`tests\`, \`publie\`
- Étape d'une tâche : \`backlog\`, \`production\`, \`audit\`, \`validation\`, \`termine\`
- Statut d'une mission : \`a_faire\` (préparée), \`prete\` (lancée : à exécuter), \`en_cours\`, \`pause\`, \`rapport\`, \`bloquee\`, \`validee\`, \`refusee\` (annulée)
- Résultat : \`PASS\`, \`FAIL\`, \`BLOCKED\`
- Actions de périmètre : ${ACTIONS.map(a=>'`'+a.id+'` ('+a.nom.toLowerCase()+')').join(', ')}
- Type de message : \`instruction\`, \`reponse\`, \`question\`, \`rapport\`

## Circuit imposé d'une tâche

1. **Production** : une mission \`production\` est confiée à un agent qui a la compétence demandée et le jeu dans son périmètre. Une tâche dont une dépendance (\`dependDe\`) n'est pas \`termine\` ne doit pas être exécutée.
2. **Rapport du producteur** : l'agent ajoute un message \`rapport\` avec \`resultat\`.
3. **Audit indépendant** : si le rapport est PASS, la tâche passe en \`audit\` et une mission \`audit\` est confiée à un **autre** agent que le producteur (de préférence le Game Director).
4. **Contrôle qualité PASS** : si l'audit est PASS, la tâche passe en \`validation\` avec \`qualite.resultat = "PASS"\`, \`qualite.source = "audit"\`. Si l'audit est FAIL, la tâche revient en \`production\` et la mission de production est relancée (\`tentative\` + 1).
5. **Validation humaine** puis **Terminé** : réservées à l'humain, dans l'appli. Un agent ne met jamais une tâche à \`termine\` ni une mission à \`validee\`.

## Exécuter une mission (orchestrateur)

1. Ne prendre que les missions \`statut = "prete"\`, dont l'agent est disponible (\`disponible\`, pas de quota épuisé pour son moteur dans \`studio.json\`).
2. **Verrouiller** avant d'exécuter : lire le fichier (et son \`sha\`), vérifier que \`verrou\` est vide ou expiré, puis écrire
   \`"verrou": {"par": "<id agent>", "run": "<identifiant unique d'exécution>", "jusqua": <ms>}\`, \`"statut": "en_cours"\`
   et ajouter à \`executions\` \`{"id": "<run>", "run": "<run>", "agent": "<id agent>", "debut": <ms>, "statut": "en_cours"}\`,
   en envoyant le \`sha\` lu. Si GitHub répond 409 ou 422, un autre exécutant a pris la mission : abandonner, ne rien exécuter.
3. Prolonger \`verrou.jusqua\` pendant l'exécution (toutes les 5 minutes par exemple). Un même \`run\` ne s'exécute qu'une fois.
4. Si le statut devient \`pause\` ou \`refusee\` dans l'appli : arrêter l'exécution, libérer le verrou, noter \`statut\` de l'exécution à \`interrompue\`.
5. En finissant : ajouter un message \`{"id": "<unique>", "de": "<id agent>", "type": "rapport", "texte": "...", "resultat": "PASS|FAIL|BLOCKED", "date": <ms>, "run": "<run>"}\`,
   mettre \`statut\` à \`rapport\` (\`bloquee\` si BLOCKED), \`resultat\`, \`pr\` (lien de la pull request), \`preuves.commits\` (sha),
   compléter l'exécution (\`fin\`, \`statut\` : \`terminee\` ou \`erreur\`, \`note\`) et vider \`verrou\` (\`null\`).
6. Pour une question à l'humain : message \`type: "question"\` ; l'appli l'affiche dans « Mes validations ».

## Sécurité

- Chaque agent ou orchestrateur utilise **sa propre clé GitHub**, limitée aux dépôts nécessaires ; \`compteGithub\` de l'agent indique le compte qui signe ses commits et pull requests. L'appli compare l'auteur de la pull request à ce compte.
- Respecter \`perimetre\` : jeux autorisés (\`"*"\` = tous), dossiers autorisés (préfixes de chemins), actions autorisées. L'appli vérifie les fichiers modifiés par la pull request et signale tout fichier hors périmètre.
- Ne jamais écrire directement dans la branche principale d'un jeu : travailler dans \`branche\` et ouvrir une pull request. Protéger la branche principale sur GitHub (Settings → Branches → « Require a pull request before merging »).
- Ne jamais supprimer de fichier, de champ inconnu ni de message existant. Toujours mettre \`maj\` à l'heure actuelle (ms).
- Toujours écrire avec le \`sha\` lu juste avant ; en cas de conflit, relire, refaire la modification sur la version à jour, puis réessayer.
- Limiter le débit : une seule écriture à la fois par fichier, 3 requêtes simultanées au plus, respecter l'en-tête \`Retry-After\` de GitHub.

## État de l'ordinateur (\`pc/etat.json\`)

\`\`\`json
{"date": 1765800000000, "machine": "ForSure", "outils": [{"nom": "Unity", "ok": true, "detail": "6000.0"}, {"nom": "Blender", "ok": true}, {"nom": "MCP Unity", "ok": false}]}
\`\`\`
À réécrire régulièrement (toutes les 5 minutes par exemple). Sans signal depuis plus de 10 minutes, l'appli considère l'ordinateur comme éteint.
`;

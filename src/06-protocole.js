/* ================= protocole écrit dans le dépôt de données (LISEZMOI-AGENTS.md) ================= */
const PROTO_V=4;
const PROTOCOLE=`# Studio de jeux — protocole v${PROTO_V} pour les agents et l'orchestrateur

Ce dépôt (privé) contient les données de l'appli « Demandes de jeux ». Chaque élément est un fichier JSON.
L'appli lit et écrit ces fichiers avec l'API GitHub ; l'orchestrateur et les agents (Claude, Codex, ChatGPT…) font de même,
en respectant les règles ci-dessous. Version du protocole : ${PROTO_V} (appli ${APPV}).

Nouveautés de la v4 (appli 1.5.0), toutes compatibles avec la v3 :
- **recette humaine** : une tâche n'est terminée qu'après la recette de l'humain dans Unity (\`taches/<id>.json\` → \`recette\`),
  liée à la tentative et au commit vus ; liste des points dans \`studio.json\` → \`recette\` (liste vide = pas de recette) ;
- **tâches « Test en jeu (vous) »** (\`competence\` = \`"Test en jeu (vous)"\`) : réservées à l'humain, jamais confiées à un agent ;
- **cahier des charges dans le dépôt du jeu** : \`jeux/<id>.json\` → \`gddFichier\` (chemin du fichier complet) ;
- **bibliothèque et images du PC** : \`studio.json\` → \`dossierImages\`, \`assets/<id>.json\` → \`chemin\`, \`fichiers\` (empreintes sha256), \`scan\` ;
  les images lourdes ne vont jamais dans Git ;
- **agent de secours** : quand un quota est épuisé, l'appli passe les missions \`a_faire\` et \`prete\` des agents touchés à un autre agent.

Nouveautés de la v3 : chaque audit vise une tentative, une exécution et un commit précis (\`cible\`) ; statut \`obsolete\` ;
champ \`lancement\` ; \`executions[].tentative\` ; vérification complète des pull requests (\`preuves.verif.statut\`) ;
dossiers de périmètre stricts ; deux clés GitHub séparées ; les champs inconnus sont conservés.

## Fichiers

| Fichier | Contenu |
|---|---|
| \`studio.json\` | Réglages : \`gameDirector\` (id d'agent), \`autoAudit\`, \`quotas\` par moteur (\`claude\`, \`codex\`, \`chatgpt\` : \`jusqua\` AAAA-MM-JJ), \`modeles\` de projet, \`dossierImages\` (dossier des images sur le PC de production), \`recette\` (points de la recette humaine) |
| \`jeux/<id>.json\` | Un jeu : \`nom\`, \`depot\` (« propriétaire/dépôt »), \`etape\`, \`gdd\` (Markdown), \`gddFichier\` (chemin du cahier des charges complet dans \`depot\`), \`decisions\`, \`jalons\`, \`builds\`, \`sections\` |
| \`taches/<id>.json\` | Une tâche : \`jeu\`, \`titre\`, \`description\`, \`section\`, \`etape\`, \`competence\`, \`dependDe\` (ids de tâches), \`debut\`, \`echeance\`, \`missions\` (ids, dans l'ordre), \`mission\` (dernière mission), \`qualite\`, \`recette\` (écrite par l'humain seulement) |
| \`agents/<id>.json\` | Un agent (rôle logique) : \`nom\`, \`type\` (moteur : claude, codex, chatgpt, humain, autre), \`role\`, \`competences\`, \`disponible\`, \`compteGithub\`, \`perimetre\` (\`jeux\`, \`dossiers\`, \`actions\`), \`consignes\` |
| \`missions/<id>.json\` | L'exécution d'une tâche par un agent : \`type\` (\`production\` ou \`audit\`), \`tache\`, \`jeu\`, \`agent\`, \`statut\`, \`lancement\`, \`priorite\`, \`tentative\`, \`branche\`, \`pr\`, \`cible\` (audit), \`instructions\`, \`verrou\`, \`executions\`, \`messages\`, \`preuves\` |
| \`assets/<id>.json\` | Un élément de la bibliothèque commune : \`categorie\`, \`version\`, \`auteur\`, \`licence\`, \`source\`, \`triangles\`, \`lods\`, \`unity\`, \`test\`, \`projets\`, \`media\`, \`chemin\` (dossier relatif à \`studio.dossierImages\`), \`fichiers\` (\`nom\`, \`octets\`, \`empreinte\` sha256, \`l\`, \`h\`, \`manquant\`), \`scan\` |
| \`medias/<id>.jpg\` | Capture ou miniature d'un asset (petite image ; les originaux restent sur le PC) |
| \`pc/etat.json\` | (écrit par l'orchestrateur) état de l'ordinateur de production |

Dates : \`maj\`, \`cree\`, \`date\`, \`debut\`/\`fin\` d'exécution et \`jusqua\` d'un verrou sont en millisecondes depuis 1970 ;
\`echeance\`, \`debut\` d'une tâche et les dates de jalons sont au format \`AAAA-MM-JJ\`.
Un élément avec \`supprime\` > 0 est dans la corbeille : l'ignorer.

**Champs inconnus** : l'appli conserve tous les champs qu'elle ne connaît pas, à tous les niveaux (fichier, \`verrou\`,
\`executions[]\`, \`messages[]\`, \`preuves\`, \`cible\`, \`qualite\`…). L'orchestrateur peut donc ajouter ses propres champs
(par exemple \`"orch": {...}\`) ; ils ne seront ni effacés ni modifiés. Éviter seulement les noms \`__proto__\`, \`constructor\`, \`prototype\`.

## Valeurs possibles

- Étape d'un jeu : \`demande\`, \`etude\`, \`validee\`, \`conception\`, \`dev\`, \`tests\`, \`publie\`
- Étape d'une tâche : \`backlog\`, \`production\`, \`audit\`, \`validation\`, \`termine\`
- Statut d'une mission :
  - \`a_faire\` : **à lancer**. Préparée, jamais exécutée, ou à relancer à la main. L'orchestrateur ne la prend PAS.
  - \`prete\` : **en file**. L'humain l'a lancée pour l'orchestrateur (\`lancement = "orchestrateur"\`) : à exécuter.
  - \`en_cours\` : une exécution a **réellement** commencé (verrou posé par l'orchestrateur, ou consignes envoyées à la main).
  - \`pause\`, \`rapport\` (rapport reçu), \`bloquee\`, \`validee\`, \`refusee\` (annulée), \`obsolete\` (audit périmé : le travail a changé).
- \`lancement\` : \`""\` (jamais lancée), \`"orchestrateur"\`, \`"manuel"\` (consignes copiées et envoyées par l'humain).
- Résultat : \`PASS\`, \`FAIL\`, \`BLOCKED\`
- Actions de périmètre : ${ACTIONS.map(a=>'`'+a.id+'` ('+a.nom.toLowerCase()+')').join(', ')}
- Type de message : \`instruction\`, \`reponse\`, \`question\`, \`rapport\`, \`a\` (journal de l'appli)

## Circuit imposé d'une tâche

1. **Production** : une mission \`production\` est confiée à un agent qui a la compétence demandée et le jeu dans son périmètre.
   Une tâche est **bloquée** tant qu'une de ses dépendances (\`dependDe\`) n'est pas \`termine\`, **y compris** si cette dépendance
   est dans la corbeille (\`supprime\` > 0) sans être terminée, ou si son fichier est introuvable. Ne pas l'exécuter.
2. **Rapport du producteur** : l'agent ajoute un message \`rapport\` avec \`resultat\` et \`run\`, et indique le commit livré
   (\`preuves.commit\` : sha du dernier commit de la pull request ; \`preuves.commits\` : tous les sha).
3. **Audit indépendant** : si le rapport est PASS, la tâche passe en \`audit\` et **une seule** mission \`audit\` active est confiée
   à un **autre** agent que le producteur. Elle porte \`cible\` = le travail audité :
   \`{"mission": "<id production>", "tentative": <n>, "run": "<run du rapport>", "commit": "<sha>", "pr": "<lien>", "branche": "<branche>"}\`.
   Si le commit de la pull request n'est plus \`cible.commit\`, l'auditeur s'arrête et répond BLOCKED.
4. **Contrôle qualité PASS** : si l'audit est PASS **et que sa \`cible\` correspond encore exactement** à la production actuelle
   (même mission, même tentative, même run, même commit, même pull request, même branche), la tâche passe en \`validation\` avec
   \`qualite\` = \`{"resultat": "PASS", "source": "audit", "mission": "<id audit>", "tentative", "run", "commit"}\`.
   Si l'audit est FAIL, la tâche revient en \`production\`, l'audit passe à \`validee\` et la production est relancée (voir plus bas).
5. **Recette et validation humaines** puis **Terminé** : réservées à l'humain, dans l'appli. Refusées si l'audit n'est plus valable,
   si la vérification de la pull request n'est pas \`ok\`, ou si la recette manque. La recette
   \`{"date", "par", "mission", "tentative", "commit", "points": [...], "note"}\` ne vaut que pour la mission, la tentative et le commit
   qu'elle a vus. Un agent ne met jamais une tâche à \`termine\` ni une mission à \`validee\`, et n'écrit jamais \`recette\`.

Une tâche dont \`competence\` vaut \`"Test en jeu (vous)"\` est faite par l'humain lui-même dans Unity : ne jamais lui créer de
mission ; elle se termine par la recette de l'humain dès que ses dépendances sont terminées.

### Cahier des charges et bibliothèque

- Si \`gddFichier\` est renseigné, le cahier des charges complet est ce fichier du dépôt du jeu : le lire avant de travailler. Les
  consignes n'en donnent que le sommaire et les parties utiles à la tâche.
- Avant de créer un élément (personnage, ville, véhicule, arme, animation, son, composant) : **réutiliser** ce qui existe dans
  \`assets/\`, sinon **adapter** un élément existant (en citant son nom et sa version), sinon seulement **créer**. Le rapport dit lequel.
- Les images, textures et modèles lourds restent sur le PC de production, dans \`studio.dossierImages\` + \`chemin\` de l'asset :
  ne jamais les ajouter à Git. Git garde le code, les fiches JSON, les chemins, les empreintes et de petites miniatures.

### Quota épuisé : agent de secours

Quand un quota de moteur (\`studio.quotas\`) ou d'agent (\`quotaJusqua\`) est déclaré épuisé, l'appli confie les missions
\`a_faire\` et \`prete\` des agents touchés à un autre agent disponible qui a la compétence (pour un audit : jamais le producteur).
Les missions \`en_cours\` ne sont pas touchées. L'orchestrateur relit donc \`agent\` juste avant de verrouiller une mission.

### Invalidation des audits

Dès que le travail audité change, tout audit actif dont la \`cible\` ne correspond plus passe en \`obsolete\` et le contrôle qualité
est annulé. Cela arrive quand : un nouveau rapport du producteur arrive, une correction est demandée, la tâche est renvoyée en
production, la mission de production est annulée, son lien de pull request ou sa branche est modifié, ou la vérification de la pull
request trouve un nouveau commit. Un rapport d'audit reçu pour une \`cible\` périmée est enregistré mais ne fait pas avancer la tâche.
Les audits créés avant la v3 n'ont pas de \`cible\` : ils ne peuvent plus servir à valider une tâche ; un nouvel audit est nécessaire.

### Remise en file après un audit FAIL (ou une correction)

La mission de production reçoit \`tentative\` + 1, \`resultat = ""\`, \`verrou = null\`, \`preuves.commit = ""\`, un message \`instruction\`
avec la correction, et son exécution en cours éventuelle est close (\`interrompue\`). Son statut devient :
- \`prete\` si \`lancement = "orchestrateur"\` : l'orchestrateur la reprend lui-même ;
- \`a_faire\` sinon : l'humain doit renvoyer les consignes. Elle n'est **jamais** remise directement \`en_cours\`.

## Exécuter une mission (orchestrateur)

1. Ne prendre que les missions \`statut = "prete"\` dont l'agent est disponible (\`disponible\`, pas de quota épuisé pour son moteur dans
   \`studio.json\`) et, pour une production, dont la tâche n'est pas bloquée par ses dépendances ; pour un audit, dont la \`cible\` correspond.
2. **Verrouiller** avant d'exécuter : lire le fichier (et son \`sha\`), vérifier que \`verrou\` est vide ou expiré, puis écrire
   \`"verrou": {"par": "<id agent>", "run": "<identifiant unique d'exécution>", "jusqua": <ms>}\`, \`"statut": "en_cours"\`
   et ajouter à \`executions\` \`{"id": "<run>", "run": "<run>", "agent": "<id agent>", "tentative": <tentative>, "debut": <ms>, "statut": "en_cours"}\`,
   en envoyant le \`sha\` lu. Si GitHub répond 409 ou 422, un autre exécutant a pris la mission : abandonner, ne rien exécuter.
3. Prolonger \`verrou.jusqua\` pendant l'exécution (toutes les 5 minutes par exemple). Un même \`run\` ne s'exécute qu'une fois.
4. Si le statut devient \`pause\`, \`refusee\` ou \`obsolete\` dans l'appli, ou si \`tentative\` a changé : arrêter, libérer le verrou,
   noter l'exécution \`interrompue\`.
5. En finissant : ajouter un message \`{"id": "<unique>", "de": "<id agent>", "type": "rapport", "texte": "...", "resultat": "PASS|FAIL|BLOCKED", "date": <ms>, "run": "<run>"}\`,
   mettre \`statut\` à \`rapport\` (\`bloquee\` si BLOCKED), \`resultat\`, \`pr\`, \`preuves.commit\` et \`preuves.commits\`,
   compléter l'exécution (\`fin\`, \`statut\` : \`terminee\`, \`bloquee\` ou \`erreur\`, \`note\`) et vider \`verrou\` (\`null\`).
6. Pour une question à l'humain : message \`type: "question"\` ; l'appli l'affiche dans « À décider ».

## Vérification d'une pull request (\`preuves.verif\`)

L'appli lit la pull request et **toutes** les pages de sa liste de fichiers (100 par page) et compare leur nombre à \`changed_files\`.
\`statut\` vaut \`ok\` (tout est conforme), \`probleme\` (fichier hors périmètre, mauvais auteur, mauvaise branche…) ou \`incomplet\`
(liste partielle, erreur ou limite de GitHub : au-delà de 3000 fichiers, GitHub ne donne pas la liste complète). La validation d'une
tâche est refusée tant que \`statut\` n'est pas \`ok\` pour le commit actuel. Autres champs : \`commit\`, \`fichiers\`, \`attendus\`,
\`horsPerimetre\`, \`problemes\`, \`tete\`, \`base\`, \`auteur\`, \`date\`.

## Périmètre des dossiers

Un dossier autorisé couvre ce dossier et ses sous-dossiers **uniquement** : \`Assets/Scripts\` autorise \`Assets/Scripts/Menu.cs\` et
\`Assets/Scripts/UI/Bouton.cs\`, mais **pas** \`Assets/ScriptsOld/x.cs\` ni \`Assets/Scripts.cs\`. Les chemins sont comparés après
normalisation (\`\\\` → \`/\`, sans \`./\` ni \`/\` au début, avec \`/\` final). Un chemin contenant \`..\` est toujours refusé.
Pour un fichier renommé, l'ancien chemin (\`previous_filename\`) doit aussi être dans le périmètre.

## Sécurité et clés GitHub

- L'appli utilise **deux clés séparées** : une **clé d'écriture** limitée au seul dépôt de données (\`Contents : Read and write\`),
  et une **clé de lecture des jeux** limitée aux dépôts des jeux (\`Contents\` et \`Pull requests\` en \`Read-only\`). Elle ne lit jamais
  un dépôt de jeu avec la clé d'écriture. « Réglages → Vérifier la séparation des droits » contrôle que chaque clé ne voit que ses dépôts.
- Chaque agent ou orchestrateur utilise **sa propre clé GitHub**, limitée aux dépôts nécessaires ; \`compteGithub\` de l'agent indique
  le compte qui signe ses commits et pull requests. L'appli compare l'auteur de la pull request à ce compte.
- Respecter \`perimetre\` : jeux autorisés (\`"*"\` = tous), dossiers autorisés (voir ci-dessus), actions autorisées.
- Ne jamais écrire directement dans la branche principale d'un jeu : travailler dans \`branche\` et ouvrir une pull request. Protéger la
  branche principale sur GitHub (Settings → Branches → « Require a pull request before merging »).
- Ne jamais supprimer de fichier, de champ inconnu ni de message existant. Toujours mettre \`maj\` à l'heure actuelle (ms).
- Toujours écrire avec le \`sha\` lu juste avant ; en cas de conflit, relire, refaire la modification sur la version à jour, puis réessayer.
- Limiter le débit : une seule écriture à la fois par fichier, 3 requêtes simultanées au plus, respecter l'en-tête \`Retry-After\` de GitHub.

## État de l'ordinateur (\`pc/etat.json\`)

\`\`\`json
{"date": 1765800000000, "machine": "ForSure", "outils": [{"nom": "Unity", "ok": true, "detail": "6000.0"}, {"nom": "Blender", "ok": true}, {"nom": "MCP Unity", "ok": false}]}
\`\`\`
À réécrire régulièrement (toutes les 5 minutes par exemple). Sans signal depuis plus de 10 minutes, l'appli considère l'ordinateur comme éteint.
`;

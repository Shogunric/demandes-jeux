# Demandes de jeux

Application personnelle pour **piloter la production de jeux vidéo**, sur le modèle d'Asana :
demandes de jeux, tâches, missions confiées aux agents (Claude, Codex, ChatGPT), cahiers des charges et contrôle qualité.

Adresse : https://shogunric.github.io/demandes-jeux/

## Ce que fait l'appli

- **Salle de contrôle** : la chaîne de production en 5 étapes, ce qui attend votre décision, qui travaille maintenant (« Le plateau ») et l'avancement de chaque jeu.
- **Jeux** : chaque demande avance d'étape en étape (Nouvelle demande → En étude → Validée → Conception → Développement → Tests → Publié). À chaque étape, les tâches prévues sont créées automatiquement.
- **Page d'un jeu** : tâches en colonnes (Backlog, Production, Audit, Validation, Terminé), cahier des charges (GDD) et décisions validées, jalons et builds, branches, commits et pull requests GitHub, historique.
- **Missions** : une tâche confiée à un agent, à la main ou automatiquement (agent disponible, autorisé sur ce jeu, avec la bonne compétence et le moins chargé). Les consignes sont générées avec le périmètre de l'agent, les décisions, le sommaire et les parties utiles du cahier des charges, et la bibliothèque à réutiliser. Le rapport de l'agent (Réussi, À corriger ou Bloqué ; PASS, FAIL ou BLOCKED dans les données) fait avancer la tâche.
- **Recette Unity** : avant de valider, vous cochez ce que vous avez vérifié vous-même dans Unity. Les tâches « Test en jeu (vous) » ne sont jamais confiées aux agents.
- **Le plateau (agents)** : rôle, compétences, disponibilité et quota, périmètre (jeux, dossiers et actions autorisés), consignes permanentes, Game Director. Quota épuisé : les missions pas encore commencées passent à un agent de secours.
- **Bibliothèque** : éléments réutilisables ; le scan du dossier d'images du PC crée une fiche par dossier, avec les empreintes des fichiers et une petite miniature (les images restent sur le PC).
- **Journal** : toutes les actions, de vous et des agents.

## Où sont les données

- Ce dépôt ne contient **que le code** de l'appli.
- Les données sont rangées dans un **dépôt GitHub privé** (par défaut `studio-pilotage`), un fichier JSON par jeu, tâche, agent et mission.
  L'appli y écrit aussi `LISEZMOI-AGENTS.md`, qui décrit le format pour un orchestrateur ou un agent.
- L'appli utilise **deux clés GitHub séparées**, toutes deux **chiffrées sur l'appareil** avec votre mot de passe (AES-256-GCM, clé dérivée par PBKDF2-SHA-256, 600 000 itérations) :
  - la **clé d'écriture**, limitée au seul dépôt des données (`Contents : Read and write`) ;
  - la **clé de lecture des jeux** (facultative), limitée aux dépôts des jeux, en lecture seule (`Contents` et `Pull requests : Read-only`). Elle sert à afficher les branches, commits et pull requests et à vérifier les pull requests.
  « Réglages → GitHub → Vérifier la séparation des droits » contrôle que chaque clé ne voit que ses dépôts.
- Une copie des données reste sur chaque appareil pour fonctionner sans réseau ; elle est renvoyée sur GitHub dès que la connexion revient.

## Contenu

- `index.html` : écrans et mise en page propres à l'appli
- `base.css` : style commun « Doux et nature » (le même que Mes comptes et Mes mots de passe)
- `ui.js` : réglages d'apparence (mode clair ou sombre, taille du texte)
- `app.js` : logique, synchronisation GitHub, chiffrement (assemblé depuis `src/` par `fabriquer.sh`)
- `sw.js` : fonctionnement hors ligne
- `manifest.webmanifest`, `icons/` : installation comme application (PC et téléphone)
- `vendor/qrcode.js` : QR code pour ajouter un appareil (bibliothèque MIT de Kazuhiko Arase)
- `fonts/` : polices DM Sans et JetBrains Mono (licence SIL Open Font License)
- `tests/` : tests automatiques (voir `tests/LISEZMOI.md`) et leurs derniers résultats
- `RAPPORT-1.4.1.md`, `RAPPORT-1.4.2.md`, `RAPPORT-1.4.3.md` : rapports des versions de consolidation et de stabilisation
- `RAPPORT-1.5.0.md` : nouvelle identité et nouvelles fonctions (cahier des charges, bibliothèque, agent de secours, recette Unity, images du PC)

## Version 1.5.2 : fusion humaine des pull requests

- Les pull requests déjà fusionnées ne sont plus automatiquement imputées à leur auteur. La vérification complète du dépôt, des fichiers, de la branche et du commit livré reste obligatoire.
- Si l'agent n'a pas le droit de fusionner, une attestation explicite est demandée : compte GitHub ayant fusionné, date, SHA livré et SHA de fusion. L'application relit GitHub au moment de la confirmation et conserve l'attestation pour cette mission, cette tentative et ces références exactes.
- Si GitHub attribue la fusion à un compte configuré comme agent sans droit de fusion, ou si les preuves sont incomplètes, la validation reste refusée. Aucun droit n'est ajouté et aucune fusion n'est exécutée par l'application.
- Test ciblé hors réseau : `node tests/test_fusion_humaine.js`. L'attestation ne remplace ni l'audit indépendant ni votre recette.

## Version 1.5.1 : mises à jour en un toucher

- Quand une nouvelle version est publiée, elle se télécharge toute seule ; un bandeau « Nouvelle version prête » apparaît en haut de l’écran. « Mettre à jour » enregistre les données sur l’appareil puis recharge l’appli (mot de passe à retaper) ; « × » la garde pour la prochaine ouverture.
- L’appli vérifie s’il existe une nouvelle version à l’ouverture, à chaque retour sur l’appli et toutes les 30 minutes.
- Le module est dans `ui.js`, identique dans Demandes de jeux, Mes comptes, Mes mots de passe et Mon budget. Test : `tests/test_maj.py` (vrai service worker, deux fausses nouvelles versions).

## Version 1.5.0 : nouvelle identité « Studio ForSure » et fonctions de production

Détail complet et résultats des tests : `RAPPORT-1.5.0.md`. La 1.4.3 reste figée sur la branche `version-1.4.3-figee`.

- **Identité** : barre latérale vert sapin, accent ambre réservé à ce qui vous attend, polices DM Sans et JetBrains Mono (identifiants, commits, chemins). Menus renommés : Salle de contrôle, À décider, Chaîne de production, Le plateau, Journal. Résultats affichés Réussi / À corriger / Bloqué.
- **Fiche de tâche** : « Prochaine étape » en tête (ambre quand c'est à vous), parcours vertical (qui, quand, quel commit), propriétés compactes, détails techniques repliés, suppression en bas.
- **Cahier des charges** : chemin du fichier complet dans le dépôt du jeu (« ⋯ → Modifier le jeu »), import depuis le dépôt avec la clé de lecture, consignes avec sommaire + parties utiles à la tâche (12 000 caractères au plus).
- **Bibliothèque dans les consignes** : règle « réutiliser, sinon adapter, sinon créer », 15 éléments utiles au plus avec leur dossier sur le PC ; jamais d'images lourdes dans Git.
- **Agent de secours** : quand un quota (moteur ou agent) est déclaré épuisé, les missions « à lancer » et « en file » passent à un autre agent compétent (jamais le producteur pour un audit) ; annulable.
- **Recette Unity** : liste à cocher (Réglages → Studio) avant chaque validation, liée à la tentative et au commit ; tâches « Test en jeu (vous) » réservées à vous.
- **Images du PC** : réglage « Dossier des images sur le PC », bouton « Scanner le dossier images » (Chrome ou Edge sur ordinateur).
- **Protocole des agents v4** (compatible v3) : nouveaux champs `recette`, `gddFichier`, `dossierImages`, `chemin`, `fichiers`, `scan`.

## Version 1.4.3 : dernier correctif — version figée

**Version de référence figée** avant l'intégration de l'orchestrateur StudioIA : branche `version-1.4.3-figee`
(https://github.com/Shogunric/demandes-jeux/tree/version-1.4.3-figee), qui ne reçoit plus aucune modification.
Une étiquette (release) `v1.4.3` peut être créée sur le même commit depuis GitHub (Releases → Draft a new release).
Toute évolution suivante partira de cette version.
Aucune nouvelle fonctionnalité ; données et protocole v3 inchangés. Détails : `RAPPORT-1.4.3.md`.

1. **`auditValide()`** : seul un audit **de cette tâche**, qui a **rendu PASS** et n'a été ni annulé, ni périmé, ni rouvert (relancé, en file, en cours, en pause, bloqué), ni supprimé, permet la validation.
2. **`commande()`** : une mission close (validée, annulée, périmée) ne se rouvre jamais ; chaque commande n'est acceptée que depuis les statuts où elle a un sens ; annuler ou relancer un audit retire le contrôle qualité qui en dépendait ; annuler la production d'une tâche en Audit ou en Validation la ramène au backlog.
3. **Tests** : 2 tests de non-régression (`tests/test_v143.py`) ; les 160 contrôles existants relancés : 162 PASS.

## Version 1.4.2 : stabilisation avant l'orchestrateur StudioIA

Suite à l'audit indépendant de Codex sur la 1.4.1. Aucune nouvelle fonctionnalité, aucune refonte graphique ; données et protocole v3 préservés. Détails : `RAPPORT-1.4.2.md`.

1. **Clôture refusée** pour une mission qui a une pull request tant qu'il n'existe pas de vérification complète et conforme (vérifiée pour cette PR).
2. **Preuve refusée** si le commit vérifié n'est pas le commit actuel de la production (les commits abrégés sont reconnus). Un commit de PR non annoncé par le producteur n'est plus adopté : il faut un nouveau rapport du producteur.
3. **Rapports tardifs ignorés** (tracés dans la mission, sans effet sur la tâche ni sur le contrôle qualité) : audit annulé, périmé, clos, en pause, remplacé par un audit plus récent, déjà rendu, exécution interrompue ou d'une ancienne tentative ; même règle pour une production annulée ou remplacée.
4. **Commit changé pendant un audit** : la vérification est non conforme, l'audit concerné est périmé et la validation refusée, que l'on vérifie depuis la production ou depuis l'audit (qui applique désormais le périmètre du producteur, pas celui de l'auditeur).
5. **Pas de PR imposée** : une mission sans pull request (rédaction, conception…) se valide sans vérification Git.
6. **Tests** : 37 nouveaux contrôles (`tests/test_v142.py`) ; les 123 contrôles existants relancés : 160 PASS.

## Version 1.4.1 : consolidation après le 2e audit indépendant

Aucune fonctionnalité retirée ; les données existantes restent lisibles telles quelles. Détails et résultats des tests : `RAPPORT-1.4.1.md`.

1. **Audits rattachés au travail audité** : chaque audit porte une `cible` (mission de production, tentative, identifiant d'exécution, commit, pull request, branche). Dès que ce travail change (nouveau rapport, correction, renvoi en production, annulation, lien de PR ou branche modifiés, nouveau commit trouvé sur la PR), les audits en cours deviennent **« Périmés »** et le contrôle qualité est annulé. Un rapport d'audit périmé ne fait plus avancer la tâche.
2. **Un seul audit actif par tentative** (à la main comme en automatique).
3. **Dépendances supprimées ou introuvables** : la tâche reste bloquée et elle est signalée dans « Mes validations ».
4. **Remise en file après un audit FAIL** : la mission repasse « En file » si elle avait été lancée pour l'orchestrateur, « À lancer » sinon ; jamais « En cours » sans exécution réelle. Nouveaux statuts affichés : *À lancer*, *En file*, *Périmée*.
5. **Vérification complète des pull requests** : toutes les pages de fichiers sont lues et comparées au total annoncé par GitHub ; en cas d'erreur, de coupure ou de liste incomplète, la vérification est « incomplète » et la validation est refusée.
6. **Périmètre des dossiers strict** : `Assets/Scripts` n'autorise plus `Assets/ScriptsOld`.
7. **Champs inconnus conservés** (ceux de l'orchestrateur), à tous les niveaux, y compris lors des fusions.
8. **Deux clés GitHub** : écriture sur `studio-pilotage` seulement, lecture seule sur les dépôts des jeux ; jamais de repli sur la clé d'écriture.
9. **Tests automatiques** (`tests/`) : 82 contrôles ciblés sur ces défauts et 41 contrôles de parcours complet.

Protocole v3 pour les agents et l'orchestrateur (`LISEZMOI-AGENTS.md` du dépôt de données). Les versions 1.2 à 1.4 de la feuille de route du premier audit ont été livrées ensemble dans la 1.1.0.

## Version 1.1.0 : fiabilité, nouvelles vues, bibliothèque

Suite à l'audit de la version 1.0.1 :

- **Circuit imposé** : production → rapport du producteur → audit par un autre agent → contrôle qualité PASS → validation humaine → terminé. Impossible de sauter une étape, de terminer une tâche sans travail ni de valider un rapport en échec.
- **Compétence obligatoire** à l'attribution automatique ; sinon la tâche est signalée dans « Mes validations ».
- **Fusion champ par champ** des modifications simultanées (vous, Claude, Codex) : plus de perte de données.
- **Missions** : succession de missions par tâche (production, audit, corrections), commandes Lancer / Pause / Reprendre / Annuler / Demander un audit / Relancer une correction, verrou et identifiants d'exécution pour l'orchestrateur, contrôle réel des pull requests (fichiers hors périmètre, compte GitHub de l'agent, branche).
- **Mes validations**, **activité des agents** et quotas par moteur (Claude, Codex, ChatGPT).
- **Vues** : colonnes, liste triable avec actions groupées, calendrier, Gantt ; recherche globale (Ctrl + K).
- **Modèles de projet** (Standard StudioIA : 12 départements, 17 tâches avec dépendances) et **dépendances entre tâches**.
- **Bibliothèque commune d'assets** avec captures, version, licence, triangles, LOD, compatibilité Unity, tests et projets.
- **Corbeille** (30 jours), restauration d'une sauvegarde, copie locale **chiffrée** par le mot de passe.
- Protocole v2 pour les agents et l'orchestrateur (`LISEZMOI-AGENTS.md` du dépôt de données).

Le code de `app.js` est assemblé à partir du dossier `src/` avec `fabriquer.sh`.

## Version 1.0.1

Nouvelle icône « ForSure ».

## Version 1.0.0

Première version : pilotage complet sans serveur. L'orchestrateur viendra plus tard lire et écrire les mêmes fichiers.

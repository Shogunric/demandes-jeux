# Rapport — Demandes de jeux 1.4.2 (stabilisation avant l'orchestrateur StudioIA)

Date : 15/12/2026 · Version précédente : 1.4.1 · Protocole agents/orchestrateur : **v3, inchangé**

## En bref

- Les **4 défauts** relevés par l'audit indépendant Codex (23 PASS / 4 FAIL) sont corrigés, avec les garde-fous demandés (pas de PR imposée, données et protocole v3 préservés).
- **Aucune nouvelle fonctionnalité, aucune refonte graphique.** Les seuls changements visibles sont des messages : raison d'un refus de clôture, rapport ignoré, mission en pause sans zone de rapport, PR « jamais vérifiée » dans « Mes validations ».
- **Tests : 160 PASS · 0 FAIL · 0 BLOCKED** au dernier passage :
  - 37 nouveaux contrôles de non-régression 1.4.2 (`tests/test_v142.py`) : 37 PASS ;
  - les 123 contrôles existants relancés : 82 + 41 PASS (`test_v141.py`, `test_parcours.py`), dont 7 assertions adaptées aux nouvelles règles (liste plus bas).
- **Preuve que les nouveaux tests détectent bien les défauts** : lancés sur le code de la 1.4.1, ils donnent **25 FAIL sur 37** (R1 à R4 et interface) ; sur la 1.4.2, 0 FAIL.

## Corrections

### 1. Clôture refusée sans vérification complète d'une PR existante
- `preuveBloquante` : si une mission de production a une pull request, sa clôture exige une vérification **existante**, **complète**, **conforme**, faite **pour cette PR** et **sur le commit actuel** de la production. Avant, l'absence totale de vérification laissait passer.
- La règle s'applique à **toutes** les missions de production qui seraient closes avec la tâche (`clotureBloquee`), pas seulement à la dernière.
- Une tâche bloquée par sa preuve n'apparaît plus dans « Tâches prêtes à valider » ; sa mission apparaît dans « Preuves à vérifier » avec la raison (par exemple « n'a jamais été vérifiée »).
- La vérification enregistre désormais le lien de la PR vérifiée (`preuves.verif.pr`, champ facultatif supplémentaire). Les vérifications 1.4.1 sans ce champ restent acceptées.

### 2. Preuve refusée si son commit n'est pas le commit actuel de la production
- Une vérification n'est acceptée que si son commit est celui de la production (`egalCommit` reconnaît un sha abrégé de 7 caractères ou plus).
- `verifierPR` **n'adopte plus** un commit de PR différent du commit annoncé par le producteur : la vérification est « non conforme » (« preuve refusée ») et le commit de la production ne change pas. Le producteur doit envoyer un nouveau rapport avec ce commit (ou la PR doit revenir au commit livré).
- Seule exception, inchangée : si la production n'a encore annoncé **aucun** commit, la vérification fixe le commit de la PR (et périme les audits qui ne le visaient pas).
- Un nouveau commit livré après une vérification rend l'ancienne preuve caduque : il faut revérifier.

### 3. Rapports tardifs sans effet
Nouvelle fonction `rapportIrrecevable`. Un rapport est **ignoré** (enregistré dans le journal de la mission, sans toucher la tâche ni son contrôle qualité ni le statut de la mission) quand :
- l'audit (ou la mission) est **annulé**, **périmé** ou **déjà clos** ;
- l'audit a **déjà rendu son rapport** (un nouvel avis demande un nouvel audit) ;
- la mission est **en pause** (exécution interrompue) : il faut la reprendre ;
- un **audit plus récent** l'a remplacé, ou une autre production a remplacé la mission ;
- le rapport vient d'une exécution (`run`) **interrompue**, **terminée**, **inconnue**, **remplacée** par une autre, ou d'une **ancienne tentative**.

La zone de saisie du rapport n'est plus proposée dans ces cas.

### 4. Commit changé pendant un audit
- Que l'on vérifie depuis la mission de production ou depuis l'audit, si la PR n'est plus sur le commit audité : résultat **non conforme**, **audit concerné périmé** (`perimerAudits`), contrôle qualité annulé, tâche ramenée en Audit, **validation refusée**. Cela vaut aussi quand la liste des fichiers est en erreur (« incomplète »).
- La vérification lancée depuis un audit contrôle la PR **avec les attentes du producteur** (son périmètre, son compte GitHub, sa branche, son commit). Avant, elle utilisait l'auditeur et signalait à tort « n'a pas le droit de modifier le code ». Le résultat est aussi enregistré sur la production.

### 5. Pas de PR imposée
- Une mission **sans lien de pull request** (rédaction du GDD, conception, décisions…) ne demande aucune vérification Git et se clôt normalement, même si une branche est prévue par défaut ou si son rapport contient un texte qui ressemble à un sha.

### 6. Tests
- `tests/test_v142.py` : 37 contrôles (tableaux ci-dessous).
- Les 123 contrôles existants ont été relancés. **7 assertions ont été adaptées**, parce que la 1.4.2 change volontairement le comportement qu'elles vérifiaient :
  1. et 2. `test_v141` (D9) : numéro de version attendu 1.4.2 au lieu de 1.4.1 (version de l'appli, protocole toujours v3).
  3. et 4. `test_v141` (D1) : un commit de PR non annoncé par le producteur était « adopté » ; il est maintenant refusé (règle 2). Les deux contrôles vérifient désormais : preuve refusée, audit PASS périmé, validation impossible ; puis nouveau rapport du producteur avec ce commit → nouvel audit sur ce commit → preuve acceptée.
  5. `test_v141` (D5, pagination) : le nombre d'appels est compté pour la vérification de la PR 7 seulement (la 1.4.2 vérifie cette PR deux fois plus tôt dans le scénario D1).
  6. et 7. `test_parcours` : une PR non conforme se corrige désormais par une **nouvelle tentative** du producteur qui livre un nouveau commit (au lieu d'une simple revérification), puis un audit sur ce commit.

### 7. Données et protocole
- Aucun champ supprimé ou renommé, aucun nouveau statut : les 9 statuts du protocole v3 sont inchangés. Le texte du protocole v3 n'est pas modifié (`PROTO_V` reste 3, le fichier `LISEZMOI-AGENTS.md` du dépôt n'est pas réécrit).
- Ajout compatible : `preuves.verif.pr` (champ facultatif). Les champs inconnus des preuves sont conservés à chaque nouvelle vérification.
- Les règles 3 et 4 appliquent ce que le protocole v3 décrit déjà (« statut ok pour le commit actuel », « audit périmé ne fait pas avancer la tâche »).

## Résultats des tests

### Nouveaux contrôles 1.4.2 (`tests/test_v142.py`) : 37 PASS · 0 FAIL · 0 BLOCKED

### R1 — Clôture d’une mission qui a une PR — 7 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | PR jamais vérifiée : la clôture (validation → terminé) est refusée |
| PASS | PR jamais vérifiée : la tâche n’est pas « prête à valider » et la PR est signalée dans « Mes validations » |
| PASS | Après une vérification complète et conforme, la clôture fonctionne et la mission est close |
| PASS | Vérification non conforme : clôture refusée, mission non close |
| PASS | Vérification incomplète : clôture refusée, mission non close |
| PASS | Toute mission de production qui serait close avec la tâche doit avoir sa preuve (pas seulement la dernière) |
| PASS | Une vérification faite pour une autre pull request ne compte pas |

### R2 — Commit de la preuve — 5 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | PR sur un autre commit que celui livré par la production : preuve refusée (non conforme), commit de la production inchangé |
| PASS | Commit abrégé dans le rapport (12 caractères) : reconnu comme le même commit, preuve acceptée |
| PASS | Production sans commit annoncé : la vérification fixe le commit de la PR, preuve acceptée |
| PASS | Nouveau commit livré après la vérification : l’ancienne preuve est refusée et la clôture aussi |
| PASS | Preuve écrite par un tiers (orchestrateur) avec un commit différent : refusée |

### R3 — Rapports tardifs — 8 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Audit annulé : son rapport tardif est ignoré (tâche, contrôle qualité et statut inchangés, rapport tracé) |
| PASS | Audit en pause (exécution interrompue) : rapport ignoré ; après reprise, le rapport est accepté |
| PASS | Audit remplacé par un audit plus récent : son rapport est ignoré, celui du nouvel audit compte |
| PASS | Rapport d’une exécution interrompue (run retiré) : ignoré ; un nouveau rapport saisi à la main reste possible |
| PASS | Audit qui a déjà rendu PASS : un second rapport (FAIL) ne modifie ni la tâche ni le contrôle qualité |
| PASS | Audit clos après un FAIL : un rapport PASS tardif est ignoré, la production reste relancée |
| PASS | Production annulée : son rapport tardif est ignoré (pas d’audit créé) |
| PASS | Rapport d’une exécution d’une ancienne tentative ou interrompue : ignoré |

### R4 — Commit changé pendant un audit — 5 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Vérification depuis l’audit après un changement de commit : résultat non conforme, audit périmé |
| PASS | … la preuve de la production devient non conforme et la validation est impossible (même avec un rapport tardif) |
| PASS | Audit déjà PASS puis commit changé, vérifié depuis la production : non conforme, audit périmé, retour en Audit, validation refusée |
| PASS | Sans changement de commit, la vérification depuis l’audit est conforme et l’audit continue (attentes du producteur, pas de l’auditeur) |
| PASS | Commit changé ET liste de fichiers en erreur : vérification incomplète, audit tout de même périmé |

### R5 — Missions sans PR — 2 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Mission sans pull request (aucune modification Git) : aucune vérification exigée, tâche prête à valider |
| PASS | Mission sans pull request : la clôture fonctionne (même avec une branche prévue et un texte qui ressemble à un sha) |

### R7 — Données existantes et protocole v3 — 6 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Version 1.4.2, protocole toujours v3 |
| PASS | Compatibilité : une vérification 1.4.1 (sans lien de PR enregistré) ou 1.1.0 (sans statut) reste acceptée si elle est conforme et sur le bon commit |
| PASS | Une nouvelle vérification conserve les champs inconnus de la preuve (localement et dans le dépôt) |
| PASS | Aucun nouveau statut de mission : liste identique au protocole v3 |
| PASS | Toutes les missions écrites dans le dépôt ont un statut du protocole v3 |
| PASS | Le texte du protocole v3 est inchangé (hors numéro de version de l’appli) |

### Interface — 4 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Mission en pause : pas de zone de rapport, une explication à la place |
| PASS | Audit annulé : pas de zone de rapport |
| PASS | « Mes validations » explique qu’une PR n’a jamais été vérifiée |
| PASS | Aucune erreur JavaScript |

### Contrôles existants relancés
- `tests/test_v141.py` : **82 PASS · 0 FAIL · 0 BLOCKED** (détail : `tests/resultats-1.4.1.json`)
- `tests/test_parcours.py` : **41 PASS · 0 FAIL · 0 BLOCKED** (détail : `tests/resultats-parcours.json`)

### Contre-épreuve sur la 1.4.1
La suite 1.4.2 lancée sur le code de la 1.4.1 donne 12 PASS · 25 FAIL · 0 BLOCKED. Échouent : R1 4 sur 7 (PR jamais vérifiée acceptée, tâche affichée « prête », ancienne production non contrôlée, vérification d'une autre PR acceptée), R2 4 sur 5, R3 8 sur 8, R4 5 sur 5, 2 contrôles d'interface, le numéro de version, et le contrôle R7 « champs inconnus » (seulement parce qu'il vérifie le nouveau champ `verif.pr`). Passaient déjà en 1.4.1 : le refus d'une vérification non conforme ou incomplète, la clôture après une vérification conforme, la production sans commit annoncé, les contrôles R5 (ils protègent contre un excès de zèle de la règle 1) et la compatibilité des anciennes vérifications.

## Limites restantes

1. **Retirer le lien de la PR** d'une production supprime l'exigence de vérification (règle 5 : sans PR, pas de Git). C'est une action humaine, tracée, qui périme aussi l'audit en cours ; l'appli ne peut pas savoir si du code a été modifié sans PR. La protection de la branche principale sur GitHub reste la vraie barrière.
2. **Commit non annoncé** : si le producteur ne cite aucun commit, la première vérification fixe celui de la PR. Si la PR avance ensuite, la preuve est refusée jusqu'au prochain rapport du producteur.
3. **Clôture d'un audit après FAIL** : l'audit passe à « validée » (statut du protocole v3) sans vérification de PR. Ce n'est pas une acceptation du travail : la production est relancée.
4. **Vérification à un instant donné** : si la PR avance après la dernière vérification sans que personne ne la revérifie, l'appli ne le voit pas. Conseil : revérifier juste avant de valider (ce sera le rôle de l'orchestrateur).
5. **Règles appliquées par l'appli, pas par GitHub** (inchangé) : un programme qui écrit directement dans `studio-pilotage` peut contourner ces contrôles. Seuls l'appli et l'orchestrateur doivent y avoir une clé d'écriture.
6. **Rapport tardif saisi à la main** : après le retrait d'un verrou (exécution interrompue), un rapport collé à la main sans identifiant d'exécution est accepté, car c'est un geste volontaire. Seuls les rapports qui citent l'exécution interrompue sont refusés.
7. Limites de la 1.4.1 toujours valables : permissions exactes des clés non lisibles par l'appli, PR de plus de 3000 fichiers non vérifiables, tests sur un faux GitHub, même adresse que les autres applis, conflit sur un même champ (la modification la plus récente gagne).

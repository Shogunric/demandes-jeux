# Rapport — Demandes de jeux 1.4.1 (consolidation après le 2e audit indépendant)

Date : 15/12/2026 · Version précédente : 1.1.0 · Protocole agents/orchestrateur : v2 → **v3**

## En bref

- Les **8 corrections obligatoires** sont faites, sans retirer de fonctionnalité.
- Les **données actuelles restent compatibles** : les fichiers de la 1.1.0 se chargent tels quels, les nouveaux champs prennent des valeurs neutres, et rien n'est effacé.
- **Tests automatiques** : **123 PASS · 0 FAIL · 0 BLOCKED** au dernier passage
  (82 contrôles ciblés sur les défauts + 41 contrôles de parcours complet, non-régression comprise).
- Pendant le développement, les tests ont trouvé **1 vrai défaut supplémentaire**, corrigé (voir « Défaut trouvé par les tests »).

## Corrections

### 1. Audit rattaché à la tentative, à l'exécution et au commit — invalidation des anciens audits
- Chaque mission d'audit porte maintenant une **`cible`** : mission de production, `tentative`, `run` (identifiant d'exécution), `commit`, lien de pull request et branche.
- Le contrôle qualité d'une tâche (`qualite`) enregistre l'audit, la tentative, l'exécution et le commit qu'il valide.
- Un audit ne compte que si sa cible correspond **exactement** à la production actuelle (fonctions `correspond`, `auditValide`).
- **Invalidation automatique** (`invaliderAudits`) : nouveau rapport du producteur, correction demandée, renvoi en production, annulation de la production, lien de PR ou branche modifiés à la main, nouveau commit trouvé en vérifiant la PR. Les audits concernés passent au nouveau statut **« Périmée »** (`obsolete`), le contrôle qualité est annulé et la tâche revient en Audit ou en Production.
- Un rapport d'audit qui arrive pour un travail périmé est enregistré mais **ne fait pas avancer** la tâche.
- La validation humaine (« Terminé ») est refusée si l'audit n'est plus valable.
- Les consignes envoyées à l'auditeur indiquent la tentative, l'exécution et le commit à vérifier, et lui demandent de répondre BLOCKED si le commit a changé.

### 2. Un seul audit actif par tentative
- `attribuer` et `lancerAudit` refusent un deuxième audit tant qu'un audit est actif (y compris BLOCKED) pour la même tentative, et refusent un nouvel audit si la tentative a déjà un audit PASS valable.
- Le bouton « Demander un audit à un autre agent » n'apparaît que lorsqu'aucun audit n'est actif ni valable.
- Pour remplacer un auditeur bloqué : annuler son audit, puis en confier un nouveau.

### 3. Dépendances supprimées ou introuvables
- Une dépendance bloque tant qu'elle n'est pas terminée, **même si elle est à la corbeille** ; une dépendance **introuvable** (fichier effacé, purgée) bloque aussi, par prudence.
- Une dépendance terminée puis mise à la corbeille ne bloque pas (comportement inchangé).
- Nouvelle rubrique **« Dépendances supprimées ou introuvables »** dans « Mes validations » ; la fiche de la tâche affiche « Tâche introuvable » ou « (supprimée) » avec un bouton pour retirer la dépendance.

### 4. Remise en file après un audit FAIL — « à lancer » ≠ « exécutée »
- Nouveau champ `lancement` : `""` (jamais lancée), `orchestrateur` ou `manuel`.
- Statuts clarifiés : **À lancer** (`a_faire`, l'orchestrateur ne la prend pas), **En file** (`prete`, à exécuter par l'orchestrateur), **En cours** (`en_cours`, seulement quand une exécution a réellement commencé).
- Après un audit FAIL ou une correction (`relancer`) : tentative + 1, résultat vidé, verrou retiré, commit vidé, exécution en cours close (`interrompue`), puis **En file** si la mission avait été lancée pour l'orchestrateur, **À lancer** sinon. Plus jamais « En cours » sans exécution.
- Chaque exécution note sa `tentative` ; un rapport saisi à la main crée une exécution « manuel-… » pour garder la trace.
- « Reprendre » après une pause et « Retirer le verrou » respectent le mode de lancement.
- L'onglet Missions a un onglet « En file » séparé de « À lancer ».

### 5. Vérification complète des pull requests
- La liste des fichiers est lue **page par page (100 par page)** jusqu'à la fin, puis comparée au nombre `changed_files` annoncé par GitHub.
- Résultat `preuves.verif.statut` : `ok`, `probleme` (hors périmètre, mauvais auteur, mauvaise branche, droits) ou **`incomplet`** (erreur HTTP, coupure réseau, réponse illisible, liste partielle, PR introuvable, plus de 3000 fichiers).
- **La validation de la tâche est refusée** tant que la vérification n'est pas `ok` pour le commit actuel ; la PR est signalée dans « Mes validations ».
- L'ancien chemin d'un fichier renommé (`previous_filename`) est aussi contrôlé.

### 6. Périmètre des dossiers
- Les dossiers sont normalisés (`\` → `/`, sans `./` ni `/` au début, avec `/` final) puis comparés comme **préfixe de dossier complet** : `Assets/Scripts` autorise `Assets/Scripts/…` mais plus `Assets/ScriptsOld/…` ni `Assets/Scripts.cs`.
- Un chemin contenant `..` est toujours refusé ; la casse compte (comme sur GitHub).

### 7. Champs JSON inconnus conservés
- La normalisation (`X`) garde tous les champs qu'elle ne connaît pas, **à tous les niveaux** (fichier, `verrou`, `executions[]`, `messages[]`, `preuves`, `cible`, `qualite`, sous-tâches, périmètre, quotas, studio…).
- Les noms dangereux `__proto__`, `constructor`, `prototype` sont ignorés.
- La fusion à trois conserve un champ ajouté d'un seul côté (voir ci-dessous).

### 8. Permissions GitHub séparées
- **Clé d'écriture** : uniquement `studio-pilotage`, droit `Contents : Read and write`.
- **Clé de lecture des jeux** (facultative) : dépôts des jeux uniquement, `Contents` et `Pull requests` en `Read-only`.
- L'appli **n'appelle jamais un dépôt de jeu avec la clé d'écriture** (aucun repli possible : sans clé de lecture, la vérification des PR et l'onglet GitHub sont désactivés avec un message).
- À la saisie, l'appli refuse la même clé pour les deux usages et une clé de lecture qui voit le dépôt des données.
- Nouveau bouton **Réglages → GitHub → « Vérifier la séparation des droits »**.
- La clé de lecture est chiffrée comme l'autre, effacée au verrouillage, transmise chiffrée par le QR code d'ajout d'appareil, et rechiffrée au changement de mot de passe.

### Mises à jour demandées
- Version **1.4.1** (`APPV`, cache hors ligne `demandes-jeux-1.4.1`).
- **README** : section 1.4.1 et explication des deux clés.
- **Protocole v3** (`LISEZMOI-AGENTS.md`, réécrit automatiquement dans le dépôt des données) : `cible`, statuts `a_faire` / `prete` / `obsolete`, `lancement`, `executions[].tentative`, règles d'invalidation et de remise en file, vérification complète des PR, sémantique des dossiers, deux clés, garantie de conservation des champs inconnus.

## Défaut trouvé par les tests

Le contrôle D7 « Fusion avec une modification de l'orchestrateur » a d'abord **échoué** : quand l'orchestrateur ajoutait un nouveau champ
pendant que l'appli modifiait la même mission, la fusion à trois gardait la version locale pour ce champ absent… et le perdait.
Corrigé dans `merge3` (`src/05-sync.js`) : un champ présent d'un seul côté et absent de la version commune est toujours conservé.
Le contrôle passe depuis.

## Résultats des tests

Les tests utilisent un faux GitHub (`tests/fakegh.py`) et un vrai navigateur. Comment les relancer : `tests/LISEZMOI.md`.

**Tests ciblés (`tests/test_v141.py`) : 82 PASS · 0 FAIL · 0 BLOCKED**

### D1 — Audit rattaché à la tentative, à l’exécution et au commit ; invalidation — 11 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | L’audit vise la mission, la tentative, l’exécution et le commit produits |
| PASS | L’audit est confié à un autre agent que le producteur |
| PASS | Audit PASS de la tentative 1 → contrôle qualité rattaché à l’audit, la tentative, l’exécution et le commit |
| PASS | Après une correction, l’ancien audit devient « périmé » |
| PASS | Après une correction, l’ancien contrôle qualité est annulé et la tâche ne peut plus être terminée |
| PASS | Un rapport d’audit tardif sur une tentative périmée ne fait pas avancer la tâche |
| PASS | Le nouvel audit vise la tentative 2, sa nouvelle exécution et son nouveau commit |
| PASS | Un nouveau commit trouvé sur la pull request périme l’audit déjà PASS |
| PASS | La tâche réapparaît dans « Audit à confier » puis le nouvel audit vise le nouveau commit |
| PASS | Avec un audit valable et une vérification complète, la validation humaine fonctionne |
| PASS | Interface : modifier le lien de la pull request de la production périme l’audit en cours |

### D2 — Un seul audit actif par tentative — 7 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Un audit est créé automatiquement après le rapport PASS (un seul) |
| PASS | Un deuxième audit à la main est refusé tant qu’un audit est actif |
| PASS | L’attribution automatique ne crée pas de deuxième audit |
| PASS | Un audit BLOCKED reste l’audit actif : pas de deuxième audit en parallèle |
| PASS | Après annulation de l’audit bloqué, un nouvel audit peut être confié (toujours un seul actif) |
| PASS | Une tentative qui a déjà un audit PASS valable refuse un nouvel audit |
| PASS | Interface : le bouton « Demander un audit » est masqué quand un audit est déjà actif |

### D3 — Dépendances supprimées ou introuvables — 7 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Une dépendance non terminée mise à la corbeille bloque la tâche |
| PASS | Une dépendance introuvable bloque la tâche (manuel et automatique) |
| PASS | Les dépendances cassées sont signalées dans « Mes validations » |
| PASS | Une dépendance supprimée puis purgée de la corbeille reste bloquante (introuvable) |
| PASS | Une dépendance terminée puis supprimée ne bloque pas (pas de régression) |
| PASS | Une dépendance terminée puis introuvable (fichier effacé) bloque par prudence |
| PASS | Interface : la fiche de la tâche montre la dépendance cassée |

### D4 — Remise en file après un audit FAIL — 10 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Une mission préparée est « À lancer » (pas « En cours ») tant qu’elle n’est pas lancée |
| PASS | Envoyer les consignes à la main crée une vraie exécution « En cours » |
| PASS | Audit FAIL (lancement manuel) : tentative 2 « À lancer », jamais remise directement « En cours » |
| PASS | Audit FAIL : l’exécution précédente est close, l’audit est clos, la tâche revient en production |
| PASS | Audit FAIL : la correction demandée figure dans les nouvelles consignes |
| PASS | Lancement pour l’orchestrateur : « En file » (prete) avec le mode de lancement noté |
| PASS | Le rapport clôt l’exécution réelle de l’orchestrateur et l’audit vise ce run |
| PASS | Audit FAIL (orchestrateur) : tentative 2 remise « En file », verrou vidé, aucune exécution fictive |
| PASS | Retirer le verrou d’une exécution orchestrateur la remet « En file » et close l’exécution |
| PASS | Reprise après pause selon le mode de lancement (manuel → En cours, orchestrateur → En file) |

### D5 — Liste complète des fichiers d’une pull request — 12 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Pagination : 250 fichiers lus en 3 pages de 100 (PR 7) |
| PASS | PR de 250 fichiers dans le périmètre : vérification « ok » avec 250/250 fichiers |
| PASS | PR d’exactement 100 fichiers : la page suivante vide est bien lue, « ok » |
| PASS | Liste plus courte que le nombre annoncé par GitHub → « incomplet » |
| PASS | Erreur GitHub 500 sur la page 2 → « incomplet » |
| PASS | Erreur GitHub 403 sur la liste des fichiers → « incomplet » |
| PASS | Coupure réseau pendant la lecture des fichiers → « incomplet » |
| PASS | PR de plus de 3000 fichiers (limite GitHub) → « incomplet » |
| PASS | Pull request introuvable → « incomplet », pas de validation |
| PASS | Vérification incomplète : la validation humaine de la tâche est refusée |
| PASS | Vérification incomplète signalée dans « Mes validations » |
| PASS | Après une nouvelle vérification complète (même commit), la validation est possible |

### D6 — Périmètre des dossiers — 8 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Un dossier autorisé couvre ses fichiers et sous-dossiers |
| PASS | Un dossier voisin au nom proche (Assets/ScriptsOld) n’est PAS autorisé |
| PASS | Un fichier au nom proche (Assets/Scripts.cs) ou le dossier lui-même ne sont pas autorisés |
| PASS | Écritures du dossier normalisées (./, / initial, barres inverses, doubles /) |
| PASS | Chemin avec « .. » toujours refusé ; la casse compte |
| PASS | Sans dossier défini, tous les chemins restent autorisés (comportement inchangé) |
| PASS | Vérification de PR : le dossier voisin et l’ancien chemin d’un fichier renommé sont signalés |
| PASS | Les consignes de l’agent précisent « Assets/Scripts/ (et sous-dossiers uniquement) » |

### D7 — Champs JSON inconnus conservés — 6 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Mission : champ inconnu au premier niveau conservé après modification |
| PASS | Mission : champs inconnus dans executions[], messages[] et preuves conservés |
| PASS | Tâche : champs inconnus (premier niveau, qualite, sous-tâches) conservés |
| PASS | Agent et studio : champs inconnus imbriqués conservés |
| PASS | Fusion avec une modification de l’orchestrateur : ses nouveaux champs et ceux de l’appli coexistent |
| PASS | Les noms dangereux (__proto__, constructor) sont ignorés sans pollution |

### D8 — Permissions GitHub séparées — 15 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Connexion : la même clé pour l’écriture et la lecture est refusée |
| PASS | Connexion : une clé de lecture qui voit aussi le dépôt des données est refusée |
| PASS | Aucun appel aux dépôts des jeux avec la clé d’écriture |
| PASS | Toutes les écritures du dépôt des données utilisent la clé d’écriture |
| PASS | La clé de lecture ne sert jamais à lire ou écrire les données (hors contrôle de séparation) |
| PASS | « Vérifier la séparation des droits » : tout est conforme quand chaque clé ne voit que ses dépôts |
| PASS | « Vérifier la séparation des droits » détecte une clé d’écriture qui voit un dépôt de jeu |
| PASS | Les deux clés sont stockées chiffrées sur l’appareil (jamais en clair) |
| PASS | Réglages : la clé d’écriture est refusée comme clé de lecture |
| PASS | Réglages : une clé de lecture qui voit le dépôt des données est refusée |
| PASS | Sans clé de lecture : aucune vérification de PR, et aucun repli sur la clé d’écriture |
| PASS | Réglages : la clé de lecture des jeux peut être ajoutée à nouveau |
| PASS | Verrouillage : les clés sont effacées de la mémoire |
| PASS | Déverrouillage : la clé de lecture est déchiffrée avec le mot de passe |
| PASS | Ajout d’un appareil (QR) : la clé de lecture est transmise chiffrée |

### Version, protocole, compatibilité, erreurs — 6 PASS · 0 FAIL · 0 BLOCKED

| Résultat | Contrôle |
|---|---|
| PASS | Protocole v3 écrit dans le dépôt des données |
| PASS | Numéro de version 1.4.1 |
| PASS | Compatibilité : les données de la v1.1 se chargent sans erreur, champs ajoutés avec des valeurs neutres |
| PASS | Compatibilité : un ancien audit sans cible ne permet pas de terminer ; la tâche est proposée pour un nouvel audit |
| PASS | Compatibilité : un ancien fichier modifié par l’appli garde ses champs (dont ceux inconnus) |
| PASS | Aucune erreur JavaScript pendant tous les tests |

**Parcours complet, non-régression (`tests/test_parcours.py`) : 41 PASS · 0 FAIL · 0 BLOCKED**

| Résultat | Contrôle |
|---|---|
| PASS | protocole v3 écrit dans le dépôt |
| PASS | modèle Standard proposé par défaut |
| PASS | modèle : 17 tâches créées |
| PASS | dépendances du modèle reprises |
| PASS | attribution : pas d’agent non compétent pour une tâche Animation |
| PASS | attribution : tâche racine attribuée |
| PASS | attribution : tâche dépendante non attribuée tant que sa dépendance n’est pas finie |
| PASS | attribution : uniquement des missions de production, « À lancer » |
| PASS | glisser-déposer : saut d’étape refusé |
| PASS | aucune tâche validée ou terminée sans travail |
| PASS | pas de bouton « valider » sur une mission |
| PASS | rapport FAIL : la tâche reste en production |
| PASS | rapport PASS : tâche en audit + un audit créé |
| PASS | audit indépendant (autre agent que le producteur) |
| PASS | tentative 2 après correction, et l’audit vise la tentative 2 |
| PASS | contrôle de la PR : fichier hors périmètre et mauvais auteur détectés |
| PASS | contrôle de la PR : le commit trouvé périme l’audit lancé sans commit |
| PASS | contrôle de la PR corrigée : conforme |
| PASS | nouvel audit demandé : il vise le nouveau commit |
| PASS | Mes validations : tâche prête à valider |
| PASS | validation humaine → terminé |
| PASS | dépendance terminée → tâche suivante attribuée |
| PASS | fusion : titre local + priorité et note de l’agent gardés |
| PASS | actions groupées : passage à Terminé refusé |
| PASS | Gantt : 3 barres |
| PASS | Gantt : conflit de dépendance signalé |
| PASS | calendrier : échéances affichées |
| PASS | onglet GitHub du jeu (lu avec la clé de lecture) : branche non protégée signalée, PR listée |
| PASS | bibliothèque : asset + capture dans le dépôt |
| PASS | bibliothèque : vignette affichée |
| PASS | recherche globale |
| PASS | verrou et exécution de l’orchestrateur affichés |
| PASS | agents : tableau d’activité affiché |
| PASS | corbeille : suppression douce sur GitHub |
| PASS | corbeille : restauration |
| PASS | copie locale chiffrée |
| PASS | ancienne copie en clair rechiffrée |
| PASS | téléphone ajouté par QR : la clé de lecture suit (onglet GitHub lisible) |
| PASS | téléphone : pas de défilement horizontal |
| PASS | téléphone : onglets des missions sans défilement horizontal de la page |
| PASS | aucune erreur JavaScript, console ou réseau inattendue |

Au cours du développement, 1 contrôle était FAIL (le défaut de fusion ci-dessus) et 2 BLOCKED (sélecteurs d'écran des tests eux-mêmes, corrigés) ; le parcours avait 3 FAIL et 1 BLOCKED dus aux données de test (agent sans droit d'écrire du code), corrigées dans le test, et 1 FAIL sur une erreur console attendue (voir limites). Aucun de ces échecs intermédiaires ne subsiste.

## Limites restantes

1. **Lecture seule non prouvable par l'appli** : GitHub ne permet pas de lire les permissions exactes d'une clé. L'appli vérifie quels dépôts chaque clé voit, pas que la clé de lecture n'a que des droits « Read-only ». À vérifier une fois sur GitHub.
2. **Règles appliquées par l'appli, pas par GitHub** : il n'y a pas de serveur. Un programme qui a le droit d'écrire dans `studio-pilotage` pourrait y écrire un état invalide (par exemple une tâche « termine ») sans passer par ces contrôles. Seuls l'appli et le futur orchestrateur doivent avoir une clé d'écriture sur ce dépôt ; les agents travaillent dans les dépôts des jeux.
3. **Anciens audits** : les audits créés avant la 1.4.1 n'ont pas de `cible`. Une tâche qui était en « Audit » ou « Validation » avec un tel audit doit recevoir un nouvel audit avant de pouvoir être terminée (elle apparaît dans « Audits à confier »).
4. **Commit inconnu** : si le rapport du producteur ne cite pas de commit et que la PR n'a pas encore été vérifiée, l'audit vise « commit non renseigné » ; la première vérification de la PR fixera le commit et périmera cet audit. Conseil : vérifier la pull request **avant** de demander l'audit (ou laisser l'orchestrateur écrire `preuves.commit`).
5. **Prudence volontaire** : modifier à la main le lien de PR ou la branche d'une production (même pour une faute de frappe) périme l'audit en cours.
6. **Pull requests de plus de 3000 fichiers** : GitHub n'en donne pas la liste complète ; la vérification reste « incomplète » et la validation impossible. Découper la PR.
7. **Tests avec un faux GitHub** : le comportement est conforme à la documentation de l'API (pagination, codes d'erreur), mais les limites de débit réelles de GitHub ne sont pas testées en direct.
8. **Message « 404 » dans la console du navigateur** à la connexion et lors du contrôle des droits : c'est la vérification volontaire que la clé de lecture ne voit pas le dépôt des données. Sans conséquence.
9. **Même adresse que les autres applis** (`shogunric.github.io`) : le stockage du navigateur est partagé avec Mes comptes, Mes mots de passe, etc. Les clés et les données y sont chiffrées, mais une faille dans une autre appli de la même adresse pourrait lire ces données chiffrées.
10. **Orchestrateur pas encore construit** : le protocole v3 décrit le contrat ; les tests simulent l'orchestrateur (verrou, `run`, exécutions).
11. **Conflit sur un même champ** : si l'appli et un agent modifient le même champ en même temps, la modification la plus récente gagne (inchangé depuis la 1.1.0).

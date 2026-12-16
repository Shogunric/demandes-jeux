# Rapport — Demandes de jeux 1.4.3 (dernier correctif, version figée)

Date : 16/12/2026 · Version précédente : 1.4.2 · Protocole agents/orchestrateur : **v3, inchangé**
Version figée : branche Git **`version-1.4.3-figee`** (étiquette `v1.4.3` à créer depuis GitHub, voir plus bas)

## En bref

- Correctif des fonctions **`auditValide()`** et **`commande()`**, sans nouvelle fonctionnalité ni changement graphique.
- **2 tests de non-régression** ajoutés (`tests/test_v143.py`) : **2 PASS**.
- **Les 160 contrôles existants relancés : 160 PASS** (82 + 41 + 37). Total : **162 PASS · 0 FAIL · 0 BLOCKED**.
- **Contre-épreuve** : les 2 nouveaux tests, lancés sur le code de la 1.4.2, sont **FAIL** tous les deux (7 cas sur 12 faux pour `auditValide()`, 8 vérifications sur 8 fausses pour `commande()`).
- Données existantes et protocole v3 préservés : aucun champ, aucun statut ni aucun texte du protocole modifié.

**Note sur l'origine du correctif** : le message reçu demandait d'appliquer « le dernier correctif identifié par Codex » sur ces deux fonctions, sans en joindre le détail. Les défauts ci-dessous ont donc été établis par une relecture de ces deux fonctions. Si le constat de Codex vise autre chose, il suffit de le transmettre : il sera comparé à cette liste.

## Défauts corrigés

### `auditValide()`
Avant, un audit comptait dès qu'il avait le résultat PASS et visait le bon travail, **quel que soit son statut**. Conséquences :
- un audit PASS **annulé** permettait encore de terminer la tâche ;
- un audit PASS **rouvert** (remis à lancer, en file, en cours, en pause, bloqué) continuait de valider la tâche pendant qu'il était refait ;
- un contrôle qualité pointant vers un audit d'**une autre tâche** ou vers une mission qui **n'est pas un audit** n'était pas rejeté.

Désormais, l'audit doit être une mission de type audit, **de cette tâche**, au statut **« Rapport reçu » ou « Validée »** (close avec la tâche), avec le résultat PASS, réalisé par un autre agent que le producteur, non supprimé, et toujours rattaché au travail actuel (tentative, exécution, commit, PR, branche).

### `commande()`
Avant, la fonction acceptait n'importe quelle commande dans n'importe quel statut :
- une mission **close** (validée, annulée, périmée) pouvait être **rouverte** par « Reprendre », « Lancer », « Envoyée à la main » ou « Corriger » ; un audit périmé pouvait ainsi repartir dans la file de l'orchestrateur ;
- « Reprendre » sans pause, « Pause » avant tout lancement, « Lancer » ou « Envoyée à la main » sur une mission déjà en cours étaient acceptés ; ce dernier cas créait une seconde exécution ;
- **annuler un audit PASS** laissait la tâche en Validation avec son contrôle qualité ;
- **relancer un audit PASS** (« Demander une correction ») laissait le contrôle qualité en place ;
- **annuler la production** d'une tâche en Audit ou en Validation laissait la tâche dans cette colonne, sans production.

Désormais :
- une mission close ne se rouvre jamais (« créez une nouvelle mission si besoin ») ;
- statuts de départ autorisés : *Lancer* depuis « À lancer » ; *Envoyée à la main* depuis « À lancer » ou « En file » ; *Pause* depuis « En file » ou « En cours » ; *Reprendre* depuis « En pause » ; *Annuler*, *Corriger* et *Retirer le verrou* depuis tout statut non clos ;
- annuler ou relancer un audit retire le contrôle qualité qui en dépendait ; la tâche revient en Audit et un nouvel audit peut être confié ;
- annuler la production d'une tâche en Production, Audit ou Validation la ramène au backlog et périme ses audits ;
- la fonction renvoie `true` si la commande est appliquée, `false` sinon, avec un message expliquant le refus.

Les boutons de la fiche mission proposaient déjà les bonnes commandes selon le statut : l'interface ne change pas. La règle est maintenant aussi dans la fonction elle-même, que l'orchestrateur et les tests appellent directement.

## Tests

| Résultat | Test | Contenu |
|---|---|---|
| PASS | **T1 — `auditValide()`** | 12 cas à partir d'une tâche en Validation : audit rendu (valable), clos avec la tâche (valable) ; annulé, périmé, rouvert, en file, en cours, en pause, bloqué, supprimé, d'une autre tâche, pas un audit (tous refusés, clôture impossible) |
| PASS | **T2 — `commande()`** | 8 vérifications : annuler un audit PASS (contrôle qualité retiré, retour en Audit, nouvel audit possible) ; aucune commande ne rouvre une mission annulée ; audit périmé non relançable ; mission close avec tâche terminée non rouvrable ; commandes hors statut refusées (une seule exécution) ; relancer un audit PASS puis son nouveau rapport compte ; annuler la production d'une tâche en Audit → backlog, audit périmé ; plus aucune erreur JavaScript |

Contrôles existants relancés sur la 1.4.3 :

| Suite | Résultat |
|---|---|
| `tests/test_v141.py` (défauts du 2e audit, compatibilité) | 82 PASS · 0 FAIL · 0 BLOCKED |
| `tests/test_parcours.py` (parcours complet, non-régression) | 41 PASS · 0 FAIL · 0 BLOCKED |
| `tests/test_v142.py` (stabilisation 1.4.2) | 37 PASS · 0 FAIL · 0 BLOCKED |
| `tests/test_v143.py` (ce correctif) | 2 PASS · 0 FAIL · 0 BLOCKED |
| **Total** | **162 PASS · 0 FAIL · 0 BLOCKED** |

Aucune assertion existante n'a été modifiée. La version attendue par les tests est maintenant une seule constante (`VERSION` dans `test_v141.py`), reprise par les autres suites : seul le numéro de version attendu a changé (3 contrôles de version).

## Version figée

- La branche **`version-1.4.3-figee`** contient exactement le code publié en 1.4.3. Elle ne recevra plus aucune modification : les évolutions suivantes se feront sur `main`.
- Pour retrouver cette version plus tard : https://github.com/Shogunric/demandes-jeux/tree/version-1.4.3-figee (bouton « Code » → « Download ZIP »).
- **Étiquette `v1.4.3`** : l'environnement de travail de Claude n'a pas le droit d'envoyer d'étiquette (tag) sur GitHub (refus 403). Une étiquette est plus sûre qu'une branche car elle ne peut pas avancer par erreur. Pour la créer depuis GitHub : dépôt `demandes-jeux` → **Releases** → **Draft a new release** → **Choose a tag** : taper `v1.4.3`, **Create new tag** → **Target** : branche `version-1.4.3-figee` → titre « Demandes de jeux 1.4.3 » → **Publish release**.
- Les prochaines évolutions (intégration de l'orchestrateur StudioIA) partiront de cette version.

## Limites restantes

Inchangées depuis la 1.4.2 (voir `RAPPORT-1.4.2.md`) : retirer le lien d'une PR supprime l'exigence de vérification ; une PR qui avance après la dernière vérification n'est vue qu'à la vérification suivante ; règles appliquées par l'appli et non par GitHub ; permissions exactes des clés non lisibles ; PR de plus de 3000 fichiers non vérifiables ; tests sur un faux GitHub ; même adresse que les autres applis.

Une précision nouvelle : une mission close ne pouvant plus être rouverte, reprendre un travail clos par erreur demande de **créer une nouvelle mission** pour la tâche.

# Tests automatiques de « Demandes de jeux »

Les tests ouvrent l'appli dans un vrai navigateur (Chromium, sans fenêtre) et remplacent GitHub par un
**faux GitHub** (`fakegh.py`) : aucune donnée réelle n'est lue ni modifiée, aucune vraie clé n'est utilisée.

| Fichier | Rôle |
|---|---|
| `fakegh.py` | Faux GitHub : dépôt des données, dépôt d'un jeu, pull requests paginées, erreurs et coupures simulées, droits des deux clés |
| `test_v141.py` | 82 contrôles ciblés sur les 8 défauts corrigés en 1.4.1 (D1 à D8) et la compatibilité (D9) |
| `test_parcours.py` | 42 contrôles « de bout en bout » : on utilise l'appli comme une personne, du premier lancement au téléphone |
| `test_v142.py` | 37 contrôles de non-régression de la 1.4.2 : clôture avec PR (R1), commit de la preuve (R2), rapports tardifs (R3), commit changé pendant l'audit (R4), missions sans PR (R5), données et protocole v3 (R7), interface |
| `test_v143.py` | 2 tests de non-régression de la 1.4.3 : `auditValide()` (T1, 12 cas) et `commande()` (T2, 8 vérifications) |
| `test_v150.py` | 40 contrôles de la 1.5.0 : noms et identité (N1), cahier des charges (N2), bibliothèque dans les consignes (N3), agent de secours (N4), recette Unity (N5), tests en jeu (N6), scan des images du PC (N7), données et protocole v4 (N8) |
| `test_maj.py` | 6 contrôles du bandeau « Mettre à jour » avec un vrai service worker ; accepte le dossier d’une autre appli : `python tests/test_maj.py ../mes-comptes` |
| `resultats-1.4.1.json`, `resultats-parcours.json`, `resultats-1.4.2.json`, `resultats-1.4.3.json`, `resultats-1.5.0.json` | Résultats de la dernière exécution |

Chaque contrôle donne **PASS** (réussi), **FAIL** (échoué) ou **BLOCKED** (impossible à exécuter, par exemple un écran introuvable).

## Lancer les tests (sur un ordinateur)

1. Installer Python 3.10 ou plus récent.
2. Dans un terminal, installer l'outil de navigateur automatique :
   ```
   pip install playwright pillow
   python -m playwright install chromium
   ```
3. Se placer dans le dossier de l'appli (celui qui contient `index.html`), puis lancer :
   ```
   python tests/test_v141.py
   python tests/test_parcours.py
   python tests/test_v142.py
   python tests/test_v143.py
   python tests/test_v150.py
   python tests/test_maj.py
   ```
4. Chaque test affiche une ligne par contrôle et un total. Le programme se termine avec le code 0 seulement si tout est PASS.
5. Version attendue : les constantes `VERSION` et `PROTO` en haut de `test_v141.py` (seul endroit à changer à chaque version).
   Depuis la 1.5.0, la préparation commune (`PREP`) désactive la recette Unity pour les scénarios 1.4.x ; elle est testée dans `test_v150.py`.

Les tests démarrent eux-mêmes un petit serveur local (adresse `localhost`). L'accès spécial aux fonctions internes
(`window.DJT`) n'existe **que** sur `localhost` avec `?tests` dans l'adresse : il n'est jamais actif sur le site publié.

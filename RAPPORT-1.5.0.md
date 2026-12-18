# Rapport de la version 1.5.0 — nouvelle identité et fonctions de production

Date : 18/12/2026. Version précédente : 1.4.3 (figée sur la branche `version-1.4.3-figee`, inchangée).
Protocole des agents : **v4**, compatible avec la v3 (tous les ajouts sont des champs nouveaux ; aucun statut ni règle de la v3 n'est retiré).

## 1. Nouvelle identité « Studio ForSure »

Reprise de la maquette validée (artefact « Demandes de jeux — nouvelle identité ») :

| Avant | Après |
|---|---|
| Tableau de bord | **Salle de contrôle** : chaîne de production en 5 étapes (Backlog, Production, Audit, Votre validation, Terminé), « À décider » avec Valider / Renvoyer directement, « Le plateau » (qui travaille maintenant, quota), cartes des jeux |
| Mes validations | **À décider** |
| Tâches | **Chaîne de production** |
| Agents | **Le plateau** |
| Historique | **Journal** |
| PASS / FAIL / BLOCKED | **Réussi / À corriger / Bloqué** à l'écran (les valeurs restent PASS / FAIL / BLOCKED dans les fichiers et les rapports des agents) |

- Barre latérale vert sapin, accent **ambre réservé à ce qui vous attend** (bouton « Nouveau », colonne Validation, « À vous de jouer »).
- Police **JetBrains Mono** pour les identifiants, commits et chemins (licence SIL OFL, fichier local : la règle de sécurité `font-src 'self'` est conservée).
- Cartes de tâche avec un **fil du parcours** (production, rapport, audit, contrôle qualité, votre validation).
- Page d'un jeu : étape et menu « ⋯ » (Modifier, Modèle, ouvrir le dépôt) ; modes d'affichage en icônes (texte visible sur ordinateur).
- **Fiche de tâche** : « Prochaine étape » en tête, parcours vertical (qui, quand, quel commit), propriétés compactes, missions et chemin du fichier dans « Détails techniques », « Supprimer la tâche » en bas.
- **Fiche de mission** : exécutions et chemin du fichier dans « Détails techniques », « Supprimer la mission » en bas ; résultats Réussi / À corriger / Bloqué.
- Finitions : message « Synchronisé » seulement après une synchronisation demandée ; messages sans « Annuler » affichés 4,5 s (7 s avec « Annuler ») ; heure de synchronisation relative (« il y a 2 min ») ; légende du Gantt.

## 2. Nouvelles fonctions

### Cahier des charges (GDD)
- Champ « Fichier du cahier des charges dans le dépôt » (⋯ → Modifier le jeu). Un chemin qui sort du dépôt (`..`, adresse web, lecteur du PC) est refusé.
- Onglet « Cahier des charges » → **Importer depuis le dépôt** : lecture avec la **clé de lecture des jeux uniquement**, fichiers de plus de 1 Mo lus par le blob, confirmation avant de remplacer le texte, annulable.
- Consignes : le chemin du fichier complet (« lis-le dans le dépôt avant de commencer »), puis le **sommaire**, l'introduction et les **parties utiles à la tâche** (choisies par les mots du titre, de la description et de la section), **12 000 caractères au plus**. Un cahier des charges court est donné en entier.

### Bibliothèque dans les consignes
- Règle **réutiliser, sinon adapter, sinon créer**, avec compte rendu demandé dans le rapport.
- Jusqu'à 15 éléments utiles (catégorie liée à la compétence, mots communs, jeu concerné), avec leur dossier sur le PC ; les éléments obsolètes sont exclus.
- Rappel : les images, textures et modèles lourds ne vont **jamais** dans Git. L'auditeur vérifie ce point.

### Agent de secours (quota épuisé)
- Quand un quota de moteur (Le plateau → Moteurs et quotas) ou d'agent (« Indisponible jusqu'au ») est déclaré épuisé, les missions **à lancer** et **en file** des agents touchés passent à un autre agent disponible et compétent ; pour un audit, **jamais le producteur**. Les missions déjà en cours ne sont pas touchées. Le message indique le nombre de missions déplacées ; « Annuler » remet tout comme avant.

### Recette Unity
- Réglages → Studio : liste des points à cocher (par défaut : projet ouvert sans erreur, scène lancée et fonction conforme, conforme au cahier des charges, rien d'autre de cassé). **Liste vide = pas de recette.**
- « Valider » ouvre la recette ; tout doit être coché. La recette est enregistrée dans la tâche (qui, quand, mission, tentative, commit, points, remarque) et **ne vaut que pour ce travail** : une correction ou un nouveau commit demande une nouvelle recette.
- Travail sans pull request (document, image…) : une seule case « J'ai relu le résultat : il est conforme à la demande ».

### Tâches « Test en jeu (vous) »
- Nouvelle compétence réservée à vous : jamais confiée à un agent, même par l'attribution automatique ; absente des compétences proposées aux agents.
- Les tâches d'étape « Tester sur PC » et « Tester sur téléphone » la reçoivent automatiquement. Le modèle « Standard StudioIA » a maintenant **18 tâches** : « Test en jeu dans Unity (vous) » avant « Builds et publication ».
- La tâche attend ses dépendances, puis « J'ai testé : terminer » ouvre la recette.

### Images sur le PC
- Réglage « Dossier des images sur le PC » (donné aux agents).
- Bibliothèque → **Scanner le dossier images** (Chrome ou Edge sur ordinateur) : une fiche par dossier contenant des images, empreinte sha256 et dimensions de chaque fichier, catégorie devinée, **petite miniature** (320 px, 30 au plus par scan) ; dossiers `.git`, `Library`, `Temp`… ignorés. Un nouveau scan repère les fichiers modifiés, ajoutés ou introuvables, sans créer de doublon. Compte rendu, et « Annuler » juste après.
- Rien d'autre que les fiches, empreintes et miniatures n'est envoyé à GitHub.

## 3. Tests

| Suite | Résultat |
|---|---|
| `test_v141.py` (1.4.1) | 82 PASS · 0 FAIL · 0 BLOCKED |
| `test_parcours.py` (parcours complet) | 42 PASS · 0 FAIL · 0 BLOCKED |
| `test_v142.py` (1.4.2) | 37 PASS · 0 FAIL · 0 BLOCKED |
| `test_v143.py` (1.4.3) | 2 PASS · 0 FAIL · 0 BLOCKED |
| `test_v150.py` (nouveau) | 40 PASS · 0 FAIL · 0 BLOCKED |
| **Total** | **203 PASS · 0 FAIL · 0 BLOCKED** |

Contre-épreuve : la suite `test_v150.py` lancée sur la 1.4.3 publiée est **BLOCKED** dès le départ (les nouvelles fonctions n'existent pas).

### Contrôles anciens adaptés (et pourquoi)
1. `test_v141.py` : `VERSION = '1.5.0'` et nouvelle constante `PROTO = 4`. La préparation commune met `studio.recette = []` : les scénarios 1.4.x valident sans recette (la recette est testée dans `test_v150.py`).
2. `test_v141.py` (D9), `test_v142.py` (R7, 2 contrôles), `test_parcours.py` : « protocole v3 » → « protocole v4 » ; le contrôle R7 vérifie que les règles v3 (vérification des pull requests, `cible` des audits) sont toujours dans le texte.
3. `test_parcours.py` : le modèle crée **18** tâches au lieu de 17 ; la validation passe par la recette (un contrôle ajouté : refus tant que tout n'est pas coché).
4. `fakegh.py` : le faux GitHub sait servir des fichiers du dépôt du jeu (`/contents` et `/git/blobs`, comme GitHub au-delà de 1 Mo).

## 4. Limites connues
- Le **scan du dossier** demande Chrome ou Edge sur ordinateur (fonction `showDirectoryPicker`) ; un navigateur ne donne que le **nom** du dossier choisi, pas son chemin complet : c'est le réglage « Dossier des images sur le PC » qui donne le chemin aux agents. L'appli prévient si les deux noms ne correspondent pas.
- « Annuler » après un scan remet les fiches, mais les miniatures déjà envoyées restent dans `medias/` (sans effet sur l'appli).
- Le choix des « parties utiles » du cahier des charges se fait par mots communs : un titre de tâche très vague donne surtout le sommaire et l'introduction. Le fichier complet reste indiqué aux agents.
- L'agent de secours ne s'applique qu'au moment où un quota est déclaré épuisé dans l'appli ; l'orchestrateur doit relire `agent` juste avant de verrouiller une mission (écrit dans le protocole v4).
- La sauvegarde des images du PC (OneDrive, Google Drive ou disque externe) reste à votre charge : GitHub ne garde que les empreintes, qui permettent de vérifier une image, pas de la retrouver.

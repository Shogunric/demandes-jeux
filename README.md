# Demandes de jeux

Application personnelle pour **piloter la production de jeux vidéo**, sur le modèle d'Asana :
demandes de jeux, tâches, missions confiées aux agents (Claude, Codex, ChatGPT), cahiers des charges et contrôle qualité.

Adresse : https://shogunric.github.io/demandes-jeux/

## Ce que fait l'appli

- **Tableau de bord** : avancement de chaque jeu, éléments à traiter (rapports à valider, blocages, retards), disponibilité des agents.
- **Jeux** : chaque demande avance d'étape en étape (Nouvelle demande → En étude → Validée → Conception → Développement → Tests → Publié). À chaque étape, les tâches prévues sont créées automatiquement.
- **Page d'un jeu** : tâches en colonnes (Backlog, Production, Audit, Validation, Terminé), cahier des charges (GDD) et décisions validées, jalons et builds, branches, commits et pull requests GitHub, historique.
- **Missions** : une tâche confiée à un agent, à la main ou automatiquement (agent disponible, autorisé sur ce jeu, avec la bonne compétence et le moins chargé). Les consignes sont générées avec le périmètre de l'agent, les décisions et un extrait du cahier des charges. Le rapport de l'agent (PASS, FAIL ou BLOCKED) fait avancer la tâche.
- **Agents** : rôle, compétences, disponibilité et quota, périmètre (jeux, dossiers et actions autorisés), consignes permanentes, Game Director.
- **Historique** : toutes les actions, de vous et des agents.

## Où sont les données

- Ce dépôt ne contient **que le code** de l'appli.
- Les données sont rangées dans un **dépôt GitHub privé** (par défaut `studio-pilotage`), un fichier JSON par jeu, tâche, agent et mission.
  L'appli y écrit aussi `LISEZMOI-AGENTS.md`, qui décrit le format pour un orchestrateur ou un agent.
- La clé d'accès GitHub est **chiffrée sur l'appareil** avec votre mot de passe (AES-256-GCM, clé dérivée par PBKDF2-SHA-256, 600 000 itérations).
- Une copie des données reste sur chaque appareil pour fonctionner sans réseau ; elle est renvoyée sur GitHub dès que la connexion revient.

## Contenu

- `index.html` : écrans et mise en page propres à l'appli
- `base.css` : style commun « Doux et nature » (le même que Mes comptes et Mes mots de passe)
- `ui.js` : réglages d'apparence (mode clair ou sombre, taille du texte)
- `app.js` : logique, synchronisation GitHub, chiffrement de la clé
- `sw.js` : fonctionnement hors ligne
- `manifest.webmanifest`, `icons/` : installation comme application (PC et téléphone)
- `vendor/qrcode.js` : QR code pour ajouter un appareil (bibliothèque MIT de Kazuhiko Arase)
- `fonts/` : police DM Sans (licence SIL Open Font License)

## Version 1.0.1

Nouvelle icône « ForSure ».

## Version 1.0.0

Première version : pilotage complet sans serveur. L'orchestrateur viendra plus tard lire et écrire les mêmes fichiers.

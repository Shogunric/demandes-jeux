/* Demandes de jeux — pilotage de la production des jeux, sans serveur.
   Les données vivent dans un dépôt GitHub PRIVÉ, en fichiers JSON lisibles par les agents et l'orchestrateur
   (voir LISEZMOI-AGENTS.md, écrit automatiquement dans ce dépôt). La clé GitHub et la copie locale des données
   sont chiffrées sur l'appareil avec le mot de passe (AES-256-GCM, clé dérivée par PBKDF2-SHA-256).
   Ce fichier est assemblé à partir du dossier src/ (voir fabriquer.sh). */
'use strict';
{
const APPV='1.4.3', LS_CFG='dj-cfg', LS_DATA='dj-data', LS_PREF='dj-pref', ITER=600000;

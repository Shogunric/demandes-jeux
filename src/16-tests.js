/* ================= accès pour les tests automatiques =================
   Uniquement sur cet ordinateur (localhost) avec « ?tests » dans l'adresse : jamais sur le site publié. */
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&/[?&]tests(=|&|$)/.test(location.search)){
  window.DJT={DB,META,APPV,PROTO_V,PROTOCOLE,MS,ACTIVES,
    get CFG(){return CFG},get TOKEN(){return TOKEN},get TOKEN_JEUX(){return TOKEN_JEUX},
    nJeu,nTache,nMission,nAgent,nStudio,nQ,X,
    creerJeu,creerTache,marquer,retirer,restaurer,purger,vivant,vivants,missionsDe,prodCourante,auditsDe,auditActif,auditValide,auditCourant,correspond,cibleDe,runCourant,
    egalCommit,clotureBloquee,perimerAudits,rapportIrrecevable,depsBloquantes,depsCassees,peutAller,changerEtapeTache,attribuer,attributionAuto,lancerAudit,rapport,commande,relancer,invaliderAudits,validerTache,renvoyerProduction,validations,preuveBloquante,consignes,
    normDossier,dansDossiers,fichiersPR,verifierPR,verifierDroits,nAsset,COMP_VOUS,RECETTE_DEF,RECETTE_SIMPLE,estTestVous,pointsRecette,recetteValide,enregistrerRecette,validerAvecRecette,sectionsGdd,blocGdd,blocBiblio,assetsUtiles,secoursQuota,importerGdd,scannerImages,choisirAgent,deviner,dispo,quotaMoteur,editerQuota,modalOk,
    get TOKEN_JEUX_(){return TOKEN_JEUX},
    fusionner,merge3,sync,persisterNow,rendre,fermerModal,
    /* synchronise et attend la fin (plus rien à envoyer) */
    async synchro(){for(let i=0;i<120;i++){clearTimeout(SY.timer);if(!SY.run&&!SY.again){await sync();if(!SY.run&&!SY.again&&!META.dirty.size&&!META.del.size)return true}await sleep(100)}return false}};
}

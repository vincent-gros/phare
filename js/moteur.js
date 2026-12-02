/* Phare : moteur de jeu (fonctions pures, sans DOM).
 * Navigateur : Phare.moteur ; Node : require() renvoie la même API.
 * Scripts classiques, sans modules : le site fonctionne aussi en ouvrant index.html en local.
 */
(function (racine) {
  'use strict';
  var Phare = racine.Phare = racine.Phare || {};

  /* Jours fériés en France sur la période du jeu. */
  var FERIES = ['2026-11-11', '2026-12-25', '2027-01-01', '2027-03-29', '2027-05-01', '2027-05-08'];

  /* ---------- Dates (UTC, au format AAAA-MM-JJ) ---------- */

  function versDate(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function versIso(date) { return date.toISOString().slice(0, 10); }
  function ouvre(date) {
    var j = date.getUTCDay();
    return j !== 0 && j !== 6 && FERIES.indexOf(versIso(date)) === -1;
  }
  function ajouterJours(iso, n) { var d = versDate(iso); d.setUTCDate(d.getUTCDate() + n); return versIso(d); }
  /* Ramène une date au jour ouvré précédent si elle tombe un week-end ou un jour férié. */
  function auPlusTard(iso) { var d = versDate(iso); while (!ouvre(d)) { d.setUTCDate(d.getUTCDate() - 1); } return versIso(d); }

  /* Avance (ou recule si n < 0) de n jours ouvrés. */
  function ajouterOuvres(iso, n) {
    var d = versDate(iso);
    var pas = n < 0 ? -1 : 1;
    var reste = Math.abs(n);
    while (reste > 0) {
      d.setUTCDate(d.getUTCDate() + pas);
      if (ouvre(d)) { reste -= 1; }
    }
    return versIso(d);
  }

  /* Nombre de jours ouvrés de a (exclu) à b (inclus) ; négatif si b précède a. */
  function ecartOuvres(a, b) {
    if (a === b) { return 0; }
    var signe = a < b ? 1 : -1;
    var debut = versDate(a < b ? a : b);
    var fin = versDate(a < b ? b : a);
    var n = 0;
    while (debut < fin) {
      debut.setUTCDate(debut.getUTCDate() + 1);
      if (ouvre(debut)) { n += 1; }
    }
    return signe * n;
  }

  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  function dateLongue(iso) {
    var d = versDate(iso);
    var jour = d.getUTCDate();
    return JOURS[d.getUTCDay()] + ' ' + (jour === 1 ? '1er' : jour) + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  /* ---------- État ---------- */

  function etatInitial(groupe, titreId, pub) {
    var titre = pub.titres[titreId];
    return {
      v: 1,
      groupe: groupe,
      titre: titreId,
      d: { titre: titreId, arInclus: 1, coutAR: 300, horsDecompte: false },
      plan: { bat: 0, delai: 0, ar: 1, arHD: 0, jours: 0, echeance: 0 },
      budgetInitial: titre.budget,
      depenses: [],
      phases: {},
      journal: []
    };
  }

  /* ---------- Planning ---------- */

  function planning(etat, pub) {
    var titre = pub.titres[etat.titre];
    var r = pub.regles;
    var bat = ajouterOuvres(titre.bat, etat.plan.bat);
    var livraison = ajouterOuvres(bat, titre.delaiAnnonce + etat.plan.delai);
    var finRecette = ajouterOuvres(livraison, r.recette);
    var finAR = ajouterOuvres(finRecette, r.dureeAR * Math.max(0, etat.plan.ar));
    var controle = ajouterOuvres(finAR, r.controle + etat.plan.jours);
    var echeanceBase = auPlusTard(ajouterJours(pub.sortie, -r.fichierJours));
    var echeance = ajouterOuvres(echeanceBase, etat.plan.echeance);
    var precommandes = ajouterOuvres(auPlusTard(ajouterJours(pub.sortie, -r.precommandesJours)), etat.plan.echeance);
    return {
      bat: bat,
      metaPremieres: auPlusTard(ajouterJours(pub.sortie, -r.metaPremieresJours)),
      metaDefinitives: auPlusTard(ajouterJours(pub.sortie, -r.metaDefinitivesJours)),
      precommandes: precommandes,
      livraison: livraison,
      finRecette: finRecette,
      finAR: finAR,
      controle: controle,
      echeance: echeance,
      sortie: etat.plan.echeance > 0 ? ajouterOuvres(pub.sortie, etat.plan.echeance) : pub.sortie,
      ar: Math.max(0, etat.plan.ar),
      marge: ecartOuvres(controle, echeance)
    };
  }

  /* ---------- Budget ---------- */

  function arFactures(etat) {
    var comptes = Math.max(0, etat.plan.ar - etat.plan.arHD);
    return Math.max(0, comptes - (etat.d.arInclus || 0));
  }
  function coutAllersRetours(etat) { return arFactures(etat) * (etat.d.coutAR || 0); }
  function depense(etat) {
    return etat.depenses.reduce(function (s, x) { return s + x.montant; }, 0) + coutAllersRetours(etat);
  }
  function budgetRestant(etat) { return etat.budgetInitial - depense(etat); }

  /* ---------- Conditions et effets ---------- */

  function vaut(etat, cle) {
    var v = etat.d[cle];
    return v === undefined ? null : v;
  }
  function correspond(valeur, attendu) {
    if (Array.isArray(attendu)) { return attendu.indexOf(valeur) !== -1; }
    return valeur === attendu;
  }
  function condition(bloc, etat) {
    var si = bloc.si || {};
    var sauf = bloc.sauf || {};
    var cles = Object.keys(si);
    for (var i = 0; i < cles.length; i += 1) {
      if (!correspond(vaut(etat, cles[i]), si[cles[i]])) { return false; }
    }
    var refus = Object.keys(sauf);
    for (var j = 0; j < refus.length; j += 1) {
      if (correspond(vaut(etat, refus[j]), sauf[refus[j]])) { return false; }
    }
    return true;
  }

  /* Applique une liste d'effets. Les conditions sont lues sur l'état d'avant. Renvoie les alertes. */
  function appliquer(etat, effets, contexte) {
    var avant = { d: Object.assign({}, etat.d) };
    var alertes = [];
    (effets || []).forEach(function (bloc) {
      if (!condition(bloc, avant)) { return; }
      if (bloc.budget) { etat.depenses.push({ phase: contexte.phase, libelle: contexte.libelle, montant: bloc.budget }); }
      if (bloc.delai) { etat.plan.delai += bloc.delai; }
      if (bloc.bat) { etat.plan.bat += bloc.bat; }
      if (bloc.ar) { etat.plan.ar += bloc.ar; }
      if (bloc.jours) { etat.plan.jours += bloc.jours; }
      if (bloc.echeance) { etat.plan.echeance += bloc.echeance; }
      if (bloc.arPrestataire) {
        etat.plan.ar += bloc.arPrestataire;
        if (avant.d.horsDecompte) { etat.plan.arHD += bloc.arPrestataire; }
      }
      if (bloc.d) { Object.assign(etat.d, bloc.d); }
      if (bloc.alerte) { alertes.push(bloc.alerte); }
    });
    return alertes;
  }

  /* ---------- Contenu d'une phase ---------- */

  function visible(element, etat) {
    if (element.pour && element.pour.indexOf(etat.titre) === -1) { return false; }
    return condition(element, etat);
  }
  function optionsVisibles(groupe, etat) {
    return (groupe.options || []).filter(function (o) { return visible(o, etat); });
  }
  function documentsVisibles(phase, etat) {
    return (phase.documents || []).filter(function (doc) { return visible(doc, etat); });
  }
  function situation(phase, etat) {
    var s = phase.situations || {};
    return s[etat.titre] || s.commun || '';
  }
  function choisirEvenement(phase, etat) {
    var liste = phase.evenements || [];
    for (var i = 0; i < liste.length; i += 1) {
      if (condition(liste[i], etat)) { return liste[i]; }
    }
    return null;
  }
  function texteEvenement(evenement, etat) {
    if (!evenement) { return ''; }
    return (evenement.textes && evenement.textes[etat.titre]) || evenement.texte || '';
  }

  /* La recette (phase 4) dépend des décisions passées. */
  function variante(etat) {
    if (etat.d.devis === 'A') { return 'defauts'; }
    if (etat.d.a11y === 'reportee' || etat.d.a11y === 'compromise') { return 'defauts'; }
    return 'propre';
  }

  /* Fin de la phase 4 : on fige la marge ; un fichier en retard décale la sortie numérique. */
  function clorePhase4(etat, pub) {
    var marge = planning(etat, pub).marge;
    etat.margeFinale = marge;
    if (etat.d.declaration === 'conforme' && etat.d.a11y !== 'conforme') { etat.d.declarationFausse = true; }
    if (marge < 0 && !etat.d.sortieDecalee) {
      etat.d.sortieDecalee = true;
      return ['Le fichier définitif arrive après l’échéance du distributeur : la sortie numérique est décalée.'];
    }
    return [];
  }

  /* ---------- Bilan ---------- */

  var LIB_A11Y = {
    conforme: 'conforme', partielle: 'partiellement conforme', non_conforme: 'non conforme',
    compromise: 'compromise par le choix du format', reportee: 'reportée', visee: 'visée mais non vérifiée'
  };

  function eur(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0€'; }

  function indicateurs(etat, pub) {
    var p = planning(etat, pub);
    var marge = etat.margeFinale !== undefined ? etat.margeFinale : p.marge;
    var reste = budgetRestant(etat);
    var d = etat.d;
    var liste = [];
    liste.push({ libelle: 'Budget', valeur: reste >= 0 ? 'Il reste ' + eur(reste) + ' sur ' + eur(etat.budgetInitial) + '.' : 'Le budget est dépassé de ' + eur(-reste) + '.', statut: reste >= 0 ? 'ok' : 'ko' });
    liste.push({ libelle: 'Sortie simultanée', valeur: d.sortieDecalee ? 'La sortie numérique a été décalée.' : (marge >= 0 ? 'Le fichier a été livré à temps, avec ' + marge + ' jour' + (marge > 1 ? 's' : '') + ' ouvré' + (marge > 1 ? 's' : '') + ' de marge.' : 'Le fichier a été livré avec ' + (-marge) + ' jours ouvrés de retard.'), statut: !d.sortieDecalee && marge >= 0 ? 'ok' : 'ko' });
    liste.push({ libelle: 'Accessibilité', valeur: 'Elle est ' + (LIB_A11Y[d.a11y] || 'non traitée') + (d.exemption === 'declaree' ? ', avec une exemption déclarée à l’Arcom' : '') + '.', statut: d.a11y === 'conforme' ? 'ok' : (d.exemption === 'declaree' ? 'alerte' : 'ko') });
    var fausse = d.declaration === 'conforme' && (d.a11y !== 'conforme' || d.declarationFausse);
    var libDecl = { conforme: 'une conformité AA', a_confirmer: 'des caractéristiques à confirmer', absente: 'aucune information', exemption: 'une exemption', exemption_injustifiee: 'une exemption non déclarée à l’Arcom' };
    if (d.declaration) {
      liste.push({ libelle: 'Déclaration d’accessibilité', valeur: 'Les métadonnées annoncent ' + (libDecl[d.declaration] || d.declaration) + (fausse ? ', ce qui ne correspondait pas au fichier mis en vente.' : '.'), statut: fausse || d.declaration === 'exemption_injustifiee' || d.declaration === 'absente' ? 'ko' : 'ok' });
    }
    if (d.prix) {
      liste.push({ libelle: 'Prix', valeur: d.prix === 'illegal' ? 'Le prix a été laissé aux revendeurs, ce qui est contraire à la loi de 2011.' : 'L’éditeur a fixé le prix' + (etat.prixNumerique ? ' à ' + etat.prixNumerique + ' €' : '') + '.', statut: d.prix === 'illegal' ? 'ko' : 'ok' });
    }
    if (etat.titre === 'C') {
      var libDroits = { regles: 'Les droits numériques des photos ont été acquis.', remplacees: 'Les photos ont été remplacées.', retirees: 'Les photos ont été retirées du numérique.', non_regles: 'Les droits numériques ne sont pas réglés.', negociation: 'La négociation des droits est en cours.' };
      liste.push({ libelle: 'Droits photo', valeur: libDroits[d.droits] || 'Les droits n’ont pas été traités.', statut: d.droits === 'regles' || d.droits === 'remplacees' ? 'ok' : (d.droits === 'retirees' ? 'alerte' : 'ko') });
    }
    if (d.corrections) {
      var libCorr = { integrees: 'Les corrections de l’auteur ont été intégrées.', reportees: 'Les corrections de l’auteur attendent une mise à jour.', refusees: 'Les corrections de l’auteur ont été refusées pour le numérique.' };
      liste.push({ libelle: 'Corrections', valeur: libCorr[d.corrections], statut: d.corrections === 'integrees' ? 'ok' : 'alerte' });
    }
    if (d.qualite === 'defauts_publies') {
      liste.push({ libelle: 'Qualité du fichier', valeur: 'Des défauts relevés en recette ont été publiés sans correction.', statut: 'alerte' });
    }
    if (d.erratum === 'en_attente' || d.lecteurs === 'mecontents') {
      liste.push({ libelle: 'Lecteurs', valeur: d.erratum === 'en_attente' ? 'Les acheteurs gardent un livre fautif jusqu’à la réimpression.' : 'Des lecteurs sont mécontents.', statut: 'alerte' });
    }
    if (d.risque === 'recette_interne') {
      liste.push({ libelle: 'Contrôle', valeur: 'Le fichier corrigé en interne a été renvoyé sans nouvelle recette.', statut: 'alerte' });
    }
    if (d.reputation === 'atteinte' || d.arcom === 'saisie') {
      liste.push({ libelle: 'Réputation', valeur: 'L’Arcom est saisie et l’image de la maison est atteinte.', statut: 'ko' });
    }
    return liste;
  }

  var api = {
    FERIES: FERIES,
    ajouterOuvres: ajouterOuvres,
    ajouterJours: ajouterJours,
    ecartOuvres: ecartOuvres,
    dateLongue: dateLongue,
    etatInitial: etatInitial,
    planning: planning,
    arFactures: arFactures,
    coutAllersRetours: coutAllersRetours,
    depense: depense,
    budgetRestant: budgetRestant,
    condition: condition,
    appliquer: appliquer,
    optionsVisibles: optionsVisibles,
    documentsVisibles: documentsVisibles,
    situation: situation,
    choisirEvenement: choisirEvenement,
    texteEvenement: texteEvenement,
    variante: variante,
    clorePhase4: clorePhase4,
    indicateurs: indicateurs,
    eur: eur
  };
  Phare.moteur = api;
  if (typeof module === 'object' && module && module.exports) { module.exports = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this);

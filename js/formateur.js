/* Phare : poste du formateur (codes, horloge, apports, vue comparée). */
(function () {
  'use strict';
  var D = window.PHARE_DONNEES;
  var M = window.Phare.moteur;
  var S = window.Phare.serrure;
  var PUB = D.public;
  var CLE = 'phare.formateur.' + D.sel;
  var main = document.getElementById('contenu');
  var annonces = document.getElementById('annonces');
  var F = null;            // données du formateur, une fois déchiffrées
  var rapports = [];       // rapports importés
  var minuteur = null;

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) { return; }
      if (k === 'text') { n.textContent = v; } else if (k === 'html') { n.innerHTML = v; } else if (k.slice(0, 2) === 'on') { n.addEventListener(k.slice(2), v); } else { n.setAttribute(k, v === true ? '' : v); }
    });
    (enfants || []).forEach(function (c) { if (c) { n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); } });
    return n;
  }
  function annoncer(t) { annonces.textContent = ''; window.setTimeout(function () { annonces.textContent = t; }, 50); }
  function lire() { try { return JSON.parse(window.localStorage.getItem(CLE)) || {}; } catch (e) { return {}; } }
  function ecrire(o) { try { window.localStorage.setItem(CLE, JSON.stringify(o)); } catch (e) { /* rien */ } }

  /* ---------- Connexion ---------- */

  function connexion() {
    main.innerHTML = '';
    var champ = el('input', { id: 'code', type: 'password', autocomplete: 'off' });
    var erreur = el('p', { class: 'erreur', role: 'alert', hidden: true });
    var bouton = el('button', { type: 'submit', class: 'bouton', text: 'Ouvrir le poste du formateur' });
    var h1 = el('h1', { text: 'Poste du formateur', tabindex: '-1' });
    main.appendChild(h1);
    main.appendChild(el('form', { class: 'carte', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      bouton.disabled = true; bouton.textContent = 'Vérification…';
      S.dechiffrer(D.formateur, champ.value, D.sel, 'formateur', D.iterations).then(function (f) {
        F = f;
        var m = lire(); m.code = champ.value; ecrire(m);
        tableau();
      }, function () {
        bouton.disabled = false; bouton.textContent = 'Ouvrir le poste du formateur';
        erreur.hidden = false; erreur.textContent = 'Ce code n’ouvre pas le poste du formateur.'; champ.focus();
      });
    } }, [el('p', {}, [el('label', { for: 'code', text: 'Code du formateur' })]), el('p', {}, [champ]), erreur, el('p', {}, [bouton])]));
    h1.focus();
  }

  /* ---------- Horloge ---------- */

  function sequence() {
    var d = F.durees;
    var lib = {};
    PUB.phases.forEach(function (p) { lib[p.id] = p.jour + ' : ' + p.nom; });
    return [
      { id: 'lancement', nom: 'Lancement', min: d.lancement },
      { id: 'p1', nom: lib.p1, min: d.p1 }, { id: 'p2', nom: lib.p2, min: d.p2 }, { id: 'p3', nom: lib.p3, min: d.p3 },
      { id: 'pause', nom: 'Pause', min: d.pause },
      { id: 'p4', nom: lib.p4, min: d.p4 }, { id: 'p5', nom: lib.p5, min: d.p5 },
      { id: 'revue', nom: 'Présentations des trinômes', min: d.revue }
    ];
  }
  function etatHorloge() {
    var m = lire();
    var h = m.horloge || { rang: 0, resteMs: null, finA: null };
    var seq = sequence();
    if (h.resteMs === null) { h.resteMs = seq[0].min * 60000; }
    if (h.finA) {
      var maintenant = Date.now();
      while (h.rang < seq.length && maintenant >= h.finA) {
        h.rang += 1;
        if (h.rang < seq.length) { h.finA += seq[h.rang].min * 60000; }
      }
      if (h.rang >= seq.length) { h.finA = null; h.resteMs = 0; } else { h.resteMs = h.finA - maintenant; }
    }
    return h;
  }
  function sauverHorloge(h) { var m = lire(); m.horloge = h; ecrire(m); }
  function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); var mm = Math.floor(s / 60); var ss = s % 60; return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss; }

  function blocHorloge() {
    var seq = sequence();
    var phase = el('p', { class: 'horloge-phase' });
    var temps = el('p', { class: 'horloge-temps', role: 'timer', 'aria-live': 'off' });
    var suite = el('p', { class: 'horloge-suite' });
    var apport = el('div', { class: 'horloge-apport' });
    var bDemarrer = el('button', { type: 'button', class: 'bouton' });
    function rendre() {
      var h = etatHorloge();
      var cour = seq[h.rang];
      phase.textContent = cour ? 'Étape ' + (h.rang + 1) + ' sur ' + seq.length + ' : ' + cour.nom : 'Séance terminée';
      temps.textContent = mmss(h.resteMs);
      suite.textContent = seq[h.rang + 1] ? 'Ensuite : ' + seq[h.rang + 1].nom + ' (' + seq[h.rang + 1].min + ' minutes).' : '';
      bDemarrer.textContent = h.finA ? 'Mettre en pause' : 'Démarrer';
      apport.innerHTML = '';
      if (cour && F.apports[cour.id]) {
        apport.appendChild(el('p', { text: 'Apport de 5 minutes au plus :' }));
        apport.appendChild(el('ul', {}, F.apports[cour.id].map(function (a) { return el('li', { text: a }); })));
        apport.appendChild(el('p', { text: 'Question de débrief : ' + F.questions[cour.id] }));
      }
      if (rendre.rang !== undefined && rendre.rang !== h.rang) { annoncer('Nouvelle étape : ' + (cour ? cour.nom : 'séance terminée')); }
      rendre.rang = h.rang;
    }
    bDemarrer.addEventListener('click', function () {
      var h = etatHorloge();
      if (h.finA) { h.resteMs = h.finA - Date.now(); h.finA = null; } else if (h.rang < seq.length) { h.finA = Date.now() + h.resteMs; }
      sauverHorloge(h); rendre();
    });
    function deplacer(pas) {
      var h = etatHorloge();
      var enMarche = !!h.finA;
      h.rang = Math.max(0, Math.min(seq.length - 1, h.rang + pas));
      h.resteMs = seq[h.rang].min * 60000;
      h.finA = enMarche ? Date.now() + h.resteMs : null;
      sauverHorloge(h); rendre();
    }
    if (minuteur) { window.clearInterval(minuteur); }
    minuteur = window.setInterval(rendre, 500);
    rendre();
    return el('section', { class: 'horloge', 'aria-labelledby': 'titre-horloge' }, [
      el('h2', { id: 'titre-horloge', class: 'visuellement-cache', text: 'Horloge de la séance' }),
      phase, temps, suite,
      el('p', {}, [bDemarrer,
        el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Étape précédente', onclick: function () { deplacer(-1); } }),
        el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Étape suivante', onclick: function () { deplacer(1); } }),
        el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Tout remettre à zéro', onclick: function () { sauverHorloge({ rang: 0, resteMs: null, finA: null }); rendre(); } })
      ]),
      apport
    ]);
  }

  /* ---------- Codes ---------- */

  function blocCodes() {
    return el('ul', { class: 'codes' }, PUB.phases.map(function (p) {
      var code = F.codes[p.id];
      return el('li', {}, [
        el('p', { text: p.jour + ' : ' + p.nom }),
        el('p', { class: 'code-valeur', text: code }),
        el('button', { type: 'button', class: 'bouton', text: 'Projeter ce code', onclick: function () { projeter(p.jour + ' : ' + p.nom, code); } })
      ]);
    }));
  }
  function projeter(phase, code) {
    var pr = document.getElementById('projection');
    document.getElementById('projection-phase').textContent = phase;
    document.getElementById('projection-code').textContent = code;
    pr.hidden = false;
    var fermer = document.getElementById('projection-fermer');
    fermer.focus();
    fermer.onclick = function () { pr.hidden = true; };
    document.addEventListener('keydown', function echap(ev) { if (ev.key === 'Escape') { pr.hidden = true; document.removeEventListener('keydown', echap); } });
  }

  /* ---------- Vue comparée ---------- */

  function blocComparaison() {
    var zone = el('div', { class: 'comparaison', id: 'comparaison' });
    var input = el('input', { type: 'file', id: 'imports', accept: '.json,application/json', multiple: true });
    input.addEventListener('change', function () {
      var fichiers = Array.prototype.slice.call(input.files);
      Promise.all(fichiers.map(function (f) { return f.text().then(function (t) { try { return JSON.parse(t); } catch (e) { return null; } }); })).then(function (liste) {
        liste.forEach(function (r) {
          if (!r || r.format !== 'phare-rapport') { return; }
          rapports = rapports.filter(function (x) { return x.groupe !== r.groupe; });
          rapports.push(r);
        });
        rendreComparaison(zone);
        annoncer(rapports.length + ' rapport' + (rapports.length > 1 ? 's' : '') + ' chargé' + (rapports.length > 1 ? 's' : '') + '.');
      });
    });
    rendreComparaison(zone);
    return el('div', {}, [
      el('p', { text: 'Chaque trinôme exporte son rapport depuis la page « Rapport » de son poste. Importez ici les fichiers reçus pour comparer les projets pendant la revue.' }),
      el('p', { class: 'noprint' }, [el('label', { for: 'imports', text: 'Fichiers de rapport à importer' }), el('br'), input]),
      zone
    ]);
  }
  function rendreComparaison(zone) {
    zone.innerHTML = '';
    if (!rapports.length) { zone.appendChild(el('p', { class: 'aide', text: 'Aucun rapport importé pour l’instant.' })); return; }
    var entetes = [el('th', { scope: 'col', text: '' })].concat(rapports.map(function (r) {
      return el('th', { scope: 'col', text: r.groupe + ' (' + PUB.titres[r.titre].titre + ')' });
    }));
    var lignes = [];
    lignes.push(ligne('Budget', rapports.map(function (r) { return { t: r.budgetRestant >= 0 ? 'Il reste ' + M.eur(r.budgetRestant) + ' sur ' + M.eur(r.budgetInitial) + '.' : 'Le budget de ' + M.eur(r.budgetInitial) + ' est dépassé de ' + M.eur(-r.budgetRestant) + '.', s: r.budgetRestant >= 0 ? 'ok' : 'ko' }; })));
    lignes.push(ligne('Marge finale', rapports.map(function (r) { var a = Math.abs(r.marge); var j = a + (a > 1 ? ' jours ouvrés' : ' jour ouvré'); return { t: r.etat.d.sortieDecalee ? 'La sortie numérique a été décalée.' : (r.marge >= 0 ? 'Le fichier était prêt avec ' + j + ' de marge.' : 'Le fichier avait ' + j + ' de retard.'), s: !r.etat.d.sortieDecalee && r.marge >= 0 ? 'ok' : 'ko' }; })));
    var libelles = [];
    /* La ligne « Sortie simultanée » des indicateurs fait doublon avec « Marge finale ». */
    rapports.forEach(function (r) { r.indicateurs.forEach(function (i) { if (libelles.indexOf(i.libelle) === -1 && i.libelle !== 'Budget' && i.libelle !== 'Sortie simultanée') { libelles.push(i.libelle); } }); });
    libelles.forEach(function (lib) {
      lignes.push(ligne(lib, rapports.map(function (r) {
        var i = r.indicateurs.find(function (x) { return x.libelle === lib; });
        return i ? { t: i.valeur, s: i.statut } : { t: 'Cet indicateur ne concerne pas ce titre.', s: '' };
      })));
    });
    PUB.phases.forEach(function (p) {
      lignes.push(ligne(p.jour + ' : ' + p.nom, rapports.map(function (r) {
        var j = r.etat.journal.filter(function (x) { return x.phase === p.id; });
        return { t: j.map(function (x) { return x.choix; }).join(' ') || 'La phase n’a pas été traitée.', s: '' };
      })));
    });
    zone.appendChild(el('table', {}, [el('caption', { text: 'Comparaison des projets' }), el('tr', {}, entetes)].concat(lignes)));
    zone.appendChild(el('p', { class: 'noprint' }, [
      el('button', { type: 'button', class: 'bouton', text: 'Imprimer la comparaison', onclick: function () { window.print(); } }),
      el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Vider la comparaison', onclick: function () { rapports = []; rendreComparaison(zone); } })
    ]));
  }
  function ligne(libelle, cellules) {
    return el('tr', {}, [el('th', { scope: 'row', text: libelle })].concat(cellules.map(function (c) { return el('td', { class: c.s ? 'statut-' + c.s : null, text: c.t }); })));
  }

  /* ---------- Page ---------- */

  function tableau() {
    main.innerHTML = '';
    var h1 = el('h1', { text: 'Poste du formateur', tabindex: '-1' });
    main.appendChild(h1);
    main.appendChild(blocHorloge());
    main.appendChild(el('h2', { text: 'Les codes des phases' }));
    main.appendChild(el('p', { text: 'Annoncez ou projetez le code d’une phase quand vous voulez que les trinômes l’ouvrent. Les phases s’ouvrent dans l’ordre.' }));
    main.appendChild(blocCodes());
    main.appendChild(el('h2', { text: 'Les événements possibles' }));
    main.appendChild(el('p', { text: 'Chaque trinôme reçoit un seul événement par phase, choisi d’après ses décisions passées.' }));
    main.appendChild(el('ul', {}, F.evenements.map(function (e) {
      var p = PUB.phases.find(function (x) { return x.id === e.phase; });
      return el('li', {}, [el('strong', { text: p.jour + ' : ' }), e.liste.join(' ; ') + '.']);
    })));
    main.appendChild(el('h2', { text: 'La vue comparée des trinômes' }));
    main.appendChild(blocComparaison());
    main.appendChild(el('p', { class: 'noprint' }, [el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Fermer le poste du formateur', onclick: function () { var m = lire(); delete m.code; ecrire(m); F = null; if (minuteur) { window.clearInterval(minuteur); } connexion(); } })]));
    h1.focus();
  }

  if (!S.disponible()) {
    main.appendChild(el('h1', { text: 'Ce navigateur ne peut pas ouvrir le poste du formateur' }));
    return;
  }
  var memo = lire();
  if (memo.code) {
    S.dechiffrer(D.formateur, memo.code, D.sel, 'formateur', D.iterations).then(function (f) { F = f; tableau(); }, connexion);
  } else { connexion(); }
})();

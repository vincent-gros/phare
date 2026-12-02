/* Phare : application des trinômes (interface). */
(function () {
  'use strict';
  var D = window.PHARE_DONNEES;
  var M = window.Phare.moteur;
  var S = window.Phare.serrure;
  var PUB = D.public;
  var CLE = 'phare.v1.' + D.sel;
  var AUTONOME = !!D.autonome;   /* version sans formateur : phases ouvertes sans code, apports affichés */

  var main = document.getElementById('contenu');
  var annonces = document.getElementById('annonces');
  var memoire = charger();

  /* ---------- Mémoire locale ---------- */

  function charger() {
    try {
      var brut = window.localStorage.getItem(CLE);
      if (brut) { return JSON.parse(brut); }
    } catch (e) { /* stockage indisponible : on travaille en mémoire */ }
    return { etat: null, clair: {} };
  }
  function enregistrer() {
    try { window.localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (e) { /* rien */ }
  }

  /* ---------- Outils DOM ---------- */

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
  function annoncer(texte) { annonces.textContent = ''; window.setTimeout(function () { annonces.textContent = texte; }, 50); }
  function euros(n) { return M.eur(n); }
  /* Un prix de vente : 22 € ou 13,90 €. */
  function prix(n) { return (n % 1 ? n.toFixed(2).replace('.', ',') : String(n)) + '\u00a0€'; }
  function phrases(liste) { return liste.map(function (l) { return /[.!?]$/.test(l) ? l : l + '.'; }).join(' '); }
  function jours(n) { var a = Math.abs(n); return a + ' jour' + (a > 1 ? 's' : '') + ' ouvré' + (a > 1 ? 's' : ''); }
  function page(titre, enfants) {
    main.innerHTML = '';
    var h1 = el('h1', { text: titre, tabindex: '-1' });
    main.appendChild(h1);
    enfants.forEach(function (c) { if (c) { main.appendChild(c); } });
    h1.focus();
    document.title = titre + ' : Éditions du Phare';
  }

  function confirmer(titre, corps, oui) {
    var dlg = document.getElementById('dialogue');
    if (!dlg || typeof dlg.showModal !== 'function') { return Promise.resolve(window.confirm(titre + '\n\n' + corps)); }
    document.getElementById('dialogue-titre').textContent = titre;
    document.getElementById('dialogue-corps').textContent = corps;
    document.getElementById('dialogue-oui').textContent = oui || 'Confirmer';
    return new Promise(function (resoudre) {
      function fin(v) { return function () { nettoyer(); dlg.close(); resoudre(v); }; }
      var bOui = document.getElementById('dialogue-oui');
      var bNon = document.getElementById('dialogue-non');
      var fOui = fin(true), fNon = fin(false);
      function annuler(ev) { ev.preventDefault(); fNon(); }
      function nettoyer() { bOui.removeEventListener('click', fOui); bNon.removeEventListener('click', fNon); dlg.removeEventListener('cancel', annuler); }
      bOui.addEventListener('click', fOui); bNon.addEventListener('click', fNon); dlg.addEventListener('cancel', annuler);
      dlg.showModal();
      bNon.focus();
    });
  }

  /* ---------- Bandeau et jauges ---------- */

  function bandeau() {
    var etat = memoire.etat;
    var g = document.getElementById('bandeau-groupe');
    var j = document.getElementById('jauges');
    var n = document.getElementById('navigation');
    if (!etat) { g.hidden = true; j.hidden = true; n.hidden = true; return; }
    var titre = PUB.titres[etat.titre];
    g.hidden = false; n.hidden = false; j.hidden = false;
    g.textContent = etat.groupe + ', ' + titre.titre;
    var reste = M.budgetRestant(etat);
    var p = M.planning(etat, PUB);
    var marge = etat.margeFinale !== undefined ? etat.margeFinale : p.marge;
    var decalee = !!etat.d.sortieDecalee;
    var pctBudget = Math.max(0, Math.min(100, Math.round(100 * reste / etat.budgetInitial)));
    var etatMarge = decalee ? 'ko' : (marge >= 3 ? 'ok' : (marge >= 1 ? 'alerte' : 'ko'));
    var etatBudget = reste < 0 ? 'ko' : (pctBudget < 15 ? 'alerte' : 'ok');
    j.innerHTML = '';
    j.appendChild(jauge('Budget restant', reste < 0 ? 'Dépassé de ' + euros(-reste) : euros(reste) + ' sur ' + euros(etat.budgetInitial), pctBudget, etatBudget));
    j.appendChild(jauge('Marge avant l’échéance du fichier', decalee ? 'Sortie numérique décalée' : (marge < 0 ? 'Retard de ' + jours(marge) : jours(marge)), decalee ? 0 : Math.max(0, Math.min(100, marge * 20)), etatMarge));
    document.querySelectorAll('.navigation a').forEach(function (a) {
      if (location.hash.indexOf('#/' + a.getAttribute('data-route')) === 0) { a.setAttribute('aria-current', 'page'); } else { a.removeAttribute('aria-current'); }
    });
  }
  function jauge(libelle, valeur, pct, statut) {
    return el('div', { class: 'jauge jauge-' + statut }, [
      el('p', { class: 'jauge-libelle', text: libelle }),
      el('p', { class: 'jauge-valeur', text: valeur }),
      el('div', { class: 'jauge-barre', 'aria-hidden': 'true' }, [el('span', { style: 'width:' + pct + '%' })])
    ]);
  }

  /* ---------- Routes ---------- */

  function router() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('/');
    if (!memoire.etat) {
      if (parts[0] === 'regles') { vueRegles(); } else { vueAccueil(); }
    } else if (parts[0] === 'phase' && parts[1]) { vuePhase(parts[1]); }
    else if (parts[0] === 'documents') { vueDocuments(); }
    else if (parts[0] === 'rapport') { vueRapport(); }
    else if (parts[0] === 'regles') { vueRegles(); }
    else { vueTableau(); }
    bandeau();
  }
  function aller(route) { if (location.hash === '#/' + route) { router(); } else { location.hash = '#/' + route; } }

  /* ---------- Accueil ---------- */

  function vueAccueil() {
    if (!S.disponible()) {
      page('Ce navigateur ne peut pas ouvrir l’application', [el('p', { text: 'L’application utilise une fonction de chiffrement du navigateur qui n’est pas disponible ici. Utilisez une version récente de Firefox, Chrome ou Edge.' })]);
      return;
    }
    var erreur = el('p', { class: 'erreur', id: 'erreur-accueil', role: 'alert', hidden: true });
    var champGroupe = el('input', { id: 'groupe', name: 'groupe', type: 'text', autocomplete: 'off', required: true, 'aria-describedby': 'aide-groupe' });
    var choix = Object.keys(PUB.titres).map(function (id) {
      var t = PUB.titres[id];
      return el('div', { class: 'choix-titre' }, [
        el('input', { type: 'radio', name: 'titre', id: 'titre-' + id, value: id, required: true }),
        el('label', { for: 'titre-' + id }, [el('strong', { text: t.titre }), ' (' + t.genre.toLowerCase() + ', budget de ' + euros(t.budget) + ')'])
      ]);
    });
    var form = el('form', { class: 'carte', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      var nom = champGroupe.value.trim();
      var t = form.querySelector('input[name="titre"]:checked');
      if (!nom || !t) { erreur.hidden = false; erreur.textContent = !nom ? 'Saisissez le nom de votre trinôme.' : 'Choisissez le titre confié à votre trinôme.'; (!nom ? champGroupe : form.querySelector('input[name="titre"]')).focus(); return; }
      memoire.etat = M.etatInitial(nom, t.value, PUB);
      memoire.clair = {};
      enregistrer();
      annoncer('Le projet est créé.');
      aller('tableau');
    } }, [
      el('p', {}, [el('label', { for: 'groupe', text: 'Nom de votre trinôme' })]),
      el('p', { id: 'aide-groupe', class: 'aide', text: 'Par exemple, les prénoms des trois membres.' }),
      el('p', {}, [champGroupe]),
      el('fieldset', {}, [el('legend', { text: 'Le titre confié à votre trinôme' })].concat(choix)),
      erreur,
      el('p', {}, [el('button', { type: 'submit', class: 'bouton', text: 'Ouvrir le projet' })])
    ]);
    page('Pilotage de la production numérique', [
      el('p', { class: 'chapeau', text: PUB.presentation }),
      el('p', { text: 'Votre trinôme pilote la production numérique d’un titre, du choix du format jusqu’après la sortie. À chaque étape, vous prenez une décision, puis un événement vient bousculer votre plan. Deux jauges suivent votre budget et vos jours de marge.' }),
      form,
      el('p', {}, [el('a', { href: '#/regles', text: 'Lire les règles' })])
    ]);
  }

  /* ---------- Règles ---------- */

  function vueRegles() {
    var r = PUB.regles;
    page('Règles', [
      el('ol', {}, [
        el('li', { text: AUTONOME ? 'Le projet avance en cinq phases, dans l’ordre chronologique de la production. Chaque phase s’ouvre quand la précédente est terminée.' : 'Le projet avance en cinq phases, dans l’ordre chronologique de la production. Une phase s’ouvre avec le code que donne le formateur.' }),
        el('li', { text: 'Dans chaque phase, vous lisez la situation et les documents, vous choisissez une option et vous justifiez votre choix en quelques lignes. Une décision scellée ne se modifie plus.' }),
        el('li', { text: 'Votre décision déclenche un événement. Vous y répondez par une seconde décision, elle aussi justifiée.' }),
        el('li', { text: 'Certaines conséquences ne sont pas immédiates : une décision prise au début peut peser à la fin.' }),
        el('li', { text: 'L’application ne dit jamais si une décision est bonne ou mauvaise. Elle montre ce qu’elle change, et c’est votre justification qui compte.' })
      ]),
      el('h2', { text: 'Le calendrier' }),
      el('p', { text: 'La sortie simultanée papier et numérique est fixée au ' + M.dateLongue(PUB.sortie) + '. Le distributeur reçoit une première notice vers J-' + r.metaPremieresJours + ', avec une couverture provisoire, puis les métadonnées définitives au plus tard à J-' + r.metaDefinitivesJours + '. Il attend le fichier définitif au plus tard à J-' + r.fichierJours + ', car J-' + r.precommandesJours + ' est le jalon critique des précommandes. La recette interne prend ' + r.recette + ' jours ouvrés, un aller-retour de corrections ' + r.dureeAR + ' jours ouvrés, et le contrôle final ' + r.controle + ' jour ouvré.' }),
      el('h2', { text: 'Les jauges' }),
      el('p', { text: 'Le budget restant diminue à chaque dépense. Un aller-retour de corrections au-delà de ceux inclus dans le devis est facturé. La marge compte les jours ouvrés entre la fin du contrôle final et l’échéance du fichier : si elle devient négative, la sortie numérique est en danger.' }),
      memoire.etat ? el('p', {}, [el('a', { href: '#/tableau', text: 'Retour au tableau de bord' })]) : el('p', {}, [el('a', { href: '#/accueil', text: 'Retour à l’accueil' })])
    ]);
  }

  /* ---------- Tableau de bord ---------- */

  function statutPhase(id) {
    var e = memoire.etat.phases[id];
    if (e && e.terminee) { return 'terminee'; }
    if (e && e.ouverte) { return 'en_cours'; }
    var rang = PUB.phases.findIndex(function (p) { return p.id === id; });
    if (rang === 0) { return 'a_ouvrir'; }
    var prec = memoire.etat.phases[PUB.phases[rang - 1].id];
    return prec && prec.terminee ? 'a_ouvrir' : 'fermee';
  }
  var LIB_STATUT = { terminee: 'Terminée', en_cours: 'En cours', a_ouvrir: AUTONOME ? 'Prête à ouvrir' : 'Prête à ouvrir avec le code du formateur', fermee: 'Fermée : terminez la phase précédente' };

  function vueTableau() {
    var etat = memoire.etat;
    var titre = PUB.titres[etat.titre];
    var p = M.planning(etat, PUB);
    var phases = el('ol', { class: 'phases' }, PUB.phases.map(function (ph) {
      var st = statutPhase(ph.id);
      var lien = st === 'fermee' ? el('span', { class: 'phase-nom', text: ph.jour + ' : ' + ph.nom }) : el('a', { class: 'phase-nom', href: '#/phase/' + ph.id, text: ph.jour + ' : ' + ph.nom });
      return el('li', { class: 'phase phase-' + st }, [lien, el('p', { class: 'phase-resume', text: ph.resume }), el('p', { class: 'phase-statut', text: LIB_STATUT[st] })]);
    }));
    var frise = el('ol', { class: 'frise' }, [
      etape('Premières métadonnées et couverture provisoire au distributeur', p.metaPremieres),
      etape('Métadonnées définitives au distributeur, au plus tard', p.metaDefinitives, 'echeance'),
      etape('Ouverture des précommandes : jalon critique', p.precommandes, 'echeance'),
      etape('BAT papier et fichiers définitifs au prestataire', p.bat),
      etape('Livraison de l’EPUB par le prestataire', p.livraison),
      etape('Fin de la recette interne', p.finRecette),
      etape(p.ar === 0 ? 'Aucun aller-retour de corrections prévu' : 'Fin ' + (p.ar > 1 ? 'des ' + p.ar + ' allers-retours' : 'de l’aller-retour') + ' de corrections', p.finAR),
      etape('Fin du contrôle final', p.controle),
      etape('Échéance du fichier définitif chez le distributeur', p.echeance, 'echeance'),
      etape('Sortie en librairie', p.sortie, 'sortie')
    ].sort(function (a, b) { return a.getAttribute('data-date') < b.getAttribute('data-date') ? -1 : 1; }));
    var journal = memoire.etat.journal.slice(-4).reverse();
    page('Tableau de bord', [
      el('p', { class: 'chapeau' }, [el('strong', { text: titre.titre }), ', ' + titre.genre.toLowerCase() + '. ' + titre.contenu + ' ' + titre.vigilance]),
      el('h2', { text: 'Les phases' }), phases,
      el('h2', { text: 'Le planning à jour' }),
      el('p', { text: 'Le planning se recalcule à chaque décision, en jours ouvrés. Votre marge est de ' + (p.marge < 0 ? 'moins ' : '') + jours(p.marge) + '.' }),
      frise,
      journal.length ? el('h2', { text: 'Les dernières décisions' }) : null,
      journal.length ? el('ul', { class: 'journal' }, journal.map(ligneJournal)) : null
    ]);
  }
  function etape(libelle, iso, type) {
    return el('li', { class: 'etape' + (type ? ' etape-' + type : ''), 'data-date': iso }, [el('span', { class: 'etape-date', text: M.dateLongue(iso) }), el('span', { class: 'etape-libelle', text: libelle })]);
  }
  function ligneJournal(j) {
    return el('li', {}, [el('strong', { text: j.titre + ' : ' }), j.choix, j.alertes && j.alertes.length ? el('span', { class: 'journal-alerte', text: ' ' + j.alertes.join(' ') }) : null]);
  }

  /* ---------- Phase ---------- */

  function vuePhase(id) {
    var meta = PUB.phases.find(function (p) { return p.id === id; });
    if (!meta) { aller('tableau'); return; }
    var st = statutPhase(id);
    if (st === 'fermee') {
      page(meta.jour + ' : ' + meta.nom, [el('p', { text: 'Cette phase est encore fermée. Terminez d’abord la phase précédente.' }), el('p', {}, [el('a', { href: '#/tableau', text: 'Retour au tableau de bord' })])]);
      return;
    }
    if (st === 'a_ouvrir' || !memoire.clair[id]) { vueCode(meta); return; }
    afficherPhase(meta, memoire.clair[id]);
  }

  function ouvrirSansCode(meta) {
    var bouton = el('button', { type: 'button', class: 'bouton', text: 'Ouvrir la phase' });
    bouton.addEventListener('click', function () {
      bouton.disabled = true; bouton.textContent = 'Ouverture…';
      S.dechiffrer(D.phases[meta.id], D.codes[meta.id], D.sel, meta.id, D.iterations).then(function (contenu) {
        memoire.clair[meta.id] = contenu;
        ouvrirPhase(meta.id, contenu);
        enregistrer();
        annoncer('La phase est ouverte.');
        router();
      }, function () {
        bouton.disabled = false; bouton.textContent = 'Ouvrir la phase';
        annoncer('La phase n’a pas pu s’ouvrir. Rechargez la page.');
      });
    });
    page(meta.jour + ' : ' + meta.nom, [el('p', { text: meta.resume }), el('p', {}, [bouton])]);
  }

  function vueCode(meta) {
    if (AUTONOME) { ouvrirSansCode(meta); return; }
    var champ = el('input', { id: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': 'aide-code' });
    var erreur = el('p', { class: 'erreur', role: 'alert', hidden: true });
    var bouton = el('button', { type: 'submit', class: 'bouton', text: 'Ouvrir la phase' });
    var form = el('form', { class: 'carte', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      if (!champ.value.trim()) { erreur.hidden = false; erreur.textContent = 'Saisissez le code annoncé par le formateur.'; champ.focus(); return; }
      bouton.disabled = true; bouton.textContent = 'Vérification du code…';
      S.dechiffrer(D.phases[meta.id], champ.value, D.sel, meta.id, D.iterations).then(function (contenu) {
        memoire.clair[meta.id] = contenu;
        ouvrirPhase(meta.id, contenu);
        enregistrer();
        annoncer('La phase est ouverte.');
        router();
      }, function () {
        bouton.disabled = false; bouton.textContent = 'Ouvrir la phase';
        erreur.hidden = false; erreur.textContent = 'Ce code n’ouvre pas cette phase. Vérifiez-le auprès du formateur.';
        champ.focus();
      });
    } }, [
      el('p', {}, [el('label', { for: 'code', text: 'Code de la phase' })]),
      el('p', { id: 'aide-code', class: 'aide', text: 'Les majuscules, les accents et les espaces sont sans importance.' }),
      el('p', {}, [champ]), erreur, el('p', {}, [bouton])
    ]);
    page(meta.jour + ' : ' + meta.nom, [el('p', { text: meta.resume }), form]);
  }

  function ouvrirPhase(id, contenu) {
    var etat = memoire.etat;
    if (etat.phases[id] && etat.phases[id].ouverte) { return; }
    etat.phases[id] = { ouverte: true };
    if (id === 'p4') { etat.d.variante = M.variante(etat); }
    if (contenu.evenementAvant) {
      var ev = M.choisirEvenement(contenu, etat);
      etat.phases[id].evenement = ev ? ev.id : null;
      etat.phases[id].decisionScellee = true;
    }
  }

  function afficherPhase(meta, ph) {
    var etat = memoire.etat;
    var ep = etat.phases[meta.id];
    var blocs = [];
    if (AUTONOME && D.apports && D.apports[meta.id]) {
      blocs.push(el('section', { class: 'essentiel', 'aria-labelledby': 'titre-essentiel' }, [
        el('h2', { id: 'titre-essentiel', text: 'L’essentiel à savoir' }),
        el('ul', {}, D.apports[meta.id].map(function (a) { return el('li', { text: a }); }))
      ]));
    }
    blocs.push(el('div', { class: 'situation', html: M.situation(ph, etat) }));
    var docs = M.documentsVisibles(ph, etat);
    if (docs.length) {
      blocs.push(el('h2', { text: 'Les documents' }));
      docs.forEach(function (doc) { blocs.push(el('details', { class: 'document', open: true }, [el('summary', { text: doc.titre }), el('div', { class: 'document-corps', html: doc.html })])); });
    }
    if (!ph.evenementAvant) {
      blocs.push(el('h2', { text: 'Votre décision' }));
      if (!ep.decisionScellee) { blocs.push(formulaireDecision(meta, ph)); } else { blocs.push(resumeDecision(ep.decision, ep.effetDecision)); }
    }
    if (ep.decisionScellee) {
      var ev = (ph.evenements || []).find(function (e) { return e.id === ep.evenement; });
      if (ev) {
        blocs.push(el('section', { class: 'evenement', 'aria-labelledby': 'titre-evenement' }, [
          el('p', { class: 'evenement-surtitre', text: 'Événement' }),
          el('h2', { id: 'titre-evenement', text: ev.titre }),
          el('div', { html: M.texteEvenement(ev, etat) })
        ]));
        blocs.push(el('h2', { text: 'Votre réaction' }));
        if (!ep.terminee) { blocs.push(formulaireReaction(meta, ph, ev)); } else { blocs.push(resumeDecision(ep.reaction, ep.effetReaction)); }
      }
    }
    if (ep.terminee) {
      var rang = PUB.phases.findIndex(function (p) { return p.id === meta.id; });
      var suivante = PUB.phases[rang + 1];
      blocs.push(el('p', { class: 'fin-phase', text: 'Cette phase est terminée.' }));
      if (AUTONOME && D.questions && D.questions[meta.id]) {
        blocs.push(el('div', { class: 'effet' }, [el('p', { class: 'effet-titre', text: 'Pour réfléchir' }), el('p', { text: D.questions[meta.id] })]));
      }
      blocs.push(el('p', {}, [suivante ? el('a', { class: 'bouton', href: '#/tableau', text: 'Retour au tableau de bord' }) : el('a', { class: 'bouton', href: '#/rapport', text: 'Voir le rapport de production' })]));
    }
    page(ph.titre, blocs);
  }

  /* Champs communs : groupes d'options, champs libres, justification. */
  function construireChamps(prefixe, groupes, champs, etat) {
    var noeuds = [];
    groupes.forEach(function (g) {
      var opts = g.options;
      noeuds.push(el('fieldset', { class: 'groupe' }, [el('legend', { text: g.legende })].concat(opts.map(function (o) {
        var idc = prefixe + '-' + g.id + '-' + o.id;
        return el('div', { class: 'option' }, [el('input', { type: 'radio', name: prefixe + '-' + g.id, id: idc, value: o.id }), el('label', { for: idc, text: o.libelle })]);
      }))));
    });
    (champs || []).forEach(function (c) {
      var idc = prefixe + '-champ-' + c.id;
      var idAide = c.aide ? idc + '-aide' : null;
      var input = c.type === 'zone' ? el('textarea', { id: idc, rows: '4', 'aria-describedby': idAide }) : el('input', { id: idc, type: 'text', inputmode: c.type === 'nombre' ? 'decimal' : null, 'aria-describedby': idAide });
      noeuds.push(el('div', { class: 'champ' }, [
        el('p', {}, [el('label', { for: idc, text: c.label })]),
        c.aide ? el('p', { class: 'aide', id: idAide, text: remplir(c.aide) }) : null,
        el('p', {}, [input])
      ]));
    });
    var idj = prefixe + '-justification';
    noeuds.push(el('p', { class: 'champ' }, [el('label', { for: idj, text: 'Votre justification, en deux ou trois phrases' }), el('textarea', { id: idj, rows: '3' })]));
    return noeuds;
  }
  /* Remplace les repères du scénario par les données du titre, par exemple {prixPapier}. */
  function remplir(texte) {
    var titre = PUB.titres[memoire.etat.titre];
    return texte.replace('{prixPapier}', prix(titre.prixPapier));
  }

  function lireChamps(form, prefixe, groupes, champs) {
    var res = { groupes: {}, libelles: [], champs: {}, justification: '' };
    for (var i = 0; i < groupes.length; i += 1) {
      var g = groupes[i];
      var coche = form.querySelector('input[name="' + prefixe + '-' + g.id + '"]:checked');
      if (!coche) { return { erreur: 'Répondez à la question : « ' + g.legende + ' »', focus: form.querySelector('input[name="' + prefixe + '-' + g.id + '"]') }; }
      res.groupes[g.id] = coche.value;
      res.libelles.push(g.options.find(function (o) { return o.id === coche.value; }).libelle);
    }
    for (var j = 0; j < (champs || []).length; j += 1) {
      var c = champs[j];
      var n = document.getElementById(prefixe + '-champ-' + c.id);
      var v = n.value.trim();
      if (c.requis && !v) { return { erreur: 'Remplissez le champ : « ' + c.label + ' »', focus: n }; }
      if (c.type === 'nombre' && v && !/^\d+([.,]\d{1,2})?$/.test(v)) { return { erreur: 'Saisissez un montant en euros, par exemple 14,99.', focus: n }; }
      if (c.min && v.length < c.min) { return { erreur: 'Développez votre réponse au champ « ' + c.label + ' » : quelques phrases complètes sont attendues.', focus: n }; }
      res.champs[c.id] = v;
    }
    var jn = document.getElementById(prefixe + '-justification');
    if (jn.value.trim().length < 30) { return { erreur: 'Justifiez votre choix en deux ou trois phrases.', focus: jn }; }
    res.justification = jn.value.trim();
    return res;
  }

  function sceller(form, meta, prefixe, groupes, champs, quand) {
    var erreur = form.querySelector('.erreur');
    var lu = lireChamps(form, prefixe, groupes, champs);
    if (lu.erreur) { erreur.hidden = false; erreur.textContent = lu.erreur; lu.focus.focus(); return; }
    confirmer('Sceller cette décision ?', 'Une décision scellée ne peut plus être modifiée.', 'Sceller').then(function (ok) {
      if (ok) { quand(lu); }
    });
  }

  function mesurer() {
    var etat = memoire.etat;
    var p = M.planning(etat, PUB);
    return { budget: M.budgetRestant(etat), marge: p.marge };
  }
  function effetTexte(avant, apres, alertes) {
    var morceaux = [];
    var db = apres.budget - avant.budget;
    var dm = apres.marge - avant.marge;
    morceaux.push(db === 0 ? 'Votre budget ne change pas.' : (db < 0 ? 'Vous dépensez ' + euros(-db) + '.' : 'Vous récupérez ' + euros(db) + '.'));
    morceaux.push(dm === 0 ? 'Votre marge ne change pas.' : (dm < 0 ? 'Vous perdez ' + jours(dm) + ' de marge.' : 'Vous gagnez ' + jours(dm) + ' de marge.'));
    return { texte: morceaux.join(' '), alertes: alertes || [] };
  }

  function formulaireDecision(meta, ph) {
    var etat = memoire.etat;
    var groupes = (ph.groupes || []).map(function (g) { return { id: g.id, legende: g.legende, options: M.optionsVisibles(g, etat) }; });
    var form = el('form', { class: 'carte', novalidate: true }, construireChamps('dec', groupes, ph.champs, etat).concat([
      el('p', { class: 'erreur', role: 'alert', hidden: true }),
      el('p', {}, [el('button', { type: 'submit', class: 'bouton', text: 'Sceller la décision' })])
    ]));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      sceller(form, meta, 'dec', groupes, ph.champs, function (lu) {
        var avant = mesurer();
        var alertes = [];
        groupes.forEach(function (g) {
          var o = g.options.find(function (x) { return x.id === lu.groupes[g.id]; });
          alertes = alertes.concat(M.appliquer(etat, o.effets, { phase: meta.id, libelle: o.libelle }));
        });
        if (lu.champs.prixNumerique) { etat.prixNumerique = lu.champs.prixNumerique.replace('.', ','); }
        var ep = etat.phases[meta.id];
        ep.decision = lu;
        ep.decisionScellee = true;
        ep.effetDecision = effetTexte(avant, mesurer(), alertes);
        var evt = M.choisirEvenement(ph, etat);
        ep.evenement = evt ? evt.id : null;
        etat.journal.push({ phase: meta.id, titre: meta.jour + ' : décision', choix: phrases(lu.libelles), justification: lu.justification, champs: lu.champs, alertes: alertes, effet: ep.effetDecision.texte });
        if (!evt) { terminerPhase(meta); }
        enregistrer();
        annoncer('Décision scellée. ' + ep.effetDecision.texte + (evt ? ' Un événement survient.' : ''));
        router();
      });
    });
    return form;
  }

  function formulaireReaction(meta, ph, ev) {
    var etat = memoire.etat;
    var groupes = [{ id: 'reaction', legende: 'Comment réagissez-vous ?', options: ev.reactions }];
    var champs = ph.champsReaction || [];
    var form = el('form', { class: 'carte', novalidate: true }, construireChamps('rea', groupes, champs, etat).concat([
      el('p', { class: 'erreur', role: 'alert', hidden: true }),
      el('p', {}, [el('button', { type: 'submit', class: 'bouton', text: 'Sceller la réaction' })])
    ]));
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      sceller(form, meta, 'rea', groupes, champs, function (lu) {
        var avant = mesurer();
        var r = ev.reactions.find(function (x) { return x.id === lu.groupes.reaction; });
        var alertes = M.appliquer(etat, r.effets, { phase: meta.id, libelle: ev.titre + ' : ' + r.libelle });
        var ep = etat.phases[meta.id];
        ep.reaction = lu;
        if (meta.id === 'p4') { alertes = alertes.concat(M.clorePhase4(etat, PUB)); }
        ep.effetReaction = effetTexte(avant, mesurer(), alertes);
        etat.journal.push({ phase: meta.id, titre: meta.jour + ' : ' + ev.titre, choix: phrases([r.libelle]), justification: lu.justification, champs: lu.champs, alertes: alertes, effet: ep.effetReaction.texte });
        terminerPhase(meta);
        enregistrer();
        annoncer('Réaction scellée. ' + ep.effetReaction.texte);
        router();
      });
    });
    return form;
  }

  function terminerPhase(meta) { memoire.etat.phases[meta.id].terminee = true; }

  function resumeDecision(lu, effet) {
    var noeuds = [el('ul', { class: 'choix-faits' }, lu.libelles.map(function (l) { return el('li', { text: l }); }))];
    Object.keys(lu.champs || {}).forEach(function (k) {
      var lib = { prixNumerique: 'Prix de vente au public : ', resume: 'Résumé d’accessibilité : ', plan: 'Plan d’action : ' }[k] || '';
      noeuds.push(el('p', { class: 'champ-fait' }, [el('strong', { text: lib }), lu.champs[k] + (k === 'prixNumerique' ? ' €' : '')]));
    });
    noeuds.push(el('p', { class: 'justification', text: 'Votre justification : « ' + lu.justification + ' »' }));
    if (effet) {
      noeuds.push(el('div', { class: 'effet', role: 'note' }, [el('p', { class: 'effet-titre', text: 'Ce que cette décision a changé' }), el('p', { text: effet.texte })].concat(effet.alertes.map(function (a) { return el('p', { class: 'effet-alerte', text: a }); }))));
    }
    return el('div', { class: 'decision-faite' }, noeuds);
  }

  /* ---------- Documents ---------- */

  function vueDocuments() {
    var etat = memoire.etat;
    var titre = PUB.titres[etat.titre];
    var blocs = [
      el('h2', { text: 'La maison' }), el('p', { text: PUB.presentation }),
      PUB.distribution ? el('h2', { text: 'La distribution numérique' }) : null,
      PUB.distribution ? el('p', { text: PUB.distribution }) : null,
      el('h2', { text: 'Votre titre' }),
      el('dl', { class: 'fiche' }, [
        el('dt', { text: 'Titre' }), el('dd', { text: titre.titre }),
        el('dt', { text: 'Auteur' }), el('dd', { text: titre.auteur }),
        el('dt', { text: 'Contenu' }), el('dd', { text: titre.contenu }),
        el('dt', { text: 'Point de vigilance' }), el('dd', { text: titre.vigilance }),
        el('dt', { text: 'Budget numérique' }), el('dd', { text: euros(titre.budget) }),
        el('dt', { text: 'Prix papier' }), el('dd', { text: prix(titre.prixPapier) }),
        el('dt', { text: 'BAT papier' }), el('dd', { text: M.dateLongue(titre.bat) }),
        el('dt', { text: 'Sortie' }), el('dd', { text: M.dateLongue(PUB.sortie) })
      ])
    ];
    PUB.phases.forEach(function (meta) {
      var ph = memoire.clair[meta.id];
      if (!ph) { return; }
      M.documentsVisibles(ph, etat).forEach(function (doc) {
        blocs.push(el('h2', { text: doc.titre + ' (' + meta.jour + ')' }));
        blocs.push(el('div', { class: 'document-corps', html: doc.html }));
      });
    });
    page('Documents', blocs);
  }

  /* ---------- Rapport ---------- */

  function vueRapport() {
    var etat = memoire.etat;
    var titre = PUB.titres[etat.titre];
    var p = M.planning(etat, PUB);
    var fini = PUB.phases.every(function (ph) { return etat.phases[ph.id] && etat.phases[ph.id].terminee; });
    var ind = M.indicateurs(etat, PUB);
    var blocs = [
      el('p', { class: 'chapeau', text: 'Trinôme : ' + etat.groupe + '. Titre : ' + titre.titre + ' (' + titre.genre.toLowerCase() + ').' }),
      fini ? null : el('p', { class: 'avertissement', text: 'Le projet n’est pas terminé : ce rapport reflète l’état actuel.' }),
      el('h2', { text: 'Le bilan' }),
      el('ul', { class: 'indicateurs' }, ind.map(function (i) { return el('li', { class: 'indicateur indicateur-' + i.statut }, [el('strong', { text: i.libelle + ' : ' }), i.valeur]); })),
      el('h2', { text: 'Les dépenses' }),
      tableauDepenses(etat),
      el('h2', { text: 'Le planning final' }),
      el('p', { text: 'Le BAT a été signé le ' + M.dateLongue(p.bat) + '. Le prestataire a livré le ' + M.dateLongue(p.livraison) + ', le contrôle final s’est achevé le ' + M.dateLongue(p.controle) + ', pour une échéance fixée au ' + M.dateLongue(p.echeance) + '. ' + (p.ar === 0 ? 'Aucun aller-retour de corrections n’a eu lieu.' : 'Le projet a compté ' + p.ar + ' aller' + (p.ar > 1 ? 's' : '') + '-retour' + (p.ar > 1 ? 's' : '') + ' de corrections.') }),
      el('h2', { text: 'Le journal des décisions' }),
      el('ol', { class: 'journal-complet' }, etat.journal.map(function (j) {
        return el('li', {}, [
          el('p', {}, [el('strong', { text: j.titre })]),
          el('p', { text: j.choix }),
          j.champs && j.champs.prixNumerique ? el('p', { text: 'Prix de vente au public : ' + j.champs.prixNumerique + ' €' }) : null,
          j.champs && j.champs.resume ? el('p', { text: 'Résumé d’accessibilité : « ' + j.champs.resume + ' »' }) : null,
          j.champs && j.champs.plan ? el('p', { text: 'Plan d’action : ' + j.champs.plan }) : null,
          el('p', { class: 'justification', text: 'Justification : « ' + j.justification + ' »' }),
          el('p', { class: 'effet-ligne', text: j.effet }),
          j.alertes && j.alertes.length ? el('p', { class: 'effet-alerte', text: j.alertes.join(' ') }) : null
        ]);
      })),
      el('div', { class: 'actions noprint' }, [
        el('button', { type: 'button', class: 'bouton', text: 'Imprimer le rapport', onclick: function () { window.print(); } }),
        el('button', { type: 'button', class: 'bouton', text: 'Exporter le rapport pour le formateur', onclick: exporter }),
        el('button', { type: 'button', class: 'bouton bouton-secondaire', text: 'Effacer ce projet et recommencer', onclick: function () {
          confirmer('Effacer ce projet ?', 'Toutes les décisions de ce poste seront perdues. Pensez à exporter le rapport avant.', 'Effacer').then(function (ok) {
            if (!ok) { return; }
            memoire = { etat: null, clair: {} }; enregistrer(); aller('accueil');
          });
        } })
      ])
    ];
    page('Rapport de production', blocs);
  }

  function tableauDepenses(etat) {
    var lignes = etat.depenses.map(function (d) {
      var meta = PUB.phases.find(function (p) { return p.id === d.phase; });
      return el('tr', {}, [el('td', { text: meta ? meta.jour : '' }), el('td', { text: d.libelle }), el('td', { class: 'nombre', text: euros(d.montant) })]);
    });
    var ar = M.arFactures(etat);
    if (ar > 0) { lignes.push(el('tr', {}, [el('td', { text: '' }), el('td', { text: ar + ' aller' + (ar > 1 ? 's' : '') + '-retour' + (ar > 1 ? 's' : '') + ' de corrections au-delà du devis' }), el('td', { class: 'nombre', text: euros(M.coutAllersRetours(etat)) })])); }
    lignes.push(el('tr', { class: 'total' }, [el('th', { scope: 'row', colspan: '2', text: 'Total dépensé' }), el('td', { class: 'nombre', text: euros(M.depense(etat)) })]));
    return el('table', {}, [el('caption', { text: 'Dépenses du projet, sur un budget de ' + euros(etat.budgetInitial) }), el('tr', {}, [el('th', { scope: 'col', text: 'Phase' }), el('th', { scope: 'col', text: 'Objet' }), el('th', { scope: 'col', text: 'Montant HT' })])].concat(lignes));
  }

  function exporter() {
    var etat = memoire.etat;
    var p = M.planning(etat, PUB);
    var donnees = {
      format: 'phare-rapport', version: D.version, exporte: new Date().toISOString(),
      groupe: etat.groupe, titre: etat.titre,
      budgetRestant: M.budgetRestant(etat), budgetInitial: etat.budgetInitial,
      marge: etat.margeFinale !== undefined ? etat.margeFinale : p.marge,
      indicateurs: M.indicateurs(etat, PUB), etat: etat
    };
    var blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'phare-' + etat.groupe.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json' });
    document.body.appendChild(a); a.click(); a.remove();
    annoncer('Le rapport est téléchargé.');
  }

  window.addEventListener('hashchange', router);
  router();
})();

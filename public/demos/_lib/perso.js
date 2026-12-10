// Maquettes personnalisées Axion Studio : avec « ?pour=<jeton> » dans l'adresse, la démo devient la maquette du site du prospect.
// Sans jeton (ou jeton inconnu, erreur réseau) : rien ne change, la démo fictive s'affiche normalement.
// Le contenu reçu n'est jamais inséré en HTML : uniquement textContent et attributs.
//
// Marquage dans le HTML des démos :
//   data-perso="chemin"              texte remplacé (ex. entreprise.nom, hero.titre, cta, titre_page sur <title>) ; absent : élément masqué
//   data-perso-remplacer="texte"     texte remplacé par ce texte, avec {chemin} remplacés (ex. "Pourquoi choisir {nom}")
//   data-perso-mots="w"              avec l'un des deux ci-dessus : un <span class="w"> par mot (titres animés mot à mot)
//   data-perso-ligne="line"          avec data-perso-mots : les mots sont placés dans un <span class="line">
//   data-perso-alt / data-perso-aria texte (avec {chemin}) pour l'attribut alt / aria-label
//   data-perso-tel                   lien téléphone : href et texte ; ="garder" : seul le href change, le numéro va dans
//                                    [data-perso-tel-texte="préfixe"] s'il existe (ex. data-perso-tel-texte="Appeler le ")
//   data-perso-sans-tel="texte"      texte si l'entreprise n'a pas publié de numéro ; ="masquer" : élément masqué
//                                    (ou son ancêtre [data-perso-tel-bloc]) ; sans numéro, le lien mène à #devis (ou #contact…)
//   data-perso-liste="prestations|atouts|etapes|faq|zone"  conteneur : son premier enfant [data-perso-modele] est cloné par élément
//   data-perso-champ="titre|texte|q|r|numero|numero2"      dans le modèle (sans champ : l'élément entier reçoit la chaîne)
//   data-perso-bloc                  ancêtre masqué si la liste qu'il contient est absente ou vide
//   data-perso-options="prestations" <select> : ses choix deviennent les titres des prestations (garde value="" et [data-perso-garder])
//   data-perso-masquer               masqué en mode maquette (par perso.css) ; les liens internes vers une partie masquée le sont aussi
//   data-perso-seul                  affiché seulement en mode maquette (par perso.css)
//   data-perso-si="motif"            masqué sauf si le métier ou un titre de prestation contient l'un des mots du motif
//                                    (séparés par |, sans tenir compte des majuscules) ; ex. data-perso-si="plomb|sanitaire|fuite"
// Les démos dont le script attend le contenu lisent window.axionPerso.pret (promesse toujours tenue, jamais rejetée).
(function () {
  'use strict';
  // Jeton : balise <meta name="axion-maquette"> (adresse propre /maquette/<jeton>/, servie par api/maquette-page.php),
  // sinon « ?pour=<jeton> » dans l'adresse de la démo
  var meta = document.querySelector('meta[name="axion-maquette"]');
  var m = meta && /^[0-9a-f]{24}$/.test(meta.getAttribute('content') || '') ? [null, meta.getAttribute('content')]
    : /[?&]pour=([0-9a-f]{24})(?:[&#]|$)/.exec(window.location.search);
  if (!m || !window.fetch || !window.Promise) return;

  var root = document.documentElement;
  var MASQUE_MAX = 2000; // ms : au-delà, le contenu s’affiche de toute façon (laisse le temps au serveur, sans montrer l’entreprise fictive)
  var DELAI_MAX = 4000; // ms : au-delà, abandon et démo normale
  var resoudre;
  var fini = false;
  window.axionPerso = { pret: new Promise(function (r) { resoudre = r; }) };

  root.classList.add('perso-chargement');
  var minuterieMasque = setTimeout(function () { root.classList.remove('perso-chargement'); }, MASQUE_MAX);
  var ctrl = 'AbortController' in window ? new AbortController() : null;
  var minuterieDelai = setTimeout(function () { if (ctrl) ctrl.abort(); terminer(false); }, DELAI_MAX);

  function terminer(ok) {
    if (fini) return;
    fini = true;
    clearTimeout(minuterieMasque);
    clearTimeout(minuterieDelai);
    root.classList.remove('perso-chargement');
    resoudre(ok);
    if (ok) {
      var rafraichir = function () { if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh(); };
      if (document.readyState === 'complete') setTimeout(rafraichir, 300);
      else window.addEventListener('load', function () { setTimeout(rafraichir, 300); }, { once: true });
    }
  }

  fetch('/api/maquette.php?t=' + m[1], {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal: ctrl ? ctrl.signal : undefined
  })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (fini) return;
      var c = d && d.ok === true && d.contenu;
      if (!c || typeof c !== 'object' || !c.entreprise || !txt(c.entreprise.nom)) { terminer(false); return; }
      var pret = function () {
        if (fini) return;
        try { appliquer(c); terminer(true); }
        catch (e) {
          // Page à moitié remplie : on recharge la démo normale plutôt que de la laisser incohérente.
          fini = true;
          window.location.replace(window.location.pathname + window.location.hash);
        }
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pret, { once: true });
      else pret();
    })
    .catch(function () { terminer(false); });

  /* ---------------- Outils ---------------- */
  function txt(v) { return typeof v === 'string' ? v.trim() : ''; }
  function liste(v) { return Array.isArray(v) ? v : []; }
  function toutes(sel, dans) { return Array.prototype.slice.call((dans || document).querySelectorAll(sel)); }
  function masquer(el) { el.classList.add('perso-vide'); }

  function telephone(brut) {
    var t = txt(brut);
    var chiffres = t.replace(/[^\d+]/g, '');
    var n = chiffres.replace(/\D/g, '');
    if (n.length < 9) return null;
    var href = /^0\d{9}$/.test(n) ? '+33' + n.slice(1) : (chiffres.charAt(0) === '+' ? '+' + n : n);
    var affiche = /^0\d{9}$/.test(n) ? n.replace(/(\d{2})(?=\d)/g, '$1 ').trim() : t;
    return { href: 'tel:' + href, texte: affiche.replace(/\s+/g, ' ') };
  }

  // Valeur d'un chemin (« entreprise.nom ») ou d'un raccourci ({nom}, {metier}, {metier_min}, {commune}, {departement}, {zone}, {tel}).
  function valeur(c, chemin) {
    var e = c.entreprise || {};
    var raccourcis = {
      nom: e.nom, metier: e.metier, commune: e.commune, departement: e.departement, zone: e.zone,
      tel: c._tel ? c._tel.texte : '',
      metier_min: (function (s) {
        s = txt(s);
        return s && s.charAt(1) === s.charAt(1).toLowerCase() ? s.charAt(0).toLowerCase() + s.slice(1) : s;
      })(e.metier)
    };
    var v = Object.prototype.hasOwnProperty.call(raccourcis, chemin) ? raccourcis[chemin] : chemin.split('.').reduce(function (o, k) {
      return o && typeof o === 'object' ? o[k] : undefined;
    }, c);
    if (Array.isArray(v)) return v.map(txt).filter(Boolean).join(', ');
    return txt(v);
  }

  // « Texte {chemin} » → texte, ou '' si une valeur manque.
  function gabarit(c, modele) {
    var manque = false;
    var s = modele.replace(/\{([a-z_.]+)\}/g, function (_, chemin) {
      var v = valeur(c, chemin);
      if (!v) manque = true;
      return v;
    });
    return manque ? '' : s;
  }

  // Remplit un élément : texte simple, ou un <span class="w"> par mot si data-perso-mots.
  function ecrire(el, texte) {
    var classeMot = el.getAttribute('data-perso-mots');
    if (!classeMot) { el.textContent = texte; return; }
    el.textContent = '';
    var parent = el;
    var classeLigne = el.getAttribute('data-perso-ligne');
    if (classeLigne) {
      parent = document.createElement('span');
      parent.className = classeLigne;
      el.appendChild(parent);
    }
    texte.split(/[ \t\r\n]+/).filter(Boolean).forEach(function (mot, i) {
      if (i) parent.appendChild(document.createTextNode(' '));
      var s = document.createElement('span');
      s.className = classeMot;
      s.textContent = mot;
      parent.appendChild(s);
    });
  }

  // Un clone par élément de liste : les id du modèle reçoivent un suffixe, et les références internes suivent.
  function cloner(modele, i) {
    var clone = modele.cloneNode(true);
    var ids = {};
    [clone].concat(toutes('[id]', clone)).forEach(function (el) {
      if (!el.id) return;
      ids[el.id] = el.id + '-p' + (i + 1);
      el.id = ids[el.id];
    });
    [clone].concat(toutes('*', clone)).forEach(function (el) {
      ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for', 'href'].forEach(function (a) {
        var v = el.getAttribute(a);
        if (!v) return;
        var nv = a === 'href'
          ? (v.charAt(0) === '#' && ids[v.slice(1)] ? '#' + ids[v.slice(1)] : v)
          : v.split(/\s+/).map(function (id) { return ids[id] || id; }).join(' ');
        if (nv !== v) el.setAttribute(a, nv);
      });
    });
    return clone;
  }

  function remplirListe(c, conteneur) {
    var nom = conteneur.getAttribute('data-perso-liste');
    var items = liste(nom === 'zone' ? (c.entreprise || {}).zone : c[nom]).filter(function (it) {
      return typeof it === 'string' ? txt(it) : it && typeof it === 'object';
    });
    var modele = null;
    for (var k = 0; k < conteneur.children.length; k++) {
      if (conteneur.children[k].hasAttribute('data-perso-modele')) { modele = conteneur.children[k]; break; }
    }
    if (!items.length || !modele) {
      masquer(conteneur.closest('[data-perso-bloc]') || conteneur);
      return;
    }
    var clones = items.map(function (it, i) {
      var clone = cloner(modele, i);
      clone.removeAttribute('data-perso-modele');
      var champs = toutes('[data-perso-champ]', clone);
      if (clone.hasAttribute('data-perso-champ')) champs.unshift(clone);
      if (typeof it === 'string') {
        ecrire(champs[0] || clone, txt(it));
        return clone;
      }
      champs.forEach(function (el) {
        var champ = el.getAttribute('data-perso-champ');
        var v = champ === 'numero' ? String(i + 1)
          : champ === 'numero2' ? (i < 9 ? '0' : '') + (i + 1)
          : txt(it[champ]);
        if (v) ecrire(el, v);
        else masquer(el);
      });
      return clone;
    });
    while (conteneur.firstChild) conteneur.removeChild(conteneur.firstChild);
    clones.forEach(function (cl, i) {
      if (i) conteneur.appendChild(document.createTextNode('\n'));
      conteneur.appendChild(cl);
    });
  }

  /* ---------------- Remplissage ---------------- */
  function appliquer(c) {
    var e = c.entreprise;
    var nom = txt(e.nom);
    c._tel = telephone(e.telephone);
    root.classList.add('perso');

    // Listes d'abord (leurs modèles peuvent contenir d'autres marques)
    toutes('[data-perso-liste]').forEach(function (el) { remplirListe(c, el); });

    toutes('[data-perso]').forEach(function (el) {
      var v = valeur(c, el.getAttribute('data-perso'));
      if (el.tagName === 'TITLE') {
        document.title = v || nom + (txt(e.metier) ? ' · ' + txt(e.metier) : '') + (txt(e.commune) ? ' à ' + txt(e.commune) : '');
        return;
      }
      if (v) ecrire(el, v);
      else masquer(el);
    });

    toutes('[data-perso-remplacer]').forEach(function (el) {
      var v = gabarit(c, el.getAttribute('data-perso-remplacer'));
      if (v) ecrire(el, v);
      else masquer(el);
    });

    // Blocs propres à un métier (ex. conseils en cas de fuite) : seulement si le prospect fait ce métier
    var activite = [txt(e.metier)].concat((Array.isArray(c.prestations) ? c.prestations : []).map(function (p) {
      return p && typeof p === 'object' ? txt(p.titre) : '';
    })).join(' ').toLowerCase();
    toutes('[data-perso-si]').forEach(function (el) {
      var mots = el.getAttribute('data-perso-si').toLowerCase().split('|').filter(Boolean);
      if (!mots.some(function (m) { return activite.indexOf(m) !== -1; })) masquer(el);
    });

    toutes('[data-perso-alt]').forEach(function (el) { el.setAttribute('alt', gabarit(c, el.getAttribute('data-perso-alt'))); });
    toutes('[data-perso-aria]').forEach(function (el) {
      var v = gabarit(c, el.getAttribute('data-perso-aria'));
      if (v) el.setAttribute('aria-label', v);
      else el.removeAttribute('aria-label');
    });

    // Téléphones
    var ancreContact = ['devis', 'contact', 'reservation', 'reserver', 'rendez-vous'].filter(function (id) {
      return document.getElementById(id);
    })[0];
    toutes('[data-perso-tel]').forEach(function (el) {
      var garder = el.getAttribute('data-perso-tel') === 'garder';
      var cible = el.querySelector('[data-perso-tel-texte]');
      var sans = el.getAttribute('data-perso-sans-tel');
      if (c._tel) {
        if (el.tagName === 'A') el.setAttribute('href', c._tel.href);
        if (cible) cible.textContent = (cible.getAttribute('data-perso-tel-texte') || '') + c._tel.texte;
        else if (!garder) el.textContent = c._tel.texte;
        if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', 'Appeler le ' + c._tel.texte);
        return;
      }
      if (sans === 'masquer') { masquer(el.closest('[data-perso-tel-bloc]') || el); return; }
      if (el.tagName === 'A') el.setAttribute('href', ancreContact ? '#' + ancreContact : '#');
      el.removeAttribute('aria-label');
      if (sans) el.textContent = sans;
      else if (cible) cible.textContent = 'votre numéro';
      else if (!garder) el.textContent = 'Votre numéro';
    });

    // Choix du formulaire de devis
    var titres = liste(c.prestations).map(function (p) { return p && txt(p.titre); }).filter(Boolean);
    if (titres.length) {
      toutes('select[data-perso-options]').forEach(function (sel) {
        var gardes = toutes('option', sel).filter(function (o) {
          return o.hasAttribute('data-perso-garder') || o.getAttribute('value') === '';
        });
        var vide = gardes.filter(function (o) { return o.getAttribute('value') === ''; });
        var autres = gardes.filter(function (o) { return o.getAttribute('value') !== ''; });
        while (sel.firstChild) sel.removeChild(sel.firstChild);
        vide.forEach(function (o) { sel.appendChild(o); });
        titres.forEach(function (t) { var o = document.createElement('option'); o.textContent = t; sel.appendChild(o); });
        autres.forEach(function (o) { sel.appendChild(o); });
        sel.selectedIndex = 0; // sinon la dernière option remise resterait choisie
      });
    }

    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', valeur(c, 'hero.texte') || nom);

    // Bandeau « Démo · entreprise fictive » et bouton de fin de démo
    toutes('.demo-flag > span:first-child, .demo-badge > span:first-child').forEach(function (el) {
      el.textContent = 'Maquette préparée pour ' + nom + ' par Axion Studio · non publiée';
    });
    toutes('.demo-flag > a, .demo-badge > a, .fin-demo').forEach(function (a) {
      a.textContent = 'Découvrir Axion Studio';
      a.setAttribute('href', '/');
    });

    // Liens internes vers une partie masquée : masqués aussi (avec leur <li> s'ils en sont le seul contenu)
    toutes('a[href^="#"]').forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      var cible = id && document.getElementById(id);
      if (!cible || !cible.closest('.perso-vide, [data-perso-masquer]')) return;
      var li = a.parentElement;
      masquer(li && li.tagName === 'LI' && li.children.length === 1 && li.textContent.trim() === a.textContent.trim() ? li : a);
    });

    document.body.appendChild(encart(nom));
  }

  // Encart de contact d'Arthur, en bas de page
  function encart(nom) {
    var el = function (tag, classe, texte) {
      var n = document.createElement(tag);
      if (classe) n.className = classe;
      if (texte) n.textContent = texte;
      return n;
    };
    var aside = el('aside', 'perso-contact');
    aside.setAttribute('aria-label', 'Contact Axion Studio');
    var interieur = el('div', 'perso-contact__in');
    interieur.appendChild(el('p', 'perso-contact__titre', 'Cette maquette vous plaît ?'));
    var p = el('p', 'perso-contact__ligne');
    p.appendChild(el('span', '', 'Arthur Champagne-Forterre · Axion Studio'));
    p.appendChild(document.createTextNode(' · '));
    var tel = el('a', '', '06 48 61 23 50');
    tel.href = 'tel:+33648612350';
    p.appendChild(tel);
    p.appendChild(document.createTextNode(' · '));
    var mail = el('a', '', 'arthur.champagne@axionstudio.fr');
    mail.href = 'mailto:arthur.champagne@axionstudio.fr?subject=' + encodeURIComponent('Ma maquette ' + nom);
    p.appendChild(mail);
    interieur.appendChild(p);
    aside.appendChild(interieur);
    return aside;
  }
})();

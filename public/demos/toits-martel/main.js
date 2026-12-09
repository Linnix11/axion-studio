// Toits Martel : démo Axion Studio. En-tête, menu mobile, apparitions discrètes, formulaire qui n'envoie rien.
// Maquette personnalisée (?pour=…) : on attend que perso.js ait rempli la page avant de démarrer.
(function (demarrer) { if (window.axionPerso) window.axionPerso.pret.then(demarrer); else demarrer(); })(function () {
  'use strict';

  var html = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var top = document.querySelector('.top');
  var ecoute = function (mq, f) { if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); };

  // Hauteur réelle de l'en-tête (bandeau compris) : sert aux ancres et au menu mobile
  var majEntete = function () { if (top) html.style.setProperty('--entete', top.offsetHeight + 'px'); };
  majEntete();
  window.addEventListener('resize', majEntete);
  if (top && 'ResizeObserver' in window) new ResizeObserver(majEntete).observe(top);

  // Apparition discrète au défilement : le contenu reste visible si l'animation n'est pas possible
  var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !reduce && !document.hidden && items.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in');
      else io.observe(el);
    });
    html.classList.add('anim');
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { io.disconnect(); items.forEach(function (el) { el.classList.add('is-in'); }); }
    });
  }

  // Menu mobile
  var menuBtn = document.querySelector('.top__menu');
  var nav = document.getElementById('menu');
  if (top && menuBtn && nav) {
    var estOuvert = function () { return top.classList.contains('is-open'); };
    var ouvrir = function (o, rendreFocus) {
      top.classList.toggle('is-open', o);
      menuBtn.setAttribute('aria-expanded', o ? 'true' : 'false');
      html.classList.toggle('menu-ouvert', o);
      if (o) { var premier = nav.querySelector('a'); if (premier) premier.focus(); }
      else if (rendreFocus) menuBtn.focus();
    };
    menuBtn.addEventListener('click', function () { ouvrir(!estOuvert()); });
    nav.addEventListener('click', function (ev) { if (ev.target.closest('a') && estOuvert()) ouvrir(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && estOuvert()) ouvrir(false, true); });
    document.addEventListener('click', function (ev) { if (estOuvert() && !top.contains(ev.target)) ouvrir(false); });
    top.addEventListener('focusout', function (ev) { if (estOuvert() && ev.relatedTarget && !top.contains(ev.relatedTarget)) ouvrir(false); });
    var large = window.matchMedia('(min-width: 1001px)');
    ecoute(large, function () { if (large.matches && estOuvert()) ouvrir(false); });
  }

  // Lien du menu de la section en cours
  var liens = Array.prototype.slice.call(document.querySelectorAll('.top__nav a[href^="#"]:not(.btn)'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  var courant;
  var majActif = function () {
    var limite = (top ? top.offsetHeight : 0) + 120, id = null;
    sections.forEach(function (s) { if (s.getBoundingClientRect().top <= limite) id = s.id; });
    if (id === courant) return;
    courant = id;
    liens.forEach(function (a) {
      var actif = a.getAttribute('href') === '#' + id;
      a.classList.toggle('is-actif', actif);
      if (actif) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  };
  var attente = false;
  window.addEventListener('scroll', function () {
    if (attente) return;
    attente = true;
    window.requestAnimationFrame(function () { attente = false; majActif(); });
  }, { passive: true });
  majActif();

  // Lien « Signaler une urgence » : coche « oui »
  var urgentLink = document.querySelector('[data-urgent]');
  var urgentOui = document.getElementById('f-urgent-oui');
  if (urgentLink && urgentOui) {
    urgentLink.addEventListener('click', function () {
      urgentOui.checked = true;
      urgentOui.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  // Zone de dépôt des photos : affiche les fichiers choisis
  document.querySelectorAll('.depot input[type="file"]').forEach(function (input) {
    var liste = input.parentNode.querySelector('.depot__liste');
    input.addEventListener('change', function () {
      var noms = Array.prototype.map.call(input.files, function (f) { return f.name; });
      liste.textContent = noms.length ? (noms.length > 1 ? noms.length + ' photos : ' : '1 photo : ') + noms.join(', ') : '';
    });
    if (input.form) input.form.addEventListener('reset', function () { liste.textContent = ''; });
  });

  // Formulaire de démonstration : contrôle à la sortie du champ, rien n'est envoyé
  var form = document.getElementById('form-devis');
  if (!form) return;
  var resume = document.getElementById('form-erreur');
  var statut = document.getElementById('form-ok');
  var modele = document.getElementById('form-ok-modele');
  var bouton = form.querySelector('[type="submit"]');
  var MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  var unites = function () {
    var liste = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      var u = null;
      if (el.type === 'radio' || el.type === 'checkbox') {
        var fs = el.closest('fieldset');
        if (fs && (el.required || fs.hasAttribute('data-min-un'))) u = fs;
      } else if (el.willValidate && el.type !== 'file' && el.type !== 'submit') u = el;
      if (u && liste.indexOf(u) === -1) liste.push(u);
    });
    return liste;
  };
  var uniteDe = function (el) {
    var l = unites();
    for (var i = 0; i < l.length; i++) if (l[i] === el || (l[i].tagName === 'FIELDSET' && l[i].contains(el))) return l[i];
    return null;
  };
  var controles = function (u) { return u.tagName === 'FIELDSET' ? Array.prototype.slice.call(u.querySelectorAll('input')) : [u]; };
  var erreurDe = function (u) {
    if (u.tagName === 'FIELDSET') return u.querySelector('input:checked') ? '' : u.getAttribute('data-erreur');
    var v = u.value.trim();
    var format = u.getAttribute('data-erreur-format') || u.getAttribute('data-erreur') || 'Vérifiez ce champ.';
    if (u.validity && u.validity.badInput) return format;
    if (!v) return u.required ? (u.getAttribute('data-erreur') || 'Ce champ est obligatoire.') : '';
    if (u.hasAttribute('data-tel')) { var n = v.replace(/\D/g, '').length; return n >= 10 && n <= 12 ? '' : format; }
    if (u.type === 'email' && !MAIL.test(v)) return format;
    return u.checkValidity() ? '' : format;
  };
  var afficher = function (u, msg) {
    var id = (u.id || controles(u)[0].name) + '-erreur';
    var p = document.getElementById(id);
    if (msg) {
      if (!p) {
        p = document.createElement('p');
        p.className = 'champ__erreur';
        p.id = id;
        if (u.tagName === 'FIELDSET') u.appendChild(p); else u.insertAdjacentElement('afterend', p);
      }
      p.textContent = msg;
    } else if (p) p.parentNode.removeChild(p);
    controles(u).forEach(function (c) {
      var ids = (c.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== id; });
      if (msg) { ids.unshift(id); c.setAttribute('aria-invalid', 'true'); } else c.removeAttribute('aria-invalid');
      if (ids.length) c.setAttribute('aria-describedby', ids.join(' ')); else c.removeAttribute('aria-describedby');
    });
    var champ = u.closest('.champ');
    if (champ) champ.classList.toggle('champ--erreur', !!msg);
  };
  var verifier = function (u) { var m = erreurDe(u); afficher(u, m); return m; };

  form.addEventListener('focusout', function (ev) {
    var el = ev.target;
    if (el.type === 'radio' || el.type === 'checkbox' || el.type === 'submit' || el.type === 'file') return;
    var u = uniteDe(el);
    if (u && (el.value.trim() !== '' || el.getAttribute('aria-invalid') === 'true')) verifier(u);
  });
  form.addEventListener('change', function (ev) {
    var u = uniteDe(ev.target);
    if (u && (u.tagName === 'FIELDSET' || u.tagName === 'SELECT')) verifier(u);
  });
  form.addEventListener('input', function (ev) {
    var el = ev.target;
    if (el.getAttribute('aria-invalid') !== 'true') return;
    var u = uniteDe(el);
    if (u && !erreurDe(u)) afficher(u, '');
  });

  var envoi = false;
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (envoi) return;
    var premiere = null, n = 0;
    unites().forEach(function (u) { if (verifier(u)) { n++; if (!premiere) premiere = u; } });
    statut.textContent = '';
    if (premiere) {
      resume.textContent = n > 1 ? n + ' champs sont à corriger : le message en rouge sous chacun indique quoi faire.' : 'Un champ est à corriger : le message en rouge indique quoi faire.';
      resume.hidden = false;
      controles(premiere)[0].focus();
      return;
    }
    resume.hidden = true;
    envoi = true;
    var libelle = bouton.textContent;
    bouton.disabled = true;
    bouton.textContent = 'Envoi…';
    window.setTimeout(function () {
      envoi = false;
      bouton.disabled = false;
      bouton.textContent = libelle;
      form.reset();
      var merci = modele.content.cloneNode(true);
      // Maquette personnalisée : pas de délai de rappel ni de numéro de l'entreprise fictive
      if (html.classList.contains('perso')) { var p2 = merci.querySelectorAll('p')[1]; if (p2) p2.parentNode.removeChild(p2); }
      statut.appendChild(merci);
      statut.focus();
    }, 600);
  });
});

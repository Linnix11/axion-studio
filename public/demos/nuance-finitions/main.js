(function () {
  'use strict';

  // Apparition discrète au défilement
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });

    // Bouton fixe masqué quand le formulaire est à l'écran
    var cta = document.querySelector('.cta-mobile');
    var devis = document.getElementById('devis');
    if (cta && devis) {
      new IntersectionObserver(function (entries) {
        cta.classList.toggle('is-hidden', entries[0].isIntersecting);
      }).observe(devis);
    }
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  // Menu mobile
  var top = document.querySelector('.top');
  var menuBtn = document.querySelector('.top__menu');
  var nav = document.getElementById('menu');
  if (top && menuBtn && nav) {
    var fermer = function () { top.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); };
    menuBtn.addEventListener('click', function () {
      var ouvert = menuBtn.getAttribute('aria-expanded') === 'true';
      top.classList.toggle('is-open', !ouvert);
      menuBtn.setAttribute('aria-expanded', ouvert ? 'false' : 'true');
    });
    nav.addEventListener('click', function (ev) { if (ev.target.closest('a')) fermer(); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && top.classList.contains('is-open')) { fermer(); menuBtn.focus(); }
    });
  }

  // Essai de teinte sur le dessin du séjour
  var choix = document.getElementById('choix');
  var piece = document.getElementById('piece');
  if (choix && piece) {
    choix.hidden = false;
    choix.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-teinte]');
      if (!b) return;
      piece.style.setProperty('--mur', b.getAttribute('data-teinte'));
      choix.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    });
  }

  // Formulaire de démonstration : rien n'est envoyé
  var form = document.getElementById('form-devis');
  var erreur = document.getElementById('form-erreur');
  var ok = document.getElementById('form-ok');
  var pieces = document.getElementById('f-pieces');
  if (!form) return;

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var invalides = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.willValidate || el.type === 'checkbox') return;
      var bad = !el.checkValidity();
      if (el.type !== 'radio') el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad) invalides.push(el);
    });
    var aucunePiece = !form.querySelector('input[name="pieces"]:checked');
    pieces.setAttribute('aria-invalid', aucunePiece ? 'true' : 'false');
    if (aucunePiece) invalides.push(pieces.querySelector('input'));
    invalides.sort(function (a, b) { return a.compareDocumentPosition(b) & 4 ? -1 : 1; });
    var manquants = [];
    invalides.forEach(function (el) {
      var nom = el.type === 'checkbox' ? 'au moins une pièce'
        : el.type === 'radio' ? 'logement occupé ou vide'
        : (el.labels && el.labels[0] ? el.labels[0].firstChild.textContent.trim().toLowerCase() : el.name);
      if (manquants.indexOf(nom) === -1) manquants.push(nom);
    });
    if (invalides.length) {
      ok.hidden = true;
      erreur.textContent = 'Merci de compléter : ' + manquants.join(', ') + '.';
      erreur.hidden = false;
      invalides[0].focus();
      return;
    }
    erreur.hidden = true;
    ok.hidden = false;
    ok.focus();
    form.reset();
  });
})();

// Toits Martel : démo Axion Studio. Apparitions discrètes, menu mobile, formulaire qui n'envoie rien.
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Apparition discrète au défilement
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  // Menu mobile
  var top = document.querySelector('.top');
  var menuBtn = document.querySelector('.top__menu');
  if (top && menuBtn) {
    var setMenu = function (open) {
      top.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    menuBtn.addEventListener('click', function () { setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'); });
    document.getElementById('menu').addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && top.classList.contains('is-open')) { setMenu(false); menuBtn.focus(); }
    });
  }

  // Lien « Signaler une urgence » : coche « oui »
  var urgentLink = document.querySelector('[data-urgent]');
  var urgentOui = document.getElementById('f-urgent-oui');
  if (urgentLink && urgentOui) {
    urgentLink.addEventListener('click', function () { urgentOui.checked = true; });
  }

  // Zone de dépôt des photos : affiche les fichiers choisis
  document.querySelectorAll('.depot input[type="file"]').forEach(function (input) {
    var liste = input.parentNode.querySelector('.depot__liste');
    input.addEventListener('change', function () {
      var noms = Array.prototype.map.call(input.files, function (f) { return f.name; });
      liste.textContent = noms.length ? (noms.length > 1 ? noms.length + ' photos : ' : '1 photo : ') + noms.join(', ') : '';
    });
  });

  // Formulaire de devis : vérifie, puis n'envoie rien
  var form = document.getElementById('form-devis');
  var erreur = document.getElementById('form-erreur');
  var ok = document.getElementById('form-ok');
  if (!form) return;

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var invalides = [];
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.willValidate) return;
      var bad = !el.checkValidity();
      if (el.type !== 'radio') el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad) invalides.push(el);
    });
    if (invalides.length) {
      ok.hidden = true;
      erreur.textContent = 'Merci de compléter les champs obligatoires (le code postal compte 5 chiffres).';
      erreur.hidden = false;
      invalides[0].focus();
      return;
    }
    erreur.hidden = true;
    ok.hidden = false;
    ok.focus();
  });
})();

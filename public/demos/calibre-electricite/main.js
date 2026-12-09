// Calibre Électricité : démo Axion Studio. Apparitions discrètes, menu mobile, formulaire qui n'envoie rien.
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Apparitions au défilement
  var items = document.querySelectorAll('.reveal');
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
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

  // Zone de dépôt des photos : affiche les fichiers choisis
  document.querySelectorAll('.depot input[type="file"]').forEach(function (input) {
    var liste = input.parentNode.querySelector('.depot__liste');
    input.addEventListener('change', function () {
      var noms = Array.prototype.map.call(input.files, function (f) { return f.name; });
      liste.textContent = noms.length ? (noms.length > 1 ? noms.length + ' photos : ' : '1 photo : ') + noms.join(', ') : '';
    });
  });

  // Formulaire de devis : vérifie, puis n'envoie rien
  var form = document.getElementById('devis-form');
  if (!form) return;
  var statut = form.querySelector('.statut');
  var btn = form.querySelector('button[type="submit"]');
  btn.disabled = false;

  var checks = [
    ['f-type', 'e-type', function (v) { return v ? '' : 'Choisissez un type de travaux.'; }],
    ['f-cp', 'e-cp', function (v) { return /^\d{5}$/.test(v) ? '' : 'Indiquez un code postal à 5 chiffres.'; }],
    ['f-desc', 'e-desc', function (v) { return v.length >= 10 ? '' : 'Décrivez vos travaux en quelques mots.'; }],
    ['f-nom', 'e-nom', function (v) { return v ? '' : 'Indiquez votre nom.'; }],
    ['f-mail', 'e-mail', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Indiquez une adresse e-mail valide.'; }]
  ];

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var first = null;
    checks.forEach(function (c) {
      var input = document.getElementById(c[0]);
      var msg = c[2](input.value.trim());
      document.getElementById(c[1]).textContent = msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg && !first) first = input;
    });
    var radio = form.querySelector('input[name="logement"]');
    var logementOk = !!form.querySelector('input[name="logement"]:checked');
    document.getElementById('e-logement').textContent = logementOk ? '' : 'Précisez le type de logement.';
    if (!logementOk && !first) first = radio;

    if (first) { statut.innerHTML = ''; first.focus(); return; }

    statut.innerHTML = '<strong>Merci, votre demande est bien prise en compte.</strong>' +
      '<p>Nous vous rappelons sous 24&nbsp;h ouvrées pour convenir d’une visite. Pour une panne urgente, appelez le 06&nbsp;39&nbsp;98&nbsp;21&nbsp;10.</p>' +
      '<p class="demo-sent">Démo&nbsp;: rien n’a été envoyé.</p>';
  });
})();

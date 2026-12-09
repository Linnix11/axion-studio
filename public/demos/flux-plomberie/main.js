// Flux Plomberie : démo Axion Studio. Apparitions discrètes, menu mobile, formulaire qui n'envoie rien.
(function () {
  'use strict';
  var root = document.documentElement;

  // Apparition discrète au défilement (rien si mouvement réduit)
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('js-anim');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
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

  var form = document.getElementById('form');
  if (!form) return;
  var erreur = document.getElementById('erreur');
  var ok = document.getElementById('ok');

  // Les liens « Devis » ou « Laisser une demande » présélectionnent le type de demande
  document.querySelectorAll('a[data-mode]').forEach(function (a) {
    a.addEventListener('click', function () {
      var r = form.querySelector('input[name="mode"][value="' + a.dataset.mode + '"]');
      if (r) r.checked = true;
    });
  });

  form.addEventListener('input', function (e) {
    if (e.target.getAttribute('aria-invalid')) e.target.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var premier = null;
    var noms = [];
    form.querySelectorAll('input, select, textarea').forEach(function (c) {
      if (c.willValidate && !c.checkValidity()) {
        c.setAttribute('aria-invalid', 'true');
        if (!premier) premier = c;
        var label = form.querySelector('label[for="' + c.id + '"]');
        if (label) noms.push('« ' + label.textContent.replace(' *', '') + ' »');
      } else {
        c.removeAttribute('aria-invalid');
      }
    });
    if (premier) {
      erreur.textContent = (noms.length > 1 ? 'Vérifiez les champs ' : 'Vérifiez le champ ') + noms.join(', ') + '.';
      erreur.hidden = false;
      ok.hidden = true;
      premier.focus();
      return;
    }
    erreur.hidden = true;
    ok.hidden = false;
    ok.focus();
  });
})();

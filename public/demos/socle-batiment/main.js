(function () {
  'use strict';
  var items = document.querySelectorAll('.reveal, .frise');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });

    // Cache le bouton fixe quand le formulaire est à l'écran.
    var cta = document.querySelector('.barre-mobile');
    var projet = document.getElementById('projet');
    if (cta && projet) {
      new IntersectionObserver(function (entries) {
        cta.classList.toggle('is-hidden', entries[0].isIntersecting);
      }).observe(projet);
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

  // Formulaire : rien n'est envoyé sur le réseau.
  var form = document.getElementById('form-projet');
  var done = document.getElementById('form-done');
  var erreur = document.getElementById('form-erreur');
  if (form && done && erreur) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var premier = null;
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.willValidate) return;
        var bad = !el.checkValidity();
        el.setAttribute('aria-invalid', bad ? 'true' : 'false');
        if (bad && !premier) premier = el;
      });
      if (premier) {
        done.hidden = true;
        erreur.textContent = 'Merci de compléter les champs obligatoires (type de travaux, code postal à 5 chiffres, description, nom et e-mail valide).';
        erreur.hidden = false;
        premier.focus();
        return;
      }
      erreur.hidden = true;
      done.hidden = false;
      done.focus();
      form.reset();
    });
  }
})();

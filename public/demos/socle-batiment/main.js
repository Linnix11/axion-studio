// Socle Bâtiment : démo Axion Studio. Apparitions discrètes, menu mobile, formulaire qui n'envoie rien.
// Maquette personnalisée (?pour=…) : on attend que perso.js ait rempli la page avant de démarrer.
(function (demarrer) { if (window.axionPerso) window.axionPerso.pret.then(demarrer); else demarrer(); })(function () {
  'use strict';
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var top = document.querySelector('.top');

  // Hauteur de l'en-tête : sert au décalage des ancres (scroll-padding-top)
  var majEntete = function () { if (top) root.style.setProperty('--entete', top.offsetHeight + 'px'); };
  majEntete();
  window.addEventListener('resize', majEntete);

  // Apparitions : seuls les éléments sous l'écran sont cachés, et seulement si on peut les animer
  if (!reduce && !document.hidden && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.remove('reveal--attente'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal, .frise').forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.classList.add('reveal--attente');
      io.observe(el);
    });
  }

  // Barre d'action mobile : masquée quand le formulaire est à l'écran
  var cta = document.querySelector('.barre-mobile');
  var projet = document.getElementById('projet');
  if (cta && projet && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      cta.classList.toggle('is-hidden', entries[0].isIntersecting);
    }).observe(projet);
  }

  // Lien de la section en cours mis en évidence dans le menu
  var nav = document.getElementById('menu');
  if (nav) {
    var sections = [];
    nav.querySelectorAll('a[href^="#"]:not(.btn)').forEach(function (a) {
      var s = document.getElementById(a.getAttribute('href').slice(1));
      if (s) sections.push({ s: s, a: a });
    });
    var majActif = function () {
      var ligne = window.innerHeight * 0.35;
      sections.forEach(function (o) {
        var r = o.s.getBoundingClientRect();
        if (r.top <= ligne && r.bottom > ligne) o.a.setAttribute('aria-current', 'true');
        else o.a.removeAttribute('aria-current');
      });
    };
    var prevu = null;
    window.addEventListener('scroll', function () { if (!prevu) prevu = setTimeout(function () { prevu = null; majActif(); }, 100); }, { passive: true });
    majActif();
  }

  // Menu mobile
  var menuBtn = document.querySelector('.top__menu');
  if (top && menuBtn && nav) {
    var ouvert = function () { return menuBtn.getAttribute('aria-expanded') === 'true'; };
    var setMenu = function (open, rendreFocus) {
      top.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      root.classList.toggle('menu-ouvert', open);
      if (open) { var premier = nav.querySelector('a'); if (premier) premier.focus(); }
      else if (rendreFocus) menuBtn.focus();
    };
    menuBtn.addEventListener('click', function () { setMenu(!ouvert()); });
    nav.addEventListener('click', function (e) { if (ouvert() && e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ouvert()) setMenu(false, true); });
    document.addEventListener('click', function (e) { if (ouvert() && !top.contains(e.target)) setMenu(false); });
    window.addEventListener('resize', function () { if (ouvert() && window.innerWidth > 1080) setMenu(false); });
  }

  // Formulaire : vérifie à la sortie de chaque champ et à l'envoi, puis n'envoie rien
  var form = document.getElementById('form-projet');
  var done = document.getElementById('form-done');
  if (!form || !done) return;
  var btn = form.querySelector('button[type="submit"]');
  var btnTexte = btn.textContent;

  var regles = {
    'f-type': function (v) { return v ? '' : 'Aucun type de travaux choisi : sélectionnez-en un dans la liste (ou « Autre »).'; },
    'f-surface': function (v) {
      if (!v) return '';
      var n = Number(v.replace(',', '.'));
      return n >= 1 && n <= 5000 ? '' : 'Surface non comprise : indiquez un nombre de m² entre 1 et 5 000, ou laissez vide.';
    },
    'f-cp': function (v) {
      if (!v) return 'Code postal manquant : saisissez les 5 chiffres du chantier, par exemple 95330.';
      return /^\d{5}$/.test(v) ? '' : 'Code postal incomplet : il faut exactement 5 chiffres, par exemple 95330.';
    },
    'f-desc': function (v) { return v.length >= 10 ? '' : 'Description trop courte : décrivez votre projet en une phrase au moins (10 caractères).'; },
    'f-nom': function (v) { return v ? '' : 'Nom manquant : indiquez votre nom pour que nous puissions vous rappeler.'; },
    'f-mail': function (v) {
      if (!v) return 'E-mail manquant : indiquez une adresse, par exemple prenom.nom@exemple.fr.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Adresse e-mail incomplète : vérifiez le @ et le point, par exemple prenom.nom@exemple.fr.';
    },
    'f-tel': function (v) {
      if (!v) return '';
      return v.replace(/\D/g, '').length >= 10 ? '' : 'Numéro incomplet : saisissez 10 chiffres, par exemple 06 12 34 56 78, ou laissez vide.';
    }
  };
  var ids = Object.keys(regles);
  var valeur = function (input) {
    // Un nombre mal saisi donne une valeur vide : on le signale quand même
    if (input.type === 'number' && input.validity && input.validity.badInput) return 'x';
    return input.value.trim();
  };
  var verifier = function (input) {
    var msg = regles[input.id](valeur(input));
    document.getElementById(input.getAttribute('aria-describedby').split(' ').pop()).textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  };
  ids.forEach(function (id) {
    var input = document.getElementById(id);
    input.addEventListener('blur', function () { if (valeur(input) || input.getAttribute('aria-invalid') === 'true') verifier(input); });
    input.addEventListener('input', function () { if (input.getAttribute('aria-invalid') === 'true' && !regles[id](valeur(input))) verifier(input); });
    if (input.tagName === 'SELECT') input.addEventListener('change', function () { verifier(input); });
  });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var premier = null;
    ids.forEach(function (id) {
      var input = document.getElementById(id);
      if (!verifier(input) && !premier) premier = input;
    });
    if (premier) { done.innerHTML = ''; premier.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Envoi…';
    setTimeout(function () {
      btn.disabled = false;
      btn.textContent = btnTexte;
      form.reset();
      form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
      done.innerHTML = '<p><strong>Merci, votre projet est bien arrivé.</strong>' +
        (root.classList.contains('perso') ? '' : ' Rodolphe Vasquel vous rappelle sous 24&nbsp;h ouvrées pour convenir d’une visite.') + '</p>' +
        '<p class="form__demo">Démonstration&nbsp;: rien n’a été envoyé, aucune donnée n’a quitté votre appareil.</p>';
    }, 600);
  });
});

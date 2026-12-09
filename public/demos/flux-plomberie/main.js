// Flux Plomberie : démo Axion Studio. Apparitions discrètes, menu mobile, formulaire qui n'envoie rien.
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
    document.querySelectorAll('.reveal').forEach(function (el) {
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.classList.add('reveal--attente');
      io.observe(el);
    });
  }

  // Lien de la section en cours mis en évidence dans le menu
  var nav = document.getElementById('menu');
  if (nav) {
    var sections = [];
    nav.querySelectorAll('a[href^="#"]:not(.top__cta)').forEach(function (a) {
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
    window.addEventListener('resize', function () { if (ouvert() && window.innerWidth > 1000) setMenu(false); });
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
  var ok = document.getElementById('ok');
  var btn = form.querySelector('button[type="submit"]');
  var btnTexte = btn.textContent;

  // Les liens « Devis » ou « Laisser une demande » présélectionnent le type de demande
  document.querySelectorAll('a[data-mode]').forEach(function (a) {
    a.addEventListener('click', function () {
      var r = form.querySelector('input[name="mode"][value="' + a.dataset.mode + '"]');
      if (r) r.checked = true;
    });
  });

  // Vérifie à la sortie de chaque champ et à l'envoi, puis n'envoie rien
  var regles = {
    'type': function (v) { return v ? '' : 'Aucun type d’intervention choisi : sélectionnez-en un dans la liste (ou « Autre »).'; },
    'urgence': function (v) { return v ? '' : 'Urgence non précisée : choisissez une des trois réponses de la liste.'; },
    'cp': function (v) {
      if (!v) return 'Code postal manquant : saisissez les 5 chiffres, par exemple 95600.';
      return /^\d{5}$/.test(v) ? '' : 'Code postal incomplet : il faut exactement 5 chiffres, par exemple 95600.';
    },
    'desc': function (v) { return v.length >= 10 ? '' : 'Description trop courte : décrivez le problème en une phrase au moins (10 caractères).'; },
    'nom': function (v) { return v ? '' : 'Nom manquant : indiquez votre nom pour que nous puissions vous rappeler.'; },
    'email': function (v) {
      if (!v) return 'E-mail manquant : indiquez une adresse, par exemple prenom.nom@exemple.fr.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Adresse e-mail incomplète : vérifiez le @ et le point, par exemple prenom.nom@exemple.fr.';
    },
    'tel': function (v) {
      if (!v) return '';
      return v.replace(/\D/g, '').length >= 10 ? '' : 'Numéro incomplet : saisissez 10 chiffres, par exemple 06 12 34 56 78, ou laissez vide.';
    }
  };
  var ids = Object.keys(regles);
  var verifier = function (input) {
    var msg = regles[input.id](input.value.trim());
    document.getElementById('e-' + input.id).textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  };
  ids.forEach(function (id) {
    var input = document.getElementById(id);
    input.addEventListener('blur', function () { if (input.value.trim() || input.getAttribute('aria-invalid') === 'true') verifier(input); });
    input.addEventListener('input', function () { if (input.getAttribute('aria-invalid') === 'true' && !regles[id](input.value.trim())) verifier(input); });
    if (input.tagName === 'SELECT') input.addEventListener('change', function () { verifier(input); });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var premier = null;
    ids.forEach(function (id) {
      var input = document.getElementById(id);
      if (!verifier(input) && !premier) premier = input;
    });
    if (premier) { ok.innerHTML = ''; premier.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Envoi…';
    setTimeout(function () {
      btn.disabled = false;
      btn.textContent = btnTexte;
      form.reset();
      form.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
      var liste = form.querySelector('.depot__liste'); if (liste) liste.textContent = '';
      ok.innerHTML = '<p class="form__ok-titre">Merci, votre demande est bien arrivée.</p>' +
        (root.classList.contains('perso') ? '' : '<p>Nous vous rappelons sous 24&nbsp;h ouvrées pour vous proposer un créneau. Si l’eau coule encore, appelez directement le 06&nbsp;39&nbsp;98&nbsp;32&nbsp;40.</p>') +
        '<p class="form__demo">Démonstration&nbsp;: rien n’a été envoyé, aucune donnée n’a quitté votre appareil.</p>';
    }, 600);
  });
});

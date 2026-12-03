(function () {
  // Apparitions discrètes au défilement
  var blocs = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    blocs.forEach(function (b) { io.observe(b); });

    // Barre de devis masquée quand le formulaire ou le pied de page est à l'écran
    var barre = document.querySelector('.barre-devis');
    var cibles = [document.getElementById('devis'), document.querySelector('.pied')].filter(Boolean);
    if (barre && cibles.length) {
      var visibles = new Set();
      var obs = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) { if (e.isIntersecting) visibles.add(e.target); else visibles.delete(e.target); });
        barre.classList.toggle('is-hidden', visibles.size > 0);
      });
      cibles.forEach(function (c) { obs.observe(c); });
    }
  } else {
    blocs.forEach(function (b) { b.classList.add('vu'); });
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

  // Formulaire de devis : rien n'est envoyé sur le réseau
  var form = document.getElementById('devis-form');
  if (!form) return;
  var btn = form.querySelector('button[type="submit"]');
  var statut = form.querySelector('.form__statut');
  var photos = document.getElementById('f-photos');
  var aide = document.getElementById('f-photos-info');
  var aideTexte = aide.textContent;
  btn.disabled = false;

  photos.addEventListener('change', function () {
    var n = photos.files.length;
    aide.textContent = n ? n + (n > 1 ? ' photos choisies.' : ' photo choisie.') : aideTexte;
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var premier = null;
    form.querySelectorAll('[required]').forEach(function (champ) {
      var ok = champ.type === 'radio' ? !!form.querySelector('[name="' + champ.name + '"]:checked') : champ.checkValidity();
      if (champ.type !== 'radio') champ.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (!ok && !premier) premier = champ;
    });
    statut.className = 'form__statut';
    statut.textContent = '';
    if (premier) {
      statut.classList.add('erreur');
      statut.textContent = 'Merci de compléter les champs obligatoires : type de projet, surface, code postal à 5 chiffres, description, nom et e-mail valide.';
      premier.focus();
      return;
    }
    statut.classList.add('ok');
    var p1 = document.createElement('p');
    var fort = document.createElement('strong');
    fort.textContent = 'Merci, votre demande est bien arrivée.';
    p1.appendChild(fort);
    p1.appendChild(document.createTextNode(' Nous vous rappelons sous 24 h ouvrées pour fixer une visite.'));
    var p2 = document.createElement('p');
    p2.className = 'form__demo';
    p2.textContent = 'Démo : rien n’a été envoyé.';
    statut.appendChild(p1);
    statut.appendChild(p2);
    form.reset();
    aide.textContent = aideTexte;
  });
})();

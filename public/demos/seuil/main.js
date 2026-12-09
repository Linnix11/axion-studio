// Seuil : démo Axion Studio (entreprise fictive).
// Maquette personnalisée (?pour=…) : on attend que perso.js ait rempli la page avant de démarrer.
if (window.axionPerso) await window.axionPerso.pret;
const NBSP = '\u00a0';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const { gsap, ScrollTrigger, SplitText, Lenis } = window;
// Progression de la section « maison », partagée avec la scène 3D (chargée plus tard).
const buildState = { target: 0 };
const root = document.documentElement;
const header = document.querySelector('.top');
// Maquette : ni la conseillère ni les biens de l'agence fictive dans les messages.
const perso = root.classList.contains('perso');
let lenis = null;

trackHeader();
const menu = setupMenu();
setupAnchors();
setupCurrent();
setupForm();

// Les animations ne démarrent que si GSAP est là et l'onglet dessine : sinon tout reste affiché.
if (!reduced && gsap && ScrollTrigger && SplitText) whenCanAnimate(init);

// 3D : seulement sur grand écran, après le premier affichage.
if (!reduced && gsap && ScrollTrigger && window.matchMedia('(min-width: 900px)').matches) {
  afterLoad(async () => {
    try {
      const THREE = await import('../_lib/three.min.js');
      setupHouse(THREE);
      ScrollTrigger.refresh();
    } catch { /* le dessin SVG reste */ }
  });
}

// N'appelle cb qu'une fois que le navigateur dessine vraiment des images (onglet au premier plan) :
// tant que ce n'est pas le cas, rien n'est caché ni animé et la page reste entièrement lisible.
function whenCanAnimate(cb) {
  requestAnimationFrame(() => requestAnimationFrame(cb));
}

// Les épinglages commencent sous l'en-tête collant.
const sousEntete = () => `top ${header ? header.offsetHeight : 0}px`;

function afterLoad(cb) {
  const idle = () => ('requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 200));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

/* ------------------------------------------------------------------ */
function init() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  setupLenis();
  setupHero();
  setupApproach();
  setupBuild();
  setupHomes();
  setupDrift();
  setupSell();
  setupHeadings();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

/* ---------- Défilement fluide discret, seulement à la souris ---------- */
function setupLenis() {
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  if (!Lenis || touch) return;
  // Les ancres sont gérées par setupAnchors (décalage de l'en-tête et focus).
  lenis = new Lenis({ autoRaf: false, lerp: 0.13, syncTouch: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ---------- Accueil : le seuil s'ouvre (grand écran, épinglage court) ---------- */
function setupHero() {
  gsap.set('.hero__portal, .hero__porte', { xPercent: -50, yPercent: -50 });
  const scatter = [
    { x: 6, y: -3, r: 3 },
    { x: -5, y: 2, r: -5 },
    { x: -4, y: 4, r: 2 },
  ];
  gsap.matchMedia().add('(min-width: 900px)', () => {
    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: '.hero', start: sousEntete, end: '+=60%', scrub: 0.6, pin: true, invalidateOnRefresh: true,
      },
    })
      .to('.hw', {
        x: (i) => `${scatter[i % scatter.length].x}vw`,
        y: (i) => `${scatter[i % scatter.length].y}vh`,
        rotation: (i) => scatter[i % scatter.length].r,
        duration: 1,
      }, 0)
      .to('.hero__portal', { scaleX: () => (window.innerWidth / 140) * 1.2, scaleY: 1.5, duration: 1, ease: 'power2.in' }, 0)
      .to('.hero__porte', { autoAlpha: 0, scale: 1.12, duration: 0.35, ease: 'power1.in' }, 0)
      .to('.hero__kicker, .hero__scroll', { autoAlpha: 0, duration: 0.2 }, 0);
  });
}

/* ---------- Approche : mots qui s'éclairent ---------- */
function setupApproach() {
  const statement = document.querySelector('.approach__statement');
  SplitText.create(statement, {
    type: 'words',
    autoSplit: true,
    onSplit: (self) => gsap.fromTo(self.words, { opacity: 0.45 }, {
      opacity: 1, ease: 'none', stagger: 0.1,
      scrollTrigger: { trigger: statement, start: 'top 85%', end: 'bottom 55%', scrub: true },
    }),
  });
  gsap.from('.pledge', {
    y: 30, autoAlpha: 0, duration: 0.7, stagger: 0.08, ease: 'power2.out',
    scrollTrigger: { trigger: '.pledges', start: 'top 88%' },
  });
}

/* ---------- Maison : étapes (et 3D sur grand écran) ---------- */
function setupBuild() {
  const steps = [...document.querySelectorAll('.step')];
  if (!steps.length) return;
  steps.forEach((s, i) => s.classList.toggle('is-on', i === 0));
  const root = document.documentElement;
  gsap.matchMedia().add('(min-width: 900px)', () => {
    root.classList.add('pin-build');
    let active = 0;
    const st = ScrollTrigger.create({
      trigger: '.build', start: sousEntete, end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress;
        buildState.target = p;
        const idx = Math.min(steps.length - 1, p < 0.2 ? 0 : p < 0.5 ? 1 : p < 0.78 ? 2 : 3);
        if (idx !== active) {
          steps[active].classList.remove('is-on');
          steps[idx].classList.add('is-on');
          active = idx;
        }
      },
    });
    return () => { st.kill(); root.classList.remove('pin-build'); steps.forEach((s, i) => s.classList.toggle('is-on', i === 0)); };
  });
}

/* ---------- Biens : rideau ---------- */
function setupHomes() {
  gsap.utils.toArray('.card').forEach((card) => {
    gsap.fromTo(card.querySelector('.card__visual'), { clipPath: 'inset(100% 0% 0% 0%)' }, {
      clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'power3.out',
      scrollTrigger: { trigger: card, start: 'top 88%' },
    });
  });
}

/* ---------- Mots qui glissent en sens opposés ---------- */
function setupDrift() {
  const lines = [
    ['.drift__line--a', -18, 8],
    ['.drift__line--b', 14, -22],
  ];
  const tl = gsap.timeline({ scrollTrigger: { trigger: '.drift', start: 'top bottom', end: 'bottom top', scrub: true } });
  lines.forEach(([sel, from, to]) => tl.fromTo(sel, { x: `${from}vw` }, { x: `${to}vw`, ease: 'none' }, 0));
}

/* ---------- Vendre : la ligne se trace, les étapes arrivent ---------- */
function setupSell() {
  const list = document.querySelector('.sell__steps');
  gsap.fromTo(list, { '--p': 0 }, {
    '--p': 1, ease: 'none',
    scrollTrigger: { trigger: list, start: 'top 80%', end: 'bottom 65%', scrub: true },
  });
  gsap.from('.sstep', {
    y: 36, autoAlpha: 0, duration: 0.7, stagger: 0.1, ease: 'power2.out',
    scrollTrigger: { trigger: list, start: 'top 88%' },
  });
}

/* ---------- Titres : lignes masquées ---------- */
function setupHeadings() {
  document.querySelectorAll('.h2, .build__title').forEach((el) => {
    SplitText.create(el, {
      type: 'lines', mask: 'lines', autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 105, duration: 0.8, stagger: 0.06, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      }),
    });
  });
}

/* ---------- Scène three.js : la maison s'assemble ---------- */
function setupHouse(THREE) {
  const section = document.querySelector('.build');
  const canvas = document.querySelector('.build__gl');
  const box = document.querySelector('.build__canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return;
  }
  document.documentElement.classList.add('has-3d');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

  // Lumière du matin : ciel chaud, rebond sauge, soleil bas.
  const hemi = new THREE.HemisphereLight(0xfff6e8, 0xc3c9b4, 2.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe1b3, 2.4);
  sun.position.set(-7, 10, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 4;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(16, 32),
    new THREE.ShadowMaterial({ color: 0x3e4636, opacity: 0.2 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mat = {
    slab: new THREE.MeshStandardMaterial({ color: 0xcfc5b3, roughness: 1 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xece4d6, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x5f6a62, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x4f5b45, roughness: 0.7 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xbdb19d, roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x3a4036, emissive: 0xf5c983, emissiveIntensity: 0, roughness: 0.25 }),
  };

  const W = 8, D = 5.6, H = 3, R = 2.2, T = 0.3, O = 0.45;

  const rect = (p, x, y, w, h) => {
    p.moveTo(x - w / 2, y); p.lineTo(x + w / 2, y); p.lineTo(x + w / 2, y + h); p.lineTo(x - w / 2, y + h); p.closePath();
    return p;
  };
  const extrude = (shape, holes) => {
    holes.forEach(([x, y, w, h]) => shape.holes.push(rect(new THREE.Path(), x, y, w, h)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false });
    g.translate(0, 0, -T / 2);
    return g;
  };
  const mesh = (geo, m) => {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };
  const addGlass = (wall, holes) => holes.forEach(([x, y, w, h]) => {
    const g = mesh(new THREE.BoxGeometry(w, h, 0.06), mat.glass);
    g.position.set(x, y + h / 2, 0);
    wall.add(g);
  });
  const wallWith = (w, holes, glassHoles) => {
    const m = mesh(extrude(rect(new THREE.Shape(), 0, 0, w, H), holes), mat.wall);
    addGlass(m, glassHoles);
    return m;
  };
  const gable = (holes) => {
    const s = new THREE.Shape();
    s.moveTo(-D / 2, 0); s.lineTo(D / 2, 0); s.lineTo(D / 2, H); s.lineTo(0, H + R); s.lineTo(-D / 2, H); s.closePath();
    const m = mesh(extrude(s, holes), mat.wall);
    addGlass(m, holes);
    return m;
  };

  const house = new THREE.Group();
  scene.add(house);
  const parts = [];
  const add = (obj, pos, rot, range, from) => {
    obj.position.copy(pos);
    obj.rotation.set(rot.x, rot.y, rot.z);
    house.add(obj);
    parts.push({
      obj, range,
      pos: pos.clone(),
      rot: rot.clone(),
      fromPos: pos.clone().add(from),
      fromRot: new THREE.Vector3(rot.x + from.x * 0.08, rot.y + from.z * 0.12, rot.z - from.x * 0.06),
    });
  };
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  const frontHoles = [[0, 0, 1.05, 2.2], [-2.5, 0.95, 1.1, 1.35], [2.5, 0.95, 1.1, 1.35]];
  const backHoles = [[-2.2, 0.95, 1.5, 1.35], [1.9, 0.95, 1.1, 1.35]];
  const sideHoles = [[0, H + 0.35, 0.75, 0.9], [1.1, 0.95, 0.95, 1.25]];

  add(mesh(new THREE.BoxGeometry(W + 1, 0.3, D + 1), mat.slab), v(0, 0.15, 0), v(0, 0, 0), [0, 0.16], v(0, -2, 0));
  add(mesh(new THREE.BoxGeometry(2.2, 0.16, 1.2), mat.stone), v(0, 0.08, D / 2 + 1), v(0, 0, 0), [0.06, 0.2], v(0, -1.5, 2));
  add(wallWith(W, backHoles, backHoles), v(0, 0.3, -D / 2 + T / 2), v(0, 0, 0), [0.16, 0.34], v(0, 6, -3));
  add(gable(sideHoles), v(-W / 2 + T / 2, 0.3, 0), v(0, -Math.PI / 2, 0), [0.22, 0.42], v(-4, 6, 0));
  add(gable(sideHoles), v(W / 2 - T / 2, 0.3, 0), v(0, Math.PI / 2, 0), [0.28, 0.48], v(4, 6, 0));
  add(wallWith(W, frontHoles, frontHoles.slice(1)), v(0, 0.3, D / 2 - T / 2), v(0, 0, 0), [0.34, 0.54], v(0, 6, 4));
  add(mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), mat.wood), v(0, 0.3 + 1.075, D / 2 - T / 2), v(0, 0, 0), [0.48, 0.58], v(0, 0, 2.5));

  const theta = Math.atan(R / (D / 2));
  const run = D / 2 + O;
  const len = run / Math.cos(theta);
  const roofGeo = new THREE.BoxGeometry(W + 0.7, 0.18, len);
  const roofY = 0.3 + H + R - (run / 2) * Math.tan(theta) + 0.12;
  add(mesh(roofGeo, mat.roof), v(0, roofY, -run / 2), v(-theta, 0, 0), [0.55, 0.72], v(0, 7, -3));
  add(mesh(roofGeo, mat.roof), v(0, roofY, run / 2), v(theta, 0, 0), [0.62, 0.8], v(0, 7, 3));
  add(mesh(new THREE.BoxGeometry(0.6, 1.9, 0.6), mat.stone), v(W / 2 - 1.5, 0.3 + H + R - 0.3, -0.9), v(0, 0, 0), [0.72, 0.84], v(0, 5, 0));

  house.rotation.y = -0.35;

  // Pilotage : progression de la section (lissée) et heure du jour.
  let current = 0;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const clamp01 = (t) => Math.min(1, Math.max(0, t));
  const warm = new THREE.Color(0xffd29a);
  const pale = new THREE.Color(0xfff1dc);

  const apply = (p) => {
    for (const part of parts) {
      const [a, b] = part.range;
      const e = ease(clamp01((p - a) / (b - a)));
      part.obj.visible = e > 0.001;
      part.obj.position.lerpVectors(part.fromPos, part.pos, e);
      part.obj.rotation.set(
        part.fromRot.x + (part.rot.x - part.fromRot.x) * e,
        part.fromRot.y + (part.rot.y - part.fromRot.y) * e,
        part.fromRot.z + (part.rot.z - part.fromRot.z) * e,
      );
    }
    const light = ease(clamp01((p - 0.8) / 0.2));
    mat.glass.emissiveIntensity = light * 1.5;
    sun.color.copy(pale).lerp(warm, light);
    sun.intensity = 2.1 + light * 0.9;
  };

  const resize = () => {
    const w = box.clientWidth;
    const h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(box);
  resize();

  const frame = (time) => {
    current += (buildState.target - current) * 0.08;
    apply(current);
    const t = time * 0.001;
    const radius = camera.aspect < 1 ? 22 / Math.max(camera.aspect, 0.55) : 20;
    const angle = -0.3 + t * 0.045 + current * 0.8;
    camera.position.set(Math.sin(angle) * radius, 6 + (1 - current) * 4, Math.cos(angle) * radius);
    camera.lookAt(0, 2.1, 0);
    renderer.render(scene, camera);
  };

  // Rendu en pause quand la section est hors écran ou l'onglet caché.
  let inView = false;
  const update = () => renderer.setAnimationLoop(inView && !document.hidden ? frame : null);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; update(); }, { rootMargin: '120px' })
    .observe(section);
  document.addEventListener('visibilitychange', update);

  apply(0);
  frame(0);
}

/* ---------- En-tête : sa hauteur sert aux ancres (scroll-margin-top) ---------- */
function trackHeader() {
  if (!header) return;
  const set = () => root.style.setProperty('--hdr', `${header.offsetHeight}px`);
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(header);
}

/* ---------- Menu mobile ---------- */
function setupMenu() {
  const btn = document.querySelector('.top__menu');
  const list = document.getElementById('menu');
  if (!header || !btn || !list) return null;
  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  const set = (open, refocus = false) => {
    if (open === isOpen()) return;
    btn.setAttribute('aria-expanded', String(open));
    header.classList.toggle('is-open', open);
    root.classList.toggle('menu-ouvert', open); // la page ne défile pas derrière
    if (lenis) { if (open) lenis.stop(); else lenis.start(); }
    if (open) list.querySelector('a')?.focus();
    else if (refocus) btn.focus();
  };
  btn.addEventListener('click', () => set(!isOpen(), true));
  list.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) set(false, true); });
  document.addEventListener('click', (e) => { if (isOpen() && !header.contains(e.target)) set(false); });
  header.addEventListener('focusout', (e) => { if (isOpen() && e.relatedTarget && !header.contains(e.relatedTarget)) set(false); });
  window.matchMedia('(min-width: 1081px)').addEventListener('change', () => set(false));
  return { close: () => set(false) };
}

/* ---------- Ancres : défilement (doux sauf mouvement réduit) puis focus ---------- */
function setupAnchors() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = a.getAttribute('href').slice(1);
    const target = id && document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    if (menu) menu.close();
    // Section épinglée par GSAP : on vise le début de son espace d'épinglage, pas sa position du moment.
    const box = target.parentElement && target.parentElement.classList.contains('pin-spacer') ? target.parentElement : target;
    const y = Math.max(0, box.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0));
    if (lenis) lenis.scrollTo(y, { duration: 1 });
    else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
    const focusable = target.matches('main, h1, h2') ? target : (target.querySelector('h1, h2') || target);
    if (!focusable.hasAttribute('tabindex')) focusable.setAttribute('tabindex', '-1');
    focusable.focus({ preventScroll: true });
  });
}

/* ---------- Lien de la section en cours mis en évidence ---------- */
function setupCurrent() {
  const list = document.getElementById('menu');
  if (!list) return;
  const pairs = [...list.querySelectorAll('a[href^="#"]')]
    .map((a) => [document.getElementById(a.hash.slice(1)), a])
    .filter(([section]) => section);
  let ticking = false;
  const update = () => {
    ticking = false;
    const line = window.innerHeight * 0.4;
    let current = null;
    for (const [section, a] of pairs) if (section.getBoundingClientRect().top <= line) current = a;
    for (const [, a] of pairs) {
      if (a === current) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
}

/* ---------- Formulaire : rien n'est envoyé (démo) ---------- */
function setupForm() {
  const form = document.getElementById('form');
  if (!form) return;
  const out = form.querySelector('.form__result');
  out.tabIndex = -1;
  const btn = form.querySelector('button[type="submit"]');
  const { nom, tel, email, bien, adresse } = form.elements;
  const estim = form.querySelector('.field--estim');
  const estimer = () => form.elements.motif.value === 'estimer';

  // Chaque règle renvoie un message (la cause et comment corriger) ou une chaîne vide.
  const rules = new Map([
    [adresse, () => (!estimer() || adresse.value.trim() ? '' : 'Adresse manquante : indiquez au moins la commune de la maison à estimer.')],
    [nom, () => (nom.value.trim() ? '' : perso ? 'Nom manquant : indiquez votre nom pour que nous sachions qui rappeler.' : 'Nom manquant : indiquez votre nom pour qu’Hélène sache qui rappeler.')],
    [tel, () => {
      const n = tel.value.replace(/\D/g, '').length;
      if (!n) return 'Téléphone manquant : indiquez un numéro où vous rappeler pour fixer le rendez-vous.';
      return n >= 10 ? '' : 'Numéro incomplet : saisissez les 10 chiffres du numéro (les espaces sont acceptés).';
    }],
    [email, () => {
      if (!email.value.trim()) return 'E-mail manquant : indiquez une adresse pour recevoir la confirmation.';
      return email.validity.valid ? '' : 'Adresse e-mail incomplète : vérifiez le « @ » et la fin de l’adresse (par exemple .fr).';
    }],
  ]);
  const errors = new Map();
  for (const field of rules.keys()) {
    const p = document.createElement('p');
    p.className = 'field__err';
    p.id = `${field.id}-erreur`;
    p.hidden = true;
    field.closest('.field').append(p);
    field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), p.id].filter(Boolean).join(' '));
    errors.set(field, p);
  }
  const show = (field, msg) => {
    const p = errors.get(field);
    p.textContent = msg;
    p.hidden = !msg;
    if (msg) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
    return !msg;
  };
  const check = (field) => show(field, rules.get(field)());

  // Estimation : l'adresse devient utile (et obligatoire) et le bien concerné est « ma maison ».
  const syncEstim = (on) => {
    estim.hidden = !on;
    adresse.required = on;
    if (!on) show(adresse, '');
  };
  const syncMotif = () => {
    const on = estimer();
    syncEstim(on);
    if (on) bien.value = 'mien';
    else if (bien.value === 'mien') bien.value = 'aulnes';
  };
  form.querySelectorAll('input[name="motif"]').forEach((r) => r.addEventListener('change', syncMotif));
  bien.addEventListener('change', () => {
    const on = bien.value === 'mien';
    form.querySelector(`input[name="motif"][value="${on ? 'estimer' : 'visiter'}"]`).checked = true;
    syncEstim(on);
  });
  syncMotif();

  for (const field of rules.keys()) {
    // Contrôle à la sortie du champ, pas à chaque touche.
    field.addEventListener('blur', () => {
      if (field.value.trim() || field.getAttribute('aria-invalid') === 'true') check(field);
    });
    // Une erreur corrigée disparaît dès que le champ redevient valide.
    field.addEventListener('input', () => {
      if (field.getAttribute('aria-invalid') === 'true' && !rules.get(field)()) show(field, '');
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (btn.getAttribute('aria-busy') === 'true') return;
    out.textContent = '';
    const bad = [...rules.keys()].filter((field) => !check(field));
    out.classList.toggle('is-erreur', bad.length > 0);
    if (bad.length) {
      const p = document.createElement('p');
      p.textContent = bad.length > 1
        ? `${bad.length} champs sont à compléter ou à corriger : le détail est indiqué sous chacun.`
        : 'Un champ est à compléter ou à corriger : le détail est indiqué dessous.';
      out.append(p);
      bad[0].focus();
      return;
    }
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'Envoi…';
    setTimeout(() => {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.innerHTML = label;
      const creneaux = [...form.querySelectorAll('input[name="creneau"]:checked')]
        .map((c) => c.nextElementSibling.textContent.trim());
      const objet = estimer()
        ? `l’estimation de votre maison (${adresse.value.trim()})`
        : perso ? 'la visite' : `la visite de «${NBSP}${bien.selectedOptions[0].textContent}${NBSP}»`;
      const p1 = document.createElement('p');
      const strong = document.createElement('strong');
      strong.textContent = `Merci, ${nom.value.trim()}. Votre demande est bien arrivée.`;
      p1.append(strong);
      const p2 = document.createElement('p');
      p2.textContent = `${perso ? 'Nous vous rappelons' : 'Hélène vous rappelle dans la journée ouvrée'} pour fixer ${objet}${creneaux.length ? `, de préférence ${creneaux.join(', ')}` : ''}.`;
      const p3 = document.createElement('p');
      p3.textContent = `Ceci est une démonstration${NBSP}: rien n’a été envoyé ni enregistré.`;
      out.append(p1, p2, p3);
      out.focus({ preventScroll: true });
      out.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }, 600);
  });
}

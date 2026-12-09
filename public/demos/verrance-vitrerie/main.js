// Verrance : concept de démonstration Axion Studio (entreprise fictive).
// GSAP, ScrollTrigger, SplitText et Lenis sont chargés en scripts classiques (globals).

// Maquette personnalisée (?pour=…) : on attend que perso.js ait rempli la page avant tout découpage ou animation.
if (window.axionPerso) await window.axionPerso.pret;

const root = document.documentElement;
const perso = root.classList.contains('perso');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const { gsap, ScrollTrigger, SplitText, Lenis } = window;
// État partagé entre le défilement et la scène 3D (chargée plus tard).
const sceneState = { progress: 0, velocity: 0 };
const header = document.querySelector('.site-header');
let lenis = null;

trackHeader();
const menu = setupMenu();
setupAnchors();
setupCurrent();
setupForm();

// Les animations ne démarrent que si GSAP est là et l'onglet dessine : sinon tout reste affiché.
if (!reduceMotion && gsap && ScrollTrigger && SplitText) whenCanAnimate(init);
else root.classList.remove('motion');

// 3D : seulement sur grand écran, après le premier affichage.
if (!reduceMotion && window.matchMedia('(min-width: 900px)').matches) {
  afterLoad(() => initScene(document.querySelector('.scene-canvas')).catch(() => {}));
}

function afterLoad(cb) {
  const idle = () => ('requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 200));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

// N'appelle cb qu'une fois que le navigateur dessine vraiment des images (onglet au premier plan) :
// tant que ce n'est pas le cas, rien n'est caché ni animé et la page reste entièrement lisible.
function whenCanAnimate(cb) {
  requestAnimationFrame(() => requestAnimationFrame(cb));
}

/* ---------------- En-tête : sa hauteur sert aux ancres (scroll-margin-top) ---------------- */
function trackHeader() {
  if (!header) return;
  const set = () => root.style.setProperty('--hdr', `${header.offsetHeight}px`);
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(header);
}

/* ---------------- Menu mobile ---------------- */
function setupMenu() {
  const btn = document.querySelector('.hdr-menu');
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
  window.matchMedia('(min-width: 1101px)').addEventListener('change', () => set(false));
  return { close: () => set(false) };
}

/* ---------------- Ancres : défilement (doux sauf mouvement réduit) puis focus ---------------- */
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
    else window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
    const focusable = target.matches('main, h1, h2') ? target : (target.querySelector('h1, h2') || target);
    if (!focusable.hasAttribute('tabindex')) focusable.setAttribute('tabindex', '-1');
    focusable.focus({ preventScroll: true });
  });
}

/* ---------------- Lien de la section en cours mis en évidence ---------------- */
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

/* ---------------- Formulaire (démo : rien n'est envoyé) ---------------- */
function setupForm() {
  const form = document.querySelector('.devis-form');
  const status = document.getElementById('devis-statut');
  if (!form || !status) return;
  const { type, lieu, nom, tel, email, consentement } = form.elements;
  const btn = form.querySelector('button[type="submit"]');
  const nb = ' '; // espace insécable avant « : »

  // Chaque règle renvoie un message (la cause et comment corriger) ou une chaîne vide.
  const rules = new Map([
    [type, () => (type.value ? '' : `Besoin non choisi${nb}: choisissez-le dans la liste, ou « Autre ».`)],
    [lieu, () => (lieu.value.trim() ? '' : `Adresse manquante${nb}: indiquez au moins la commune où se trouve la vitre ou le chantier.`)],
    [nom, () => (nom.value.trim() ? '' : (perso ? `Nom manquant${nb}: indiquez votre nom pour que l’on sache qui rappeler.` : `Nom manquant${nb}: indiquez votre nom pour que Bertille sache qui rappeler.`))],
    [tel, () => {
      const n = tel.value.replace(/\D/g, '').length;
      if (!n) return email.value.trim() ? '' : `Téléphone ou e-mail manquant${nb}: indiquez au moins l’un des deux pour recevoir la réponse.`;
      return n >= 10 ? '' : `Numéro incomplet${nb}: saisissez les 10 chiffres du numéro (les espaces sont acceptés).`;
    }],
    [email, () => {
      if (!email.value.trim()) return '';
      return email.validity.valid ? '' : `Adresse e-mail incomplète${nb}: vérifiez le « @ » et la fin de l’adresse (par exemple .fr).`;
    }],
    [consentement, () => (consentement.checked ? '' : (perso ? `Case non cochée${nb}: cochez-la pour que ces informations puissent être utilisées pour vous répondre.` : `Case non cochée${nb}: cochez-la pour que Verrance puisse utiliser ces informations et vous répondre.`))],
  ]);
  const errors = new Map();
  for (const field of rules.keys()) {
    const p = document.createElement('p');
    p.className = 'field-err';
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

  for (const field of rules.keys()) {
    const choix = field.tagName === 'SELECT' || field.type === 'checkbox';
    // Contrôle à la sortie du champ (ou au choix dans la liste), pas à chaque touche.
    field.addEventListener(choix ? 'change' : 'blur', () => {
      if (choix || field.value.trim() || field.getAttribute('aria-invalid') === 'true') check(field);
    });
    // Une erreur corrigée disparaît dès que le champ redevient valide.
    field.addEventListener('input', () => {
      if (field.getAttribute('aria-invalid') === 'true' && !rules.get(field)()) show(field, '');
    });
  }
  // Téléphone ou e-mail : remplir l'un efface l'erreur « l'un des deux » de l'autre.
  email.addEventListener('input', () => {
    if (tel.getAttribute('aria-invalid') === 'true' && !rules.get(tel)()) show(tel, '');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (btn.getAttribute('aria-busy') === 'true') return;
    const invalid = [...rules.keys()].filter((field) => !check(field));
    status.textContent = '';
    status.classList.add('is-visible');
    status.classList.toggle('is-error', invalid.length > 0);
    if (invalid.length) {
      const p = document.createElement('p');
      p.textContent = invalid.length > 1
        ? `${invalid.length} champs sont à compléter ou à corriger${nb}: le détail est indiqué sous chacun.`
        : `Un champ est à compléter ou à corriger${nb}: le détail est indiqué dessous.`;
      status.append(p);
      invalid[0].focus();
      return;
    }
    status.classList.remove('is-visible');
    const label = btn.textContent;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'Envoi…';
    setTimeout(() => {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = label;
      const p1 = document.createElement('p');
      const strong = document.createElement('strong');
      strong.textContent = perso ? `Merci ${nom.value.trim()}, votre demande est bien arrivée.` : `Merci ${nom.value.trim()}, votre demande est bien arrivée à l’atelier.`;
      p1.append(strong);
      const p2 = document.createElement('p');
      p2.textContent = tel.value.trim()
        ? 'Bertille vous rappelle sous 24 h ouvrées pour en parler et fixer la prise de cotes.'
        : 'Bertille vous répond par e-mail sous 24 h ouvrées pour en parler et fixer la prise de cotes.';
      const p3 = document.createElement('p');
      p3.textContent = `Ceci est une démonstration${nb}: rien n’a été envoyé ni enregistré.`;
      if (perso) status.append(p1, p3);
      else status.append(p1, p2, p3);
      status.classList.add('is-visible');
      status.focus({ preventScroll: true });
      status.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }, 600);
  });
}

/* ---------------- Animation ---------------- */
function init() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  root.classList.add('ready');

  // Défilement fluide discret, seulement à la souris (pas au doigt).
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  if (Lenis && !touch) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.13, syncTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  buildScroll();
}

/* ---------------- Scènes au défilement ---------------- */
function buildScroll() {
  // Les épinglages commencent sous l'en-tête collant.
  const sousEntete = () => `top ${header ? header.offsetHeight : 0}px`;
  // Progression de la scène 3D (accueil + matière), lue par la scène si elle est chargée.
  ScrollTrigger.create({
    trigger: '.scene',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      sceneState.progress = self.progress;
      sceneState.velocity = self.getVelocity();
    },
  });
  gsap.to('.scene-canvas', {
    opacity: 0.22,
    ease: 'none',
    scrollTrigger: { trigger: '.geste', start: 'top 85%', end: 'top 25%', scrub: true },
  });

  // Titres de section : lignes qui montent derrière un masque
  document.querySelectorAll('.split-title').forEach((title) => {
    if (!title.getClientRects().length) return;
    SplitText.create(title, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 105,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.06,
        scrollTrigger: { trigger: title, start: 'top 90%' },
      }),
    });
  });

  // La matière : le texte se révèle mot à mot
  SplitText.create('.geste-lead', {
    type: 'words',
    autoSplit: true,
    onSplit: (self) => gsap.fromTo(self.words, { opacity: 0.45 }, {
      opacity: 1,
      stagger: 0.1,
      ease: 'none',
      scrollTrigger: { trigger: '.geste-lead', start: 'top 85%', end: 'bottom 55%', scrub: true },
    }),
  });
  gsap.from('.gestes > div', {
    y: 24, opacity: 0, duration: 0.7, ease: 'power2.out', stagger: 0.08,
    scrollTrigger: { trigger: '.gestes', start: 'top 88%' },
  });

  // Un seul bandeau de mots géants qui glisse
  gsap.fromTo('.band-row', { xPercent: 0 }, {
    xPercent: -28, ease: 'none',
    scrollTrigger: { trigger: '.bands', start: 'top bottom', end: 'bottom top', scrub: true },
  });

  gsap.from('.service', {
    y: 36, opacity: 0, duration: 0.7, ease: 'power2.out', stagger: 0.08,
    scrollTrigger: { trigger: '.services', start: 'top 85%' },
  });

  const mm = gsap.matchMedia();

  // Grand écran : épinglages courts.
  mm.add('(min-width: 900px) and (min-height: 650px)', () => {
    // Accueil : le titre est lisible tout de suite ; au défilement, les mots s'écartent un peu.
    const scatter = [
      [0.10, -0.04, -4], [0.04, 0.03, 3], [0.08, -0.02, -2],
      [0.12, 0.05, 4], [0.05, -0.06, -3], [0.14, 0.04, 3], [0.06, 0.02, -4],
    ];
    gsap.to('.hero-title .w', {
      x: (i) => scatter[i % scatter.length][0] * window.innerWidth,
      y: (i) => scatter[i % scatter.length][1] * window.innerHeight,
      rotation: (i) => scatter[i % scatter.length][2],
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: sousEntete, end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true },
    });
    gsap.to('.scroll-hint', {
      opacity: 0, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: sousEntete, end: '+=20%', scrub: true },
    });

    // Méthode : les étapes se succèdent sur une hauteur d'écran (si la section est affichée).
    const affiche = (sel) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; };
    if (affiche('.methode')) {
    root.classList.add('pin-methode');
    const steps = gsap.utils.toArray('.step');
    gsap.set(steps.slice(1), { opacity: 0, y: 30 });
    const methodTl = gsap.timeline({
      scrollTrigger: {
        trigger: '.methode', start: sousEntete, end: '+=100%', pin: true, scrub: 0.5, invalidateOnRefresh: true,
      },
    });
    steps.forEach((step, i) => {
      if (i === 0) return;
      methodTl
        .to(steps[i - 1], { opacity: 0, y: -30, duration: 0.35 }, i)
        .to(step, { opacity: 1, y: 0, duration: 0.45 }, i + 0.3);
    });
    methodTl.fromTo('.methode-bar i', { scaleX: 0.25 }, { scaleX: 1, ease: 'none', duration: steps.length - 0.25 }, 0.25);
    }

    // Galerie : défilement horizontal court (si la section est affichée).
    if (affiche('.pieces')) {
    root.classList.add('pin-pieces');
    const track = document.querySelector('.gallery-track');
    const distance = () => Math.max(0, track.scrollWidth - document.documentElement.clientWidth);
    gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: '.pieces', start: sousEntete, end: () => '+=' + distance(), pin: true, scrub: 0.6, invalidateOnRefresh: true,
      },
    });
    }
    return () => root.classList.remove('pin-methode', 'pin-pieces');
  });

  // Petit écran : flux normal, simples apparitions.
  mm.add('(max-width: 899px), (max-height: 649px)', () => {
    gsap.utils.toArray('.step, .piece, .avis-liste li').forEach((el) => {
      gsap.from(el, { y: 30, opacity: 0, duration: 0.7, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
    });
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
}

/* ---------------- Scène three.js : une plaque de verre qui accroche la lumière ---------------- */
const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vObjNormal;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vObjNormal = normal;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uSweep;
  uniform float uFlash;
  uniform float uAspect;
  uniform vec2 uMouse;
  varying vec2 vUv;
  varying vec3 vObjNormal;
  varying vec3 vN;
  varying vec3 vV;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float fres = pow(1.0 - facing, 3.0);
    vec3 L = normalize(vec3(uMouse.x * 1.2, 0.6 + uMouse.y * 0.6, 0.8));
    vec3 H = normalize(L + v);
    float spec = pow(max(dot(n, H), 0.0), 60.0);

    // Tranche : le vert du verre float vu par le côté
    if (abs(vObjNormal.z) < 0.5) {
      vec3 edge = mix(vec3(0.27, 0.55, 0.46), vec3(0.60, 0.86, 0.75), 0.3 + 0.7 * facing);
      edge += vec3(1.0, 0.93, 0.8) * spec * 0.8;
      gl_FragColor = vec4(edge, 0.92);
      return;
    }

    // Face : presque transparente, légère ondulation du verre étiré
    vec2 p = vec2(vUv.x * uAspect, vUv.y);
    float wav = (noise(p * vec2(1.4, 2.6) + vec2(0.0, uTime * 0.04)) - 0.5) * 0.05;

    // Reflet qui glisse en diagonale au défilement
    float s = vUv.x * 0.62 + vUv.y * 0.48 + wav;
    float band = exp(-pow((s - uSweep) / 0.055, 2.0));
    float band2 = exp(-pow((s - uSweep + 0.13) / 0.016, 2.0)) * 0.7;
    float glow = exp(-pow((s - uSweep) / 0.25, 2.0)) * 0.12;

    // Bords : on voit le vert de la tranche à travers la face
    float e = min(min(vUv.x, 1.0 - vUv.x) * uAspect, min(vUv.y, 1.0 - vUv.y));
    float rim = exp(-e * 70.0);
    float rim2 = exp(-e * 14.0) * 0.18;

    float sky = smoothstep(0.0, 1.0, vUv.y);
    vec3 col = vec3(0.62, 0.80, 0.76) * (0.10 + 0.08 * sky);
    float a = 0.06 + 0.05 * sky;
    float b = band + band2 + glow + uFlash * band;
    col += vec3(1.0, 0.92, 0.78) * b;
    a += b * 0.6;
    col += vec3(0.50, 0.80, 0.68) * (rim + rim2);
    a += rim * 0.6 + rim2 * 0.5;
    col += vec3(0.85, 0.93, 1.0) * (fres * 0.3 + spec * 0.5);
    a += fres * 0.25 + spec * 0.4;

    gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
  }
`;

async function initScene(canvas) {
  if (!canvas) return null;
  const THREE = await import('../_lib/three.min.js');

  const isSmall = () => window.innerWidth < 900;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  root.classList.add('has-3d');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 7);

  const paneW = 2.3;
  const paneH = 3.0;
  const uniforms = {
    uTime: { value: 0 },
    uSweep: { value: 0.44 },
    uFlash: { value: 0 },
    uAspect: { value: paneW / paneH },
    uMouse: { value: new THREE.Vector2(0.45, 0.35) },
  };
  const pane = new THREE.Mesh(
    new THREE.BoxGeometry(paneW, paneH, 0.07),
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }),
  );
  scene.add(pane);

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // Souris (ou balancement lent sur écran tactile)
  const mouse = { x: 0.45, y: 0.35, tx: 0.45, ty: 0.35 };
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  const state = sceneState;
  let p = 0;
  let flash = 0;
  let visible = true;
  let running = false;
  let last = performance.now();
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);

  const frame = (now) => {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    uniforms.uTime.value += dt;
    const t = uniforms.uTime.value;

    if (!finePointer) {
      mouse.tx = Math.cos(t * 0.35) * 0.6;
      mouse.ty = 0.3 + Math.sin(t * 0.45) * 0.3;
    }
    mouse.x = lerp(mouse.x, mouse.tx, 0.06);
    mouse.y = lerp(mouse.y, mouse.ty, 0.06);
    uniforms.uMouse.value.set(mouse.x, mouse.y);

    p = lerp(p, state.progress, 0.08);
    const k1 = ease(Math.min(p / 0.45, 1));
    const k2 = ease(Math.min(Math.max((p - 0.45) / 0.4, 0), 1));
    // Le reflet traverse la plaque pendant le défilement, et respire un peu au repos.
    uniforms.uSweep.value = 0.44 + p * 0.95 + Math.sin(t * 0.25) * 0.04 + mouse.x * 0.06;
    flash = lerp(flash, Math.min(Math.abs(state.velocity) / 2500, 1) * 0.35, 0.06);
    uniforms.uFlash.value = flash;

    place(k1, k2);
    if (!isSmall()) renderer.render(scene, camera); // sous 900 px, la plaque fixe en CSS prend le relais
    requestAnimationFrame(frame);
  };

  // Accueil : plaque à droite, vue de biais pour montrer la tranche. Matière : elle pivote et passe à gauche.
  function place(k1, k2) {
    const small = isSmall();
    pane.rotation.y = lerp(-0.85, -0.32, k1) + k2 * 0.8 + mouse.x * 0.08;
    pane.rotation.x = lerp(0.14, 0.06, k1) - mouse.y * 0.05;
    pane.rotation.z = lerp(0.05, -0.02, k1);
    // Sur un écran moins large (1024 px), la plaque rapetisse et se rapproche du bord sans en sortir.
    const sc = small ? 0.55 : 0.82 * Math.min(1, camera.aspect / 1.6);
    const xr = Math.min(1.98, 2.0 * camera.aspect - 1.25 * (sc / 0.82));
    pane.position.x = small ? 0 : lerp(xr, xr - 0.13, k1) - k2 * (2 * xr - 0.03);
    pane.position.y = small ? -1.1 : lerp(-0.08, 0.04, k1);
    pane.scale.setScalar(sc);
  }

  const update = () => {
    const shouldRun = visible && !document.hidden;
    if (shouldRun && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!shouldRun) {
      running = false;
    }
  };
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    update();
  }).observe(canvas.parentElement);
  document.addEventListener('visibilitychange', update);

  place(0, 0); // première image déjà à sa place, même si l'animation ne tourne pas encore
  renderer.render(scene, camera);
  update();
}

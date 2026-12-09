// Maquette personnalisée (?pour=…) : on attend que perso.js ait rempli la page avant de démarrer.
if (window.axionPerso) await window.axionPerso.pret;
const { gsap, ScrollTrigger, SplitText, Lenis } = window;
const root = document.documentElement;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = window.matchMedia('(min-width: 900px)');
// État partagé entre le défilement et la scène 3D (chargée plus tard).
const sceneState = { scrollTarget: 0, visible: true };
const header = document.querySelector('.top');
// Maquette : jours, horaires et numéro de l'entreprise fictive ne s'appliquent pas.
const perso = root.classList.contains('perso');
let lenis = null;

trackHeader();
const menu = initMenu();
initAnchors();
initCurrent();
initForm();

// Les animations ne démarrent que si GSAP est là et l'onglet dessine : sinon tout reste affiché.
if (!reduce && gsap && ScrollTrigger && SplitText) whenCanAnimate(initMotion);

// 3D : seulement sur grand écran, après le premier affichage.
if (!reduce && wide.matches) {
  afterLoad(async () => {
    try {
      const THREE = await import('../_lib/three.min.js');
      initScene(THREE, document.querySelector('.hero__canvas'), document.querySelector('.hero'));
    } catch { /* le fond CSS reste */ }
  });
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

/* ------------------------------------------------------------------ */
/* En-tête : sa hauteur sert aux ancres (scroll-margin-top)             */
/* ------------------------------------------------------------------ */
function trackHeader() {
  if (!header) return;
  const set = () => root.style.setProperty('--hdr', `${header.offsetHeight}px`);
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(header);
}

/* ------------------------------------------------------------------ */
/* Menu mobile                                                          */
/* ------------------------------------------------------------------ */
function initMenu() {
  const btn = document.querySelector('.top__menu');
  const nav = document.getElementById('menu');
  if (!btn || !header || !nav) return null;
  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  const set = (open, refocus = false) => {
    if (open === isOpen()) return;
    btn.setAttribute('aria-expanded', String(open));
    header.classList.toggle('is-open', open);
    root.classList.toggle('menu-ouvert', open); // la page ne défile pas derrière
    if (lenis) { if (open) lenis.stop(); else lenis.start(); }
    if (open) nav.querySelector('a')?.focus();
    else if (refocus) btn.focus();
  };
  btn.addEventListener('click', () => set(!isOpen(), true));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) set(false, true); });
  document.addEventListener('click', (e) => { if (isOpen() && !header.contains(e.target)) set(false); });
  header.addEventListener('focusout', (e) => { if (isOpen() && e.relatedTarget && !header.contains(e.relatedTarget)) set(false); });
  window.matchMedia('(min-width: 861px)').addEventListener('change', () => set(false));
  return { close: () => set(false) };
}

/* ------------------------------------------------------------------ */
/* Ancres : défilement (doux sauf mouvement réduit) puis focus          */
/* ------------------------------------------------------------------ */
function initAnchors() {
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
    else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    const focusable = target.matches('main, h1, h2') ? target : (target.querySelector('h1, h2') || target);
    if (!focusable.hasAttribute('tabindex')) focusable.setAttribute('tabindex', '-1');
    focusable.focus({ preventScroll: true });
  });
}

/* ------------------------------------------------------------------ */
/* Lien de la section en cours mis en évidence                          */
/* ------------------------------------------------------------------ */
function initCurrent() {
  const nav = document.getElementById('menu');
  if (!nav) return;
  const pairs = [...nav.querySelectorAll('a[href^="#"]')]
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

/* ------------------------------------------------------------------ */
/* Formulaire de réservation (démo : n'envoie rien)                     */
/* Fermé dimanche et lundi, et le samedi midi.                          */
/* ------------------------------------------------------------------ */
function initForm() {
  const form = document.getElementById('resa-form');
  if (!form) return;
  const { date, heure, nom, tel, email } = form.elements;
  const midi = heure.querySelector('optgroup[data-service="midi"]');
  const status = form.querySelector('.resa__statut');
  const btn = form.querySelector('button[type="submit"]');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const now = new Date();
  const max = new Date(now);
  max.setDate(max.getDate() + 60);
  date.min = iso(now);
  date.max = iso(max);
  btn.disabled = false;

  const parse = (v) => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); };
  const slotPassed = () => {
    if (!date.value || !heure.value || date.value !== iso(new Date())) return false;
    const [h, m] = heure.value.match(/\d+/g).map(Number);
    const slot = new Date();
    slot.setHours(h, m, 0, 0);
    return slot.getTime() - Date.now() < 60 * 60 * 1000;
  };

  // Chaque règle renvoie un message (la cause et comment corriger) ou une chaîne vide.
  const rules = new Map([
    [date, () => {
      if (!date.value) return perso ? 'Date manquante : choisissez un jour.' : 'Date manquante : choisissez un jour, du mardi au samedi.';
      const jour = parse(date.value).getDay();
      if (!perso && (jour === 0 || jour === 1)) return 'Le restaurant est fermé le dimanche et le lundi : choisissez un jour du mardi au samedi.';
      if (date.value < date.min) return 'Cette date est passée : choisissez aujourd’hui ou un jour suivant.';
      if (date.value > date.max) return 'Les réservations ouvrent 60 jours à l’avance : choisissez une date plus proche.';
      return '';
    }],
    [heure, () => {
      if (!heure.value) return 'Heure manquante : choisissez un horaire, le midi ou le soir.';
      if (slotPassed()) return perso ? 'Ce créneau est trop proche pour réserver en ligne : choisissez un horaire plus tard.' : 'Ce créneau est trop proche pour réserver en ligne : choisissez plus tard ou appelez le 01 99 00 87 90.';
      return '';
    }],
    [nom, () => (nom.value.trim() ? '' : 'Nom manquant : indiquez le nom de la réservation.')],
    [tel, () => {
      const n = tel.value.replace(/\D/g, '').length;
      if (!n) return 'Téléphone manquant : indiquez un numéro où vous joindre en cas d’imprévu.';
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
    p.className = 'champ__erreur';
    p.id = `${field.id}-erreur`;
    p.hidden = true;
    field.closest('.champ').append(p);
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

  // Samedi : service du soir seulement.
  const syncSamedi = () => {
    const samedi = !perso && date.value && parse(date.value).getDay() === 6;
    midi.disabled = Boolean(samedi);
    if (samedi && heure.selectedOptions[0] && heure.selectedOptions[0].parentElement === midi) heure.value = '';
  };

  for (const field of rules.keys()) {
    const choix = field.tagName === 'SELECT' || field.type === 'date';
    // Contrôle à la sortie du champ (ou au choix pour une liste ou une date), pas à chaque touche.
    field.addEventListener(choix ? 'change' : 'blur', () => {
      if (field === date) syncSamedi();
      if (choix || field.value.trim() || field.getAttribute('aria-invalid') === 'true') check(field);
      if (field === date && heure.getAttribute('aria-invalid') === 'true') check(heure);
    });
    // Une erreur corrigée disparaît dès que le champ redevient valide.
    field.addEventListener('input', () => {
      if (field.getAttribute('aria-invalid') === 'true' && !rules.get(field)()) show(field, '');
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (btn.getAttribute('aria-busy') === 'true') return;
    syncSamedi();
    const invalid = [...rules.keys()].filter((field) => !check(field));
    status.textContent = '';
    status.classList.toggle('is-erreur', invalid.length > 0);
    if (invalid.length) {
      status.textContent = invalid.length > 1
        ? `${invalid.length} champs sont à compléter ou à corriger : le détail est indiqué sous chacun.`
        : 'Un champ est à compléter ou à corriger : le détail est indiqué dessous.';
      invalid[0].focus();
      return;
    }
    const label = btn.textContent;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'Envoi…';
    setTimeout(() => {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = label;
      const jour = parse(date.value).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      const n = Number(form.elements.couverts.value);
      const strong = document.createElement('strong');
      strong.textContent = `Merci ${nom.value.trim()}, votre demande est bien notée.`;
      const recap = document.createElement('span');
      recap.textContent = ` ${n} couvert${n > 1 ? 's' : ''}, le ${jour} à ${heure.value}.` + (perso ? '' : ' Nous vous confirmons la table par téléphone ou par e-mail dans la journée.');
      const demo = document.createElement('span');
      demo.className = 'resa__demo';
      demo.textContent = 'Ceci est une démonstration : rien n’a été envoyé ni enregistré.';
      status.append(strong, recap, demo);
      status.focus({ preventScroll: true });
      status.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }, 600);
  });
}

/* ------------------------------------------------------------------ */
/* Scène three.js : braises qui montent et fumée légère                 */
/* ------------------------------------------------------------------ */
function initScene(THREE, canvas, section) {
  if (!canvas || !section) return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  } catch {
    return;
  }
  const pr = Math.min(window.devicePixelRatio || 1, 1);
  renderer.setPixelRatio(pr);
  renderer.setClearColor(0x000000, 0);
  document.documentElement.classList.add('has-3d');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  const count = 320;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 20;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 2] = -6 + Math.random() * 9;
    seeds[i * 4] = 0.35 + Math.random() * 0.9; // vitesse
    seeds[i * 4 + 1] = 0.4 + Math.random() * 1.2; // taille
    seeds[i * 4 + 2] = Math.random(); // phase
    seeds[i * 4 + 3] = Math.random(); // teinte
  }
  const uniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uPR: { value: pr },
  };

  const embersGeo = new THREE.BufferGeometry();
  embersGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  embersGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const embers = new THREE.Points(embersGeo, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime;
      uniform float uScroll;
      uniform float uPR;
      uniform vec2 uMouse;
      attribute vec4 aSeed;
      varying float vAlpha;
      varying float vHue;
      void main() {
        vec3 p = position;
        float t = uTime * aSeed.x * 0.7 * (1.0 + uScroll * 2.5) + aSeed.z * 20.0;
        p.y = mod(position.y + 7.0 + t, 14.0) - 7.0;
        p.x += sin(t * 0.8 + aSeed.z * 6.2831) * 0.5 + sin(uTime * 0.3 + aSeed.z * 4.0) * 0.3;
        vec2 d = p.xy - uMouse * vec2(8.0, 5.0);
        float push = exp(-dot(d, d) * 0.3);
        p.xy += normalize(d + 0.0001) * push * 1.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float life = (p.y + 7.0) / 14.0;
        float flicker = 0.55 + 0.45 * sin(uTime * 4.0 * aSeed.x + aSeed.z * 40.0);
        vAlpha = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.5, 1.0, life)) * flicker;
        vHue = aSeed.w;
        gl_PointSize = aSeed.y * 28.0 * uPR * (1.0 - life * 0.6) / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha;
      varying float vHue;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 col = mix(vec3(1.0, 0.38, 0.1), vec3(1.0, 0.75, 0.38), vHue);
        gl_FragColor = vec4(col * (0.8 + a), a * a * vAlpha);
      }`,
  }));

  const smoke = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uScroll;
      uniform vec2 uMouse;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main() {
        vec2 p = vUv * vec2(3.2, 2.0);
        p.y -= uTime * 0.05 * (1.0 + uScroll * 2.0);
        p.x += uMouse.x * 0.12 + sin(uTime * 0.05) * 0.3;
        float n = fbm(p + fbm(p + uTime * 0.03));
        float mask = smoothstep(0.0, 0.45, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y)) * (1.0 - abs(vUv.x - 0.5) * 1.3);
        float a = smoothstep(0.45, 0.85, n) * mask * (0.13 + uScroll * 0.08);
        vec3 col = mix(vec3(0.62, 0.56, 0.52), vec3(0.95, 0.5, 0.25), (1.0 - vUv.y) * 0.5);
        gl_FragColor = vec4(col, a);
      }`,
  }));
  smoke.position.z = -5;
  scene.add(smoke, embers);

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', (e) => {
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const state = sceneState;
  let last = performance.now();
  let elapsed = 0;
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;
    mouse.x += (mouse.tx - mouse.x) * 0.04;
    mouse.y += (mouse.ty - mouse.y) * 0.04;
    uniforms.uTime.value = elapsed;
    uniforms.uMouse.value.set(mouse.x, mouse.y);
    uniforms.uScroll.value += (state.scrollTarget - uniforms.uScroll.value) * 0.08;
    camera.position.x = mouse.x * 0.6;
    camera.position.y = mouse.y * 0.4 - uniforms.uScroll.value * 1.5;
    camera.lookAt(0, -uniforms.uScroll.value * 1.5, 0);
    renderer.render(scene, camera);
  };

  const update = () => {
    const run = state.visible && !document.hidden;
    if (run) last = performance.now();
    renderer.setAnimationLoop(run ? frame : null);
  };
  new IntersectionObserver(([entry]) => { state.visible = entry.isIntersecting; update(); }).observe(section);
  document.addEventListener('visibilitychange', update);
  update();
  return state;
}

/* ------------------------------------------------------------------ */
/* Défilement fluide et scènes pilotées par le défilement               */
/* ------------------------------------------------------------------ */
function initMotion() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Défilement fluide discret, seulement à la souris (pas au doigt).
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  if (Lenis && !touch) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.13, syncTouch: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  // Les épinglages commencent sous l'en-tête collant.
  const sousEntete = () => `top ${header ? header.offsetHeight : 0}px`;

  const words = gsap.utils.toArray('.hero__words .w');
  const trait = document.querySelector('.ardoise__trait path');
  let traitLen = 0;
  try { traitLen = trait.getTotalLength(); } catch { /* carte masquée en mode maquette */ }
  gsap.set(trait, { strokeDasharray: traitLen, strokeDashoffset: traitLen });

  const mm = gsap.matchMedia();

  /* --- Grand écran : épinglages courts (aucun sous 900 px) --- */
  mm.add('(min-width: 900px)', () => {
    // Les mots dérivent légèrement avec la souris.
    const driftX = gsap.quickTo('.hero__words', 'x', { duration: 1.2, ease: 'power3' });
    const driftY = gsap.quickTo('.hero__words', 'y', { duration: 1.2, ease: 'power3' });
    const onMove = (e) => {
      driftX((e.clientX / window.innerWidth - 0.5) * -30);
      driftY((e.clientY / window.innerHeight - 0.5) * -20);
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // Accueil : les mots se rassemblent dans le feu ; le titre reste lisible.
    gsap.timeline({
      scrollTrigger: {
        trigger: '.hero',
        start: sousEntete,
        end: '+=50%',
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
        onUpdate: (self) => { sceneState.scrollTarget = self.progress; },
      },
    })
      .to(words, {
        x: (i, el) => (window.innerWidth / 2 - (el.offsetLeft + el.offsetWidth / 2)) * 0.9,
        y: (i, el) => (window.innerHeight * 0.62 - (el.offsetTop + el.offsetHeight / 2)) * 0.9,
        scale: 0.25,
        opacity: 0,
        ease: 'power2.in',
        stagger: 0.03,
      }, 0)
      .to('.hero__inner', { yPercent: -6, ease: 'none' }, 0)
      .to('.hero__glow', { scale: 1.5, opacity: 1, ease: 'none' }, 0)
      .to('.hero__scroll', { opacity: 0, duration: 0.2 }, 0);

    return () => window.removeEventListener('pointermove', onMove);
  });

  // Carte : l'ardoise se pose, les plats s'écrivent, le trait de craie se trace.
  gsap.timeline({ scrollTrigger: { trigger: '.ardoise', start: 'top 80%' } })
    .from('.ardoise', { rotate: -2, y: 30, scale: 0.97, ease: 'power2.out', duration: 0.8 }, 0)
    .from('.plat', { autoAlpha: 0, x: 24, stagger: 0.12, duration: 0.6, ease: 'power2.out' }, 0.15)
    .to(trait, { strokeDashoffset: 0, duration: 0.6, ease: 'power1.inOut' }, '>-0.2');

  mm.add('(min-width: 900px) and (min-height: 700px)', () => {
    // Producteurs : défilement horizontal court.
    const section = document.querySelector('.producteurs');
    if (!section.offsetParent) return undefined; // section masquée (maquette) : pas d'épinglage
    const piste = section.querySelector('.piste');
    section.classList.add('is-horizontal');
    const distance = () => Math.max(0, piste.scrollWidth - window.innerWidth);
    gsap.to(piste, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: sousEntete,
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    return () => section.classList.remove('is-horizontal');
  });

  /* --- Petit écran : flux normal, simples apparitions --- */
  mm.add('(max-width: 899px), (max-height: 699px)', () => {
    gsap.utils.toArray('.prod, .prod-photo').forEach((el) => {
      gsap.from(el, { autoAlpha: 0, y: 30, duration: 0.7, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' } });
    });
  });

  /* --- La maison : la phrase s'allume mot à mot --- */
  const maisonSplit = SplitText.create('.maison__titre', { type: 'words' });
  gsap.fromTo(maisonSplit.words, { opacity: 0.45 }, {
    opacity: 1,
    stagger: 0.1,
    ease: 'none',
    scrollTrigger: { trigger: '.maison__titre', start: 'top 85%', end: 'bottom 55%', scrub: true },
  });
  gsap.fromTo('.maison__big', { xPercent: 5 }, {
    xPercent: -45,
    ease: 'none',
    scrollTrigger: { trigger: '.maison', start: 'top bottom', end: 'bottom top', scrub: true },
  });
  gsap.from('.principes li', {
    y: 40,
    autoAlpha: 0,
    duration: 0.8,
    stagger: 0.1,
    ease: 'power2.out',
    scrollTrigger: { trigger: '.principes', start: 'top 88%' },
  });

  /* --- Bandeau : une ligne qui glisse --- */
  gsap.fromTo('.defile__ligne', { xPercent: 0 }, {
    xPercent: -30,
    ease: 'none',
    scrollTrigger: { trigger: '.defile', start: 'top bottom', end: 'bottom top', scrub: true },
  });

  /* --- Titres : révélation par lignes --- */
  document.querySelectorAll('.carte__intro h2, .producteurs__tete h2, .avis h2, .infos h2, .reserver__texte h2').forEach((h) => {
    SplitText.create(h, {
      type: 'lines',
      mask: 'lines',
      autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, {
        yPercent: 105,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
        scrollTrigger: { trigger: h, start: 'top 90%' },
      }),
    });
  });

  /* --- Réserver --- */
  gsap.from('.resa > *', {
    autoAlpha: 0,
    y: 20,
    duration: 0.6,
    stagger: 0.04,
    ease: 'power2.out',
    scrollTrigger: { trigger: '.resa', start: 'top 85%' },
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}

// Toutes les informations de l’entreprise et les textes du site sont centralisés ici.
export const company = {
  brand: 'Axion Studio',
  tradeName: 'axionstudio',
  owner: 'Arthur Champagne-Forterre',
  email: 'contact@axionstudio.fr',
  phone: '06 48 61 23 50',
  phoneHref: '+33648612350',
  city: 'Montlignon (95)',
  siege: '5 allée des Pommiers, 95680 Montlignon, France',
  domain: 'axionstudio.fr',
  siret: "En cours d’attribution",
  // Profils publics de l'entreprise (LinkedIn, fiche Google Business, Malt…) : repris par Google et les IA (sameAs).
  // Ajouter chaque adresse dès que le profil existe, avec le même nom et la même description que le site.
  profils: [],
  // Page de réservation Google Agenda de l'audit gratuit (Planning de rendez-vous). Vide : les boutons mènent au formulaire.
  rdv: '',
  delai: '24 heures ouvrées',   // délai de réponse annoncé partout (contact, assistant, bandeaux)
  host: 'Hostinger International Ltd., 61 Lordou Vironos Street, 6023 Larnaca, Chypre (hostinger.fr)',
}

// Menu principal : l'essentiel seulement. Les autres pages sont dans le pied de page (footerNav).
export const nav = [
  { to: '/services/', label: 'Services' },
  { to: '/tarifs/', label: 'Tarifs' },
  { to: '/exemples/', label: 'Exemples' },
  { to: '/a-propos/', label: 'À propos' },
]

export const footerNav = [
  { to: '/methode/', label: 'Comment ça se passe' },
  { to: '/realisations/', label: 'Réalisations' },
  { to: '/blog/', label: 'Blog' },
  { to: '/faq/', label: 'Questions fréquentes' },
  { to: '/securite/', label: 'Sécurité et données' },
  { to: '/contact/', label: 'Contact' },
]

export const services = [
  {
    slug: 'workflows',
    title: 'Workflows automatisés',
    simple: 'Les tâches répétitives',
    short: 'Relances, factures, saisies, récapitulatifs : ces tâches se font seules, 24 h/24.',
    intro: "Ce que vous refaites chaque semaine à l’identique peut se faire tout seul : relancer une facture, recopier une commande, envoyer un récapitulatif. Vous récupérez ce temps, chaque semaine.",
    includes: [
      'On regarde ensemble comment vous faites aujourd’hui',
      'Tests sur vos vrais cas avant la mise en route',
      'Vous êtes prévenu si quelque chose bloque',
      'Une notice simple, en français, pour comprendre et modifier',
    ],
    // examples[0] est l’exemple concret affiché sur /services/ ; les autres servent à llms-full.txt.
    examples: ['Une facture arrive à échéance : un rappel poli part tout seul, puis une relance plus ferme si elle reste impayée. Vous n’avez plus à y penser.', 'Les commandes reçues par e-mail s’ajoutent seules dans votre tableur', 'Le récapitulatif des ventes de la semaine arrive seul dans votre boîte mail'],
  },
  {
    slug: 'agenda',
    title: 'Agenda et emploi du temps',
    simple: 'L’agenda et les rendez-vous',
    short: 'Rendez-vous, plannings d’équipe, rappels et créneaux protégés : votre semaine s’organise toute seule.',
    intro: "Caler les rendez-vous, déplacer un créneau, prévenir l’équipe, rappeler les clients : la gestion de l’agenda se fait toute seule. Vos clients réservent un créneau libre, chacun reçoit le bon rappel et votre planning reste à jour.",
    includes: [
      'Prise de rendez-vous en ligne selon vos vraies disponibilités',
      'Rappel au client la veille, par e-mail ou SMS',
      'Planning de l’équipe mis à jour à chaque changement',
      'Le programme du jour envoyé chaque matin',
    ],
    examples: ['Un client annule : le créneau se libère et la place est proposée au client suivant. Vous n’avez rien à faire.', 'Les interventions de la semaine réparties dans l’agenda de chaque technicien', 'Chaque matin, le programme du jour avec adresses et documents à préparer'],
  },
  {
    slug: 'integrations',
    title: "Intégration d’outils",
    simple: 'Vos logiciels reliés entre eux',
    short: 'Fichier clients, tableur, messagerie, agenda, facturation : vos logiciels se parlent, vous ne recopiez plus rien.',
    intro: "Vos logiciels ne se parlent pas, alors vous recopiez les mêmes informations à plusieurs endroits. Je les relie entre eux : ce que vous saisissez une fois est à jour partout.",
    includes: [
      'La liste de vos logiciels et de ce que vous recopiez',
      'Le lien entre eux, dans un sens ou dans les deux',
      'Une vérification des doublons et des informations manquantes',
    ],
    examples: ['Vous ajoutez un nouveau client : sa fiche se crée toute seule dans votre logiciel de facturation.', 'Les rendez-vous pris en ligne arrivent dans l’agenda partagé', 'Les paiements reçus mettent à jour le tableau de trésorerie'],
  },
  {
    slug: 'ia',
    title: 'Intelligence artificielle',
    simple: 'L’IA pour lire et trier',
    short: "Trier vos e-mails, lire vos factures, préparer des brouillons de réponse que vous relisez.",
    intro: "Pour une TPE ou une PME, l’intelligence artificielle sert quand il faut lire un texte : trier des e-mails, relever le montant d’une facture, préparer un premier jet de réponse. Elle prépare le travail, vous validez quand c’est nécessaire.",
    includes: [
      'Lecture de factures, d’e-mails ou de formulaires',
      'Brouillons de réponses que vous relisez avant envoi',
      'Un assistant qui répond à partir de vos propres documents',
      'Attention portée à la confidentialité de vos données',
    ],
    examples: ['Une facture fournisseur arrive par e-mail : elle est lue et son montant s’ajoute dans votre tableau de suivi.', 'Les e-mails entrants classés par type de demande', 'Un brouillon de réponse aux questions que vos clients posent souvent'],
  },
  {
    slug: 'sites-web',
    title: 'Sites web',
    simple: 'Votre site web',
    short: 'Un site vitrine rapide et clair, lisible sur téléphone, relié à vos outils.',
    intro: "Pour une TPE ou une PME, un site vitrine sert à être trouvé et contacté. Je crée des sites rapides, clairs sur téléphone et faciles à mettre à jour. Les demandes de vos visiteurs arrivent directement dans vos outils.",
    includes: [
      'Les pages et les textes, préparés avec vous',
      'Un design sur mesure, pensé pour le téléphone',
      'Un formulaire de contact relié à votre messagerie ou à votre fichier clients',
      'La mise en ligne, le nom de domaine et les mentions légales',
    ],
    examples: ['Un visiteur remplit le formulaire de devis : sa demande arrive directement dans votre fichier clients.', 'Un site vitrine de 4 à 8 pages', 'Une page de prise de rendez-vous reliée à votre agenda'],
  },
]

export const tools = ['n8n', 'Make', 'Zapier', 'Google Workspace', 'Microsoft 365', 'Notion', 'Airtable', 'HubSpot', 'Pipedrive', 'Brevo', 'Stripe', 'API OpenAI et Anthropic']

export const useCases = [
  { sector: 'Artisan du bâtiment', task: 'Demandes de devis', before: 'Les demandes arrivent par le site, par e-mail et par téléphone. Vous les recopiez dans un carnet, puis rédigez chaque devis de zéro.', after: 'Chaque demande crée une fiche client, un brouillon de devis est préparé à partir de vos tarifs et vous êtes prévenu sur votre téléphone.', gain: '2 à 3 h par semaine' },
  { sector: 'Services à domicile', task: 'Planning et rendez-vous', before: 'Vous calez les rendez-vous par téléphone, recopiez chaque intervention dans l’agenda et envoyez le planning à l’équipe par message, puis tout est à refaire au moindre changement.', after: 'Le client choisit un créneau libre, l’intervention arrive dans l’agenda du bon technicien, chacun reçoit son planning à jour et le client un rappel la veille.', gain: '2 h par semaine' },
  { sector: 'Cabinet de conseil', task: 'Factures fournisseurs', before: 'Les PDF s’accumulent dans la boîte mail et sont classés à la main en fin de mois, avant d’être envoyés au comptable.', after: 'Chaque facture est lue, renommée, rangée dans le bon dossier et ses montants sont reportés dans le tableau de suivi partagé avec le comptable.', gain: '1 à 2 h par semaine' },
  { sector: 'Boutique en ligne', task: 'Suivi des commandes', before: 'Vous exportez les commandes, mettez à jour le stock dans un tableur et répondez aux clients qui demandent où en est leur colis.', after: 'Le stock se met à jour à chaque vente, le client reçoit son numéro de suivi automatiquement et vous recevez une alerte quand un produit passe sous le seuil.', gain: '3 à 4 h par semaine' },
  { sector: 'Agence immobilière', task: 'Qualification des contacts', before: 'Les demandes des portails d’annonces arrivent en vrac, et il faut les trier et rappeler chaque contact pour connaître son projet.', after: 'Chaque demande est classée (achat, location, estimation), un e-mail de bienvenue pose les premières questions et le contact arrive qualifié dans le CRM.', gain: '2 h par semaine' },
  { sector: 'Indépendant', task: 'Reporting et relances', before: 'Le lundi matin, vous assemblez les chiffres de trois outils et relancez les factures en retard une par une.', after: 'Le récapitulatif arrive seul dans votre boîte mail et les relances partent automatiquement, avec un ton que vous avez choisi.', gain: '1 h 30 par semaine' },
]

// text : ce qui se passe ; detail : ce que le client a à faire (affiché sur /methode/, repris dans llms-full.txt).
export const steps = [
  { title: 'Audit', duration: '30 min offertes', text: 'Un appel en visio ou par téléphone. Je vous dis ce qui peut être automatisé, ce qui ne vaut pas la peine de l’être, et par quoi commencer.', detail: 'Vous me décrivez votre semaine type et les logiciels que vous utilisez.' },
  { title: 'Proposition', duration: 'sous 72 h', text: 'Vous recevez un document clair : ce qui sera fait, le prix au forfait, le délai et le temps gagné estimé.', detail: 'Vous lisez et vous décidez. Sans engagement, sans relance insistante.' },
  { title: 'Mise en place', duration: '1 à 4 semaines', text: 'Je construis, je teste sur vos vrais cas avec vous, puis je mets en route.', detail: 'Vous me donnez accès aux outils concernés (vous pouvez retirer ces accès à tout moment) et quelques exemples réels : e-mails, factures. Vous validez chaque étape avant qu’elle touche vos clients.' },
  { title: 'Suivi', duration: '1 mois inclus', text: 'Je vous montre comment tout fonctionne, je vous remets une notice simple et j’ajuste ce qui doit l’être pendant un mois.', detail: 'Vous utilisez, et vous me dites ce qui ne va pas. Ensuite, vous êtes autonome ou vous choisissez le suivi mensuel.' },
]

export const offers = [
  { name: 'Audit', price: 'Offert', unit: '30 minutes', text: 'Pour savoir, avant de décider, ce qui peut se faire tout seul chez vous.', items: ['Un appel, en visio ou par téléphone', 'La liste des tâches à automatiser', 'Par quoi commencer'], cta: 'Audit gratuit' },
  { name: 'Projet', from: true, price: '150 €', unit: 'au forfait, prix exact sur devis', text: 'Pour automatiser une tâche, relier vos logiciels ou créer votre site. Livré prêt à servir.', items: ['Proposition et prix écrits sous 72 h', 'Construit et testé sur vos données', 'Mode d’emploi et 1 mois de suivi inclus'], cta: 'Demander un devis', featured: true },
  { name: 'Suivi mensuel', from: true, price: '250 €', unit: 'par mois, sans engagement', text: 'Pour ceux qui ont déjà des automatisations et veulent les faire évoluer.', items: ['Surveillance et réparation en cas de panne', 'Petites modifications incluses', 'Un point chaque mois sur la suite'], cta: 'En parler' },
]

export const faq = [
  { q: 'Je ne suis pas à l’aise avec la technique, est-ce un problème ?', a: 'Non. Vous m’expliquez votre travail avec vos mots, je m’occupe de la technique. Le mode d’emploi est écrit simplement, pour quelqu’un qui n’est pas informaticien.' },
  { q: 'Combien ça coûte ?', a: 'Un projet démarre à 150 € au forfait, le suivi mensuel à 250 € par mois. Le prix exact est fixé après l’audit gratuit, avant que vous vous engagiez. TVA non applicable (article 293 B du CGI).' },
  { q: 'Combien de temps faut-il pour mettre en place une automatisation ?', a: 'Une à deux semaines pour une automatisation simple. En général trois à quatre semaines quand il faut relier plusieurs logiciels ou utiliser l’IA, tests compris.' },
  { q: 'Faut-il changer de logiciels ?', a: 'Non, je pars de ceux que vous utilisez déjà : e-mail, agenda, tableur, facturation. Pour les relier, j’utilise le plus souvent n8n, Make ou Zapier, des services qui font passer les informations d’un logiciel à l’autre. Je ne propose un nouvel outil que s’il fait vraiment gagner du temps.' },
  { q: 'Que se passe-t-il si une automatisation tombe en panne ?', a: 'Une alerte est envoyée dès qu’une erreur se produit. Pendant le mois de suivi inclus, je répare sans frais. Ensuite, vous choisissez le suivi mensuel ou vous faites appel à moi au cas par cas.' },
  { q: 'Que deviennent mes données ?', a: 'Les automatisations tournent sur vos comptes, à votre nom. Avant d’utiliser une IA, je vérifie avec vous ce qui lui est envoyé et je privilégie les services qui n’utilisent pas vos données pour entraîner leurs modèles. Je ne garde rien après le projet.' },
  { q: 'Travaillez-vous à distance ?', a: 'Oui, la plupart des projets se font entièrement à distance, partout en France. Je me déplace aussi en Île-de-France, notamment dans le Val-d’Oise, quand c’est utile.' },
  { q: 'Travaillez-vous avec les particuliers ?', a: 'Non, uniquement avec les professionnels : entreprises, indépendants, professions libérales et associations, pour leur activité. Les conditions générales de vente sont écrites pour ce cadre.' },
]

// Liste interactive de la page d’accueil : durées moyennes indicatives, en minutes par semaine.
// day : 0 = lundi … 4 = vendredi (place dans la semaine type de l’accueil)
export const tasks = [
  { label: 'Recopier les commandes dans le tableur', minutes: 45, preset: true, day: 0 },
  { label: 'Relancer les factures impayées', minutes: 30, preset: true, day: 1 },
  { label: 'Répondre aux mêmes questions par e-mail', minutes: 60, preset: true, day: 2 },
  { label: 'Préparer le reporting du lundi', minutes: 40, preset: false, day: 0 },
  { label: 'Classer les justificatifs et factures', minutes: 35, preset: false, day: 3 },
  { label: 'Saisir les rendez-vous dans l’agenda', minutes: 20, preset: false, day: 4 },
  { label: 'Refaire le planning de la semaine', minutes: 45, preset: false, day: 0 },
]

// ——— Confiance ———

export const identity = [
  ['Entreprise', 'Axion Studio (nom commercial « axionstudio »)'],
  ['Dirigeant', 'Arthur Champagne-Forterre'],
  ['Statut', 'Entrepreneur individuel, micro-entreprise'],
  ['Déclaration', 'Guichet unique de l’INPI, novembre 2026'],
  ['SIRET', "En cours d’attribution"],
  ['Siège', '5 allée des Pommiers, 95680 Montlignon (Val-d’Oise)'],
  ['TVA', 'Non applicable, art. 293 B du CGI'],
]

export const guarantees = [
  { title: 'Audit gratuit, sans engagement', text: '30 minutes pour savoir ce qui peut être automatisé. Si rien ne vaut la peine, je vous le dis.' },
  { title: 'Prix fixé avant de commencer', text: 'Un forfait écrit, jamais à l’heure. Il ne bouge pas en cours de projet.' },
  { title: 'Rien ne part sans votre accord', text: 'Chaque automatisation est testée avec vous avant de toucher vos clients.' },
  { title: 'Vous gardez tout', text: 'Comptes, automatisations et mode d’emploi en mots simples sont à votre nom. Rien ne s’arrête si nous cessons de travailler ensemble.' },
  { title: 'Vos outils, pas les miens', text: 'Je pars de ce que vous utilisez déjà. Je ne vends ni logiciel ni abonnement maison.' },
  { title: 'Un mois de suivi inclus', text: 'Les corrections après la mise en route sont comprises dans le prix.' },
]

export const notDoing = [
  'Je ne vous vends pas un logiciel ni un abonnement maison.',
  'Je n’automatise pas une tâche si le gain ne justifie pas le coût : je vous le dis à l’audit.',
  'Je n’envoie pas vos données sensibles à une IA sans votre accord explicite.',
  'Je ne facture pas à l’heure et je n’ajoute pas de frais en cours de route.',
]

export const security = [
  { title: 'Vos comptes restent à vous', text: 'Tout est ouvert à votre nom : les outils, les accès, les automatisations. Vous pouvez tout arrêter quand vous voulez.' },
  { title: 'Des accès que vous pouvez retirer', text: 'Je demande seulement les accès utiles au projet, que vous pouvez me retirer en un clic. À la fin, je les supprime moi-même, avec les données de test.' },
  { title: 'L’IA, utilisée prudemment', text: 'L’IA ne reçoit que les informations utiles à la tâche. Je privilégie les offres pour professionnels, qui ne réutilisent pas vos données pour améliorer leur IA. Rien de sensible ne part sans votre accord.' },
  { title: 'Vos données en Europe si besoin', text: 'Quand vos données le demandent, les automatisations peuvent tourner sur un serveur situé dans l’Union européenne, sous votre contrôle.' },
  { title: 'Pas de panne silencieuse', text: 'Si une automatisation échoue, vous êtes prévenu. Aucune donnée ne se perd sans que vous le sachiez.' },
]

// Démonstration interactive de la page d’accueil (données fictives).
export const demo = {
  email: {
    from: 'Claire Martin <c.martin@exemple.fr>',
    subject: 'Demande de devis rénovation salle de bain',
    body: 'Bonjour, nous souhaiterions refaire notre salle de bain (environ 6 m²) à Taverny, si possible avant l’été. Pouvez-vous me rappeler au 06 00 00 00 00 ? Merci, Claire Martin',
  },
  steps: ['E-mail reçu dans la boîte de contact', 'Lecture par l’IA : nom, téléphone, ville, besoin, délai', 'Fiche client créée automatiquement', 'Brouillon de réponse préparé', 'Vous êtes prévenu sur votre téléphone'],
  record: [['Nom', 'Claire Martin'], ['Téléphone', '06 00 00 00 00'], ['Ville', 'Taverny'], ['Besoin', 'Rénovation salle de bain, 6 m²'], ['Délai', 'Avant l’été'], ['Statut', 'À rappeler']],
  reply: 'Bonjour Madame Martin, merci pour votre demande concernant la rénovation de votre salle de bain à Taverny. Je vous rappelle demain dans la matinée pour en parler. Bien cordialement.',
}

// Extrait type de proposition commerciale (page Méthode).
export const proposalSample = {
  client: 'Exemple : cabinet de conseil, 4 personnes',
  problem: 'Environ 2 heures par semaine à classer les factures fournisseurs et à les transmettre au comptable.',
  solution: ['Lecture automatique des factures reçues par e-mail', 'Renommage et classement dans le dossier partagé', 'Report des montants dans le tableau de suivi', 'Envoi mensuel du récapitulatif au comptable'],
  tools: 'Votre messagerie, votre Google Drive, un tableur partagé, n8n',
  delay: '2 semaines, tests compris',
  price: 'Forfait indiqué ici, TVA non applicable',
  gain: 'Environ 90 heures par an',
}

// Pages « Automatisation pour … » (une par métier visé, /automatisation/<slug>).
// Gains en ordre de grandeur, repris des cas types ci-dessus ; outils cités comme exemples courants du métier.
// naf : codes d'activité du métier (sert à relier un prospect du workflow n8n à sa page).
export const metiers = [
  {
    slug: 'artisans-batiment',
    nom: 'Artisans du bâtiment',
    title: 'Automatisation pour les artisans du bâtiment',
    seoTitle: 'Automatisation pour artisans du bâtiment',
    description: 'Axion Studio automatise l’administratif des artisans du bâtiment : devis rangés et relancés, factures impayées, rendez-vous dans l’agenda. Audit gratuit.',
    cible: 'Plombiers, chauffagistes, électriciens, menuisiers, peintres, couvreurs',
    naf: ['43.22A', '43.22B', '43.21A', '43.32A', '43.34Z', '43.91B', '41.20A'],
    probleme: "Sur le chantier toute la journée, vous faites les devis, les relances et les factures le soir ou le week-end. Une bonne partie de ce travail peut se faire sans vous.",
    reponse: "Axion Studio automatise l’administratif des artisans du bâtiment : plombiers, électriciens, menuisiers, peintres et couvreurs. Chaque demande de devis arrive rangée avec un brouillon à relire, les devis non signés et les factures impayées sont relancés seuls, et les rendez-vous arrivent dans votre agenda, sans changer de logiciel.",
    taches: [
      { titre: "Demandes de devis", texte: "Chaque demande (site, e-mail, formulaire) crée une fiche client avec le besoin, l’adresse et le délai. Un brouillon de devis est prêt à partir de vos tarifs, et vous êtes prévenu sur votre téléphone." },
      { titre: "Relance des devis non signés", texte: "Sans réponse après quelques jours, le client reçoit une relance polie, avec vos mots. Vous ne relancez plus de mémoire." },
      { titre: "Factures impayées", texte: "Les factures en retard sont relancées à date fixe. Si le retard dure, vous êtes prévenu et vous gérez les cas délicats." },
      { titre: "Rendez-vous et interventions", texte: "Les rendez-vous pris en ligne arrivent dans votre agenda, et le client reçoit un rappel la veille." },
    ],
    exemple: { avant: 'Les demandes arrivent par le site, par e-mail et par téléphone. Vous les recopiez dans un carnet, puis rédigez chaque devis de zéro.', apres: 'Chaque demande crée une fiche client, un brouillon de devis est préparé à partir de vos tarifs et vous êtes prévenu sur votre téléphone.', gain: '2 à 3 h par semaine' },
    outils: ['Gmail ou Outlook', 'Google Agenda', 'logiciel de devis et factures (Obat, Tolteck, Batappli…)', 'tableur', 'formulaire du site'],
    articles: ['planning-equipe-automatiser', 'n8n-c-est-quoi', "devis-artisan-automatiser", "relances-factures-impayees"],
    etapes: ["Dimanche soir, un client remplit le formulaire de votre site : salle de bain à refaire, photos, code postal.", "Sa fiche client se crée seule, avec l’adresse et le délai. Il reçoit un accusé de réception.", "Un brouillon de devis est prêt, à partir de vos tarifs habituels : déplacement, main-d’œuvre, fournitures.", "Vous êtes prévenu sur votre téléphone. Lundi, vous relisez, ajustez après la visite et envoyez.", "Sans réponse après quelques jours, une relance polie part. Devis signé : la facture d’acompte est préparée."],
    audit: ["D’où arrivent vos demandes de devis (site, e-mail, annuaires, téléphone) et combien par semaine.", "Le logiciel de devis et de factures que vous utilisez, et ce qu’il sait déjà faire seul.", "Le temps passé le soir et le week-end sur l’administratif.", "Les factures en retard aujourd’hui et la façon dont vous les relancez."],
    limites: ["Le prix final après la visite du chantier : il dépend de ce que vous voyez sur place.", "Les échanges délicats : client mécontent, litige.", "L’envoi du devis : rien ne part chez le client sans votre relecture."],
    faq: [
      { q: "Faut-il changer de logiciel de devis ?", a: "Non. Je relie votre logiciel actuel à votre messagerie et à votre agenda. Je ne propose un nouvel outil que s’il vous fait vraiment gagner du temps." },
      { q: "Le devis part-il tout seul chez le client ?", a: "Non. Le brouillon est prêt, mais c’est vous qui le relisez et l’envoyez. Rien ne part sans votre accord." },
      { q: "Je reçois surtout des appels, est-ce utile quand même ?", a: "Oui, si une partie des demandes arrive par écrit (site, e-mail, annuaires). Après un appel, vous remplissez un petit formulaire et la suite se fait seule." },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit de 30 minutes, avant de commencer.' },
      { q: "Mes données restent-elles chez moi ?", a: "Oui. Tout tourne sur vos comptes (messagerie, agenda, tableur) et vous pouvez couper les accès à tout moment." },
    ],
  },
  {
    slug: 'experts-comptables',
    nom: 'Experts-comptables',
    title: 'Automatisation pour les cabinets d’expertise comptable',
    seoTitle: 'Automatisation cabinet d’expertise comptable',
    description: 'Axion Studio automatise les cabinets d’expertise comptable : collecte des justificatifs, relances, lecture des factures, suivi des échéances. Audit gratuit.',
    cible: 'Cabinets d’expertise comptable, commissaires aux comptes, gestionnaires de paie',
    naf: ['69.20Z'],
    probleme: "En période fiscale, vos collaborateurs passent des heures à réclamer des pièces et à relancer. Ce travail est le même d’un client à l’autre : il peut se faire seul.",
    reponse: "Axion Studio automatise les tâches répétitives des cabinets d’expertise comptable : collecte des justificatifs, relances, classement des factures. Les pièces manquantes sont réclamées seules, les factures reçues par e-mail sont lues, renommées et rangées dans le bon dossier client, et les questions fréquentes reçoivent un brouillon de réponse que le collaborateur relit.",
    taches: [
      { titre: "Collecte des justificatifs", texte: "À date fixe, chaque client reçoit la liste de ses pièces manquantes et un lien pour les déposer. Les relances suivent seules jusqu’à réception." },
      { titre: "Lecture des factures", texte: "Les factures reçues par e-mail sont lues, renommées et rangées dans le bon dossier client, prêtes pour votre logiciel." },
      { titre: "Questions fréquentes des clients", texte: "Les questions qui reviennent reçoivent un brouillon de réponse. Le collaborateur relit avant d’envoyer." },
      { titre: "Suivi des échéances", texte: "Chaque semaine, un tableau récapitule les dossiers en attente et les échéances proches." },
    ],
    exemple: { avant: 'Les PDF s’accumulent dans la boîte mail et sont classés à la main en fin de mois.', apres: 'Chaque facture est lue, renommée, rangée dans le bon dossier et ses montants sont reportés dans un tableau de suivi.', gain: '1 à 2 h par semaine et par collaborateur concerné' },
    outils: ['Outlook ou Gmail', 'Pennylane, Tiime, Cegid ou ACD selon le cabinet', 'Google Drive, OneDrive ou SharePoint', 'tableur'],
    articles: ["lire-factures-fournisseurs-ia", "facture-electronique-tpe-2026-2027"],
    etapes: ["Le 5 du mois, chaque client reçoit la liste de ses pièces manquantes, avec un lien de dépôt sécurisé.", "Les pièces reçues sont lues, renommées (date, fournisseur, montant) et rangées dans son dossier.", "Toujours rien après 7 jours : une relance part. Après 14 jours, le collaborateur est prévenu.", "Chaque lundi, le collaborateur voit les dossiers complets, incomplets et les échéances proches.", "Les données sont prêtes à importer dans votre logiciel. La validation reste au cabinet."],
    audit: ["Le circuit actuel des pièces : e-mail, portail client, papier, application.", "Votre logiciel de production et ses possibilités d’import ou de connexion.", "Le temps passé par collaborateur sur la collecte et les relances, surtout en période fiscale.", "Les règles du cabinet sur les données clients et l’usage de l’IA."],
    limites: ["La saisie validée, la révision et le conseil : la responsabilité reste au cabinet.", "Les réponses qui engagent le cabinet : l’IA prépare un brouillon, le collaborateur décide.", "Les dossiers inhabituels : ils sont signalés, pas traités seuls."],
    faq: [
      { q: "Les données de nos clients sont-elles en sécurité ?", a: "Tout tourne sur vos comptes, avec des accès limités que vous pouvez couper. Avant d’utiliser un service d’IA, nous vérifions ensemble quelles données lui sont envoyées." },
      { q: "Est-ce compatible avec notre logiciel de production ?", a: "Le plus souvent, oui : par import de fichiers ou par les connexions que propose le logiciel. Je le vérifie pendant l’audit." },
      { q: "L’IA fait-elle la saisie comptable ?", a: "Non, elle prépare : lecture, classement, pré-remplissage. La validation reste au cabinet, qui garde la responsabilité de la tenue." },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit de 30 minutes, avant de commencer.' },
      { q: "Peut-on commencer petit ?", a: "Oui. On choisit une seule tâche, souvent la relance des pièces manquantes. On la met en place, on mesure le temps gagné, puis on décide de la suite." },
      { q: "Et la facture électronique de 2026-2027 ?", a: "Les factures reçues par la plateforme agréée peuvent être récupérées et rangées seules, comme les PDF aujourd’hui. C’est même plus fiable : montant, date et fournisseur arrivent déjà séparés." },
    ],
  },
  {
    slug: 'agences-immobilieres',
    nom: 'Agences immobilières',
    title: 'Automatisation pour les agences immobilières',
    seoTitle: 'Automatisation d’agence immobilière',
    description: "Axion Studio automatise les agences immobilières : contacts des portails triés, visites dans l’agenda, relances acquéreurs et vendeurs. Audit gratuit.",
    cible: 'Agences immobilières, mandataires, administrateurs de biens',
    naf: ['68.31Z'],
    probleme: "Les contacts des portails arrivent en vrac, et il faut rappeler chacun pour connaître son projet. Les bons contacts se perdent au milieu des autres.",
    reponse: "Axion Studio automatise le traitement des contacts et le suivi des mandats dans les agences immobilières. Les demandes des portails sont triées et complétées par un premier e-mail, les visites arrivent dans l’agenda du négociateur, acquéreurs et vendeurs sont relancés à date fixe et les comptes rendus de visite sont préparés.",
    taches: [
      { titre: "Tri des contacts", texte: "Chaque demande est classée (achat, location, estimation). Un e-mail pose les premières questions, et le contact arrive dans votre logiciel avec ses réponses." },
      { titre: "Visites", texte: "Le contact choisit un créneau, la visite arrive dans l’agenda du négociateur et un rappel part la veille." },
      { titre: "Relances", texte: "Acquéreurs sans nouvelles et vendeurs qui attendent des retours sont relancés régulièrement, avec le ton que vous avez choisi." },
      { titre: "Comptes rendus", texte: "Après une visite, le négociateur dicte quelques phrases. Un compte rendu propre est prêt pour le vendeur." },
    ],
    exemple: { avant: 'Les demandes des portails d’annonces arrivent en vrac, et il faut les trier et rappeler chaque contact pour connaître son projet.', apres: 'Chaque demande est classée, un e-mail de bienvenue pose les premières questions et le contact arrive qualifié dans le CRM.', gain: '2 h par semaine' },
    outils: ['portails d’annonces', 'logiciel de transaction (Apimo, Hektor, Netty…)', 'Google Agenda ou Outlook', 'Gmail ou Outlook'],
    articles: ["ia-donnees-clients-regles", "rgpd-automatisation-tpe", "agent-ia-n8n"],
    etapes: ["22 h : un contact arrive d’un portail pour un trois-pièces.", "La demande est classée (achat, location ou estimation) et envoyée au bon négociateur.", "Le contact reçoit tout de suite un e-mail : budget, financement, délai, critères.", "Ses réponses complètent sa fiche dans votre logiciel, et il choisit un créneau de visite.", "Le matin, le négociateur trouve des contacts triés et les visites déjà dans son agenda, avec un rappel prévu la veille."],
    audit: ["Le nombre de demandes reçues des portails et le délai moyen avant rappel.", "Votre logiciel de transaction et la façon dont les contacts y entrent aujourd’hui.", "La prise de rendez-vous de visite et les absences.", "Les relances des acquéreurs et des vendeurs : qui les fait, quand, avec quels mots."],
    limites: ["La visite, la négociation et le conseil au vendeur.", "Les messages aux clients dans une situation délicate.", "Le choix des biens à proposer : c’est le métier du négociateur."],
    faq: [
      { q: "Est-ce compatible avec notre logiciel de transaction ?", a: "Je le vérifie pendant l’audit. La plupart des logiciels reçoivent les contacts par e-mail ou par une connexion prévue pour ça." },
      { q: 'Les contacts reçoivent-ils des messages robotiques ?', a: 'Non. Les messages sont écrits avec vous, dans votre ton, et restent courts. Les cas particuliers reviennent à un négociateur.' },
      { q: 'Combien de temps pour la mise en place ?', a: 'Une à deux semaines pour une première automatisation, tests compris.' },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit.' },
      { q: "Et le RGPD pour les contacts des portails ?", a: "Ces personnes vous ont écrit : vous pouvez donc leur répondre. Leurs données restent dans vos outils, et la durée de conservation est réglée avec vous." },
    ],
  },
  {
    slug: 'boutiques-en-ligne',
    nom: 'Boutiques en ligne',
    title: 'Automatisation pour les boutiques en ligne',
    seoTitle: 'Automatisation pour boutiques en ligne',
    description: 'Axion Studio automatise les boutiques Shopify, WooCommerce ou PrestaShop : stock, suivi des colis, questions clients, factures. Audit gratuit.',
    cible: 'E-commerçants sur Shopify, WooCommerce, PrestaShop ou une place de marché',
    naf: ['47.91A', '47.91B'],
    probleme: "Après chaque vente : stock, colis, questions des clients. Ces petites tâches reviennent à chaque commande et prennent des heures chaque semaine.",
    reponse: "Axion Studio automatise les tâches répétitives des boutiques en ligne, sur Shopify, WooCommerce ou PrestaShop. Le stock se met à jour à chaque vente, le numéro de suivi part seul, les questions « où en est ma commande ? » reçoivent une réponse et les factures sont préparées pour votre comptable, sans rien ressaisir.",
    taches: [
      { titre: "Stock", texte: "Le stock se met à jour à chaque vente, partout où vous vendez. Vous êtes prévenu quand un produit passe sous le seuil que vous avez choisi." },
      { titre: "Suivi des colis", texte: "Le client reçoit son numéro de suivi automatiquement, puis un message à la livraison." },
      { titre: "Questions des clients", texte: "Les questions « où en est ma commande ? » reçoivent une réponse avec le bon lien de suivi, sans que vous y touchiez." },
      { titre: "Factures et comptabilité", texte: "Chaque semaine, factures et paiements partent chez votre comptable, dans le format qu’il demande." },
    ],
    exemple: { avant: 'Vous exportez les commandes, mettez à jour le stock dans un tableur et répondez aux clients qui demandent où en est leur colis.', apres: 'Le stock se met à jour à chaque vente, le client reçoit son numéro de suivi automatiquement et vous recevez une alerte quand un produit passe sous le seuil.', gain: '3 à 4 h par semaine' },
    outils: ['Shopify, WooCommerce ou PrestaShop', 'Colissimo, Mondial Relay ou autre transporteur', 'Stripe ou PayPal', 'Google Sheets', 'Brevo ou Mailchimp'],
    articles: ["cout-automatisation-petite-entreprise", "n8n-make-zapier-comparatif"],
    etapes: ["Une commande est payée sur votre boutique.", "Le stock baisse partout où vous vendez. Si le produit passe sous votre seuil d’alerte, vous êtes prévenu.", "Le bordereau d’expédition est préparé, et le client reçoit son numéro de suivi dès qu’il existe.", "S’il demande « où en est ma commande ? », il reçoit le bon lien de suivi.", "Chaque semaine, factures et paiements partent chez votre comptable, dans le format qu’il demande."],
    audit: ["Votre boutique (Shopify, WooCommerce, PrestaShop) et vos autres canaux de vente.", "Le nombre de commandes par semaine et le temps passé sur chacune après le paiement.", "Les questions clients les plus fréquentes.", "Ce que votre boutique et vos applications font déjà, pour ne rien payer deux fois."],
    limites: ["Les retours compliqués et les remboursements inhabituels.", "Le choix des produits, des prix et des promotions.", "Les clients mécontents : on vous les signale, vous répondez."],
    faq: [
      { q: "Je vends aussi sur une place de marché, est-ce possible ?", a: "Souvent, oui, si la place de marché permet de s’y connecter. Je le vérifie pendant l’audit." },
      { q: "Faut-il une application payante pour ma boutique ?", a: "Pas forcément. Je pars de ce que votre boutique sait déjà faire. J’ajoute un outil seulement s’il vous fait vraiment gagner du temps." },
      { q: "Que se passe-t-il si une automatisation tombe en panne ?", a: "Chaque automatisation vous prévient en cas d’erreur : rien ne se perd sans que vous le sachiez. Le premier mois de suivi est inclus." },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit.' },
      { q: "Ma boutique est petite, est-ce que ça vaut le coup ?", a: "À partir de quelques commandes par jour, le temps gagné se voit vite. En dessous, l’audit vous dira franchement si ça ne vaut pas encore la peine." },
    ],
  },
  {
    slug: 'professions-liberales',
    nom: 'Professions libérales et cabinets',
    title: 'Automatisation pour les professions libérales',
    seoTitle: 'Automatisation pour professions libérales',
    description: "Axion Studio automatise les professions libérales : rendez-vous et rappels, nouveaux clients, factures et relances, récapitulatif de la semaine. Audit gratuit.",
    cible: 'Consultants, architectes, avocats, coachs, cabinets de conseil, indépendants',
    naf: ['70.22Z', '71.11Z', '69.10Z', '74.90B'],
    probleme: "Seul ou en petite équipe, vous facturez votre temps. Chaque heure passée sur l’administratif est une heure non facturée.",
    reponse: "Axion Studio automatise l’administratif des professions libérales : consultants, architectes, avocats et indépendants. Les rendez-vous arrivent dans l’agenda avec un rappel, un nouveau client reçoit seul sa lettre de mission et la liste des documents, les factures sont préparées et les retards relancés, et le récapitulatif de la semaine arrive dans votre boîte mail.",
    taches: [
      { titre: "Rendez-vous", texte: "Les rendez-vous pris en ligne arrivent dans votre agenda, avec un rappel au client et les documents à préparer." },
      { titre: "Arrivée d’un nouveau client", texte: "Dès qu’un client dit oui, il reçoit la lettre de mission, le questionnaire et la liste des documents à fournir." },
      { titre: "Factures et relances", texte: "Les factures sont préparées à partir de votre suivi d’activité, et les retards sont relancés à date fixe." },
      { titre: "Récapitulatif de la semaine", texte: "Le point de la semaine arrive seul dans votre boîte mail. Plus besoin d’assembler les chiffres de plusieurs outils." },
    ],
    exemple: { avant: 'Le lundi matin, vous assemblez les chiffres de trois outils et relancez les factures en retard une par une.', apres: 'Le récapitulatif arrive seul dans votre boîte mail et les relances partent automatiquement, avec un ton que vous avez choisi.', gain: '1 h 30 par semaine' },
    outils: ['Calendly ou Google Agenda', 'Gmail ou Outlook', 'logiciel de facturation', 'Google Drive ou OneDrive', 'Notion ou tableur'],
    articles: ['intelligence-artificielle-pme-commencer', 'agent-ia-n8n', "chatbot-site-tpe-utile-ou-gadget", "prise-rendez-vous-en-ligne-rappels"],
    etapes: ["Un client accepte votre proposition par e-mail.", "La lettre de mission part pour signature en ligne, avec le questionnaire de démarrage.", "Les documents demandés sont relancés jusqu’à réception, puis rangés dans son dossier, créé automatiquement.", "Le premier rendez-vous lui est proposé selon vos disponibilités, avec un rappel la veille.", "En fin de mois, la facture est préparée à partir de votre suivi d’activité. Les retards sont relancés à date fixe."],
    audit: ["Vos outils : agenda, messagerie, facturation, stockage des documents.", "Le parcours d’un nouveau client, de l’accord au premier rendez-vous.", "Le temps passé chaque semaine sur l’administratif non facturé.", "Les règles de confidentialité de votre profession."],
    limites: ["Le conseil, la relation client et tout ce qui engage votre responsabilité.", "Les informations couvertes par le secret professionnel : jamais envoyées à un service d’IA sans votre accord.", "Les cas particuliers : ils vous sont signalés."],
    faq: [
      { q: "Mes échanges sont confidentiels, est-ce compatible ?", a: "Oui. Tout tourne sur vos comptes, et rien de sensible n’est envoyé à un service d’IA sans votre accord explicite." },
      { q: "Je travaille seul, est-ce rentable ?", a: "C’est souvent là que le gain se voit le plus. L’audit gratuit sert justement à vérifier que le temps gagné vaut le prix." },
      { q: "Faut-il des compétences techniques ?", a: "Non. Vous expliquez comment vous travaillez, je construis, et je vous laisse un mode d’emploi en mots simples." },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit.' },
      { q: "Puis-je garder mes outils actuels ?", a: "Oui. Je relie ceux que vous utilisez déjà. Je ne propose un nouvel outil que s’il en manque un et qu’il vous fait vraiment gagner du temps." },
    ],
  },
  {
    slug: 'commerces-restaurants',
    nom: 'Commerces et restaurants',
    title: 'Automatisation pour les commerces et restaurants',
    seoTitle: 'Automatisation pour commerces et restaurants',
    description: 'Axion Studio automatise les commerces et les restaurants : rappels de réservation, avis Google, commandes fournisseurs, factures au comptable.',
    cible: 'Restaurants, commerces de proximité, salons de coiffure et instituts',
    naf: ['56.10A', '56.10C', '96.02A', '96.02B', '47.71Z'],
    probleme: "La journée, vous êtes au service ou en boutique. Réservations, avis, commandes et factures se font après la fermeture.",
    reponse: "Axion Studio automatise l’administratif des commerces et des restaurants. Les clients reçoivent un rappel avant leur réservation, pour limiter les absences, puis une invitation à laisser un avis Google ; les besoins de la semaine deviennent une commande fournisseur prête à envoyer et les factures partent chez le comptable.",
    taches: [
      { titre: "Réservations", texte: "Chaque réservation prise en ligne déclenche un rappel au client : moins d’absences." },
      { titre: "Avis Google", texte: "Après sa visite, le client reçoit un message simple qui l’invite à laisser un avis." },
      { titre: "Commandes fournisseurs", texte: "Ce que l’équipe note dans la semaine est regroupé en une commande prête à envoyer." },
      { titre: "Factures pour le comptable", texte: "Les factures fournisseurs reçues par e-mail sont rangées et envoyées à votre comptable chaque mois." },
    ],
    exemple: { avant: 'Les factures fournisseurs arrivent par e-mail et sur papier, et sont rassemblées à la main en fin de mois pour le comptable.', apres: 'Chaque facture reçue par e-mail est renommée, rangée et transmise au comptable une fois par mois.', gain: "une à deux heures par mois, rien que sur les factures" },
    outils: ['TheFork, Zenchef ou Planity', 'Google Business Profile', 'Gmail ou Outlook', 'caisse enregistreuse', 'tableur'],
    articles: ['planning-equipe-automatiser', "prise-rendez-vous-en-ligne-rappels", "taches-a-automatiser-tpe"],
    etapes: ["Un client réserve une table en ligne pour samedi soir.", "La veille, il reçoit un rappel avec un lien pour annuler : la table se libère à temps.", "Après le repas, il reçoit un message simple pour laisser un avis Google.", "Dans la semaine, ce que l’équipe a noté devient une commande fournisseur prête à envoyer.", "Une fois par mois, les factures fournisseurs reçues par e-mail partent rangées chez le comptable."],
    audit: ["Votre outil de réservation ou de prise de rendez-vous.", "Le nombre d’absences et la façon dont vous demandez des avis aujourd’hui.", "Le circuit des commandes fournisseurs.", "Le temps passé après la fermeture sur l’administratif."],
    limites: ["L’accueil et le service : l’automatisation s’arrête à la porte.", "Les réponses aux avis négatifs : elles méritent vos propres mots.", "Le choix des fournisseurs et des quantités : vous validez avant envoi."],
    faq: [
      { q: "J’utilise déjà un outil de réservation, faut-il en changer ?", a: "Non. Je pars de votre outil et je le relie au reste : rappels, avis, fichier clients." },
      { q: 'Demander des avis automatiquement, est-ce autorisé ?', a: 'Oui, tant que la demande est faite à de vrais clients, sans contrepartie et sans filtrer les avis négatifs.' },
      { q: 'Combien de temps pour la mise en place ?', a: 'Une à deux semaines pour une première automatisation, tests compris.' },
      { q: 'Combien ça coûte ?', a: 'Les projets démarrent à 150 €, au forfait. Le prix exact est fixé après l’audit gratuit.' },
      { q: "Faut-il un site internet ?", a: "Non. Une page de réservation, une fiche Google (Google Business Profile) et une messagerie suffisent pour commencer." },
    ],
  },
]

/** Page Réalisations : le site d’Axion Studio (vraie réalisation), puis les démos de sites vitrine.
 *  Les démos (public/demos/<dossier>/) présentent des entreprises FICTIVES : `demo: true` affiche la mention sur la page.
 *  `apercu` : couleurs de l’aperçu dessiné en CSS (fond, accent, texte). */
export const realisations = [
  {
    nom: 'axionstudio.fr',
    type: 'Site d’Axion Studio',
    texte: 'Le site que vous lisez, conçu et développé par moi, des textes au code.',
    inclus: [
      'Pages très rapides à s’afficher',
      'Formulaire de contact qui m’envoie chaque demande',
      'Espace client pour suivre ses automatisations',
      'Assistant qui répond aux questions des visiteurs',
    ],
    lien: 'https://axionstudio.fr/',
    lienTexte: 'Voir le site',
    groupe: 'axion',
    apercu: { fond: '#f3f5f9', accent: '#2b5ce6', texte: '#14213d', mot: 'Axion' },
  },
  {
    dossier: 'toits-martel', groupe: 'batiment',
    nom: 'Toits Martel',
    type: 'Couvreur-zingueur',
    metier: 'artisans-batiment',
    texte: 'Sobre et rassurant, il s’affiche tout de suite sur téléphone et mène au devis.',
    inclus: [
      'Urgences (fuite, tuile envolée) expliquées dès l’accueil',
      'Devis avec photos : chez un vrai client, la visite est proposée',
      'Bouton de devis toujours visible, page très légère',
    ],
    lien: '/demos/toits-martel/',
    demo: true,
    apercu: { fond: '#1f2a33', accent: '#c7cdd1', texte: '#f5f3ef', mot: 'Toits' },
  },
  {
    dossier: 'flux-plomberie', groupe: 'batiment',
    nom: 'Flux',
    type: 'Plombier-chauffagiste',
    metier: 'artisans-batiment',
    texte: 'Deux portes d’entrée dès l’accueil : un dépannage maintenant, ou un projet à préparer.',
    inclus: [
      'Les bons gestes en attendant le plombier, en cas de fuite',
      'Demande d’intervention : chez un vrai client, elle arrive sur son téléphone et un créneau est proposé',
      'Rappel automatique de l’entretien annuel de la chaudière',
    ],
    lien: '/demos/flux-plomberie/',
    demo: true,
    apercu: { fond: '#062f48', accent: '#c2410c', texte: '#e9f5fc', mot: 'Flux' },
  },
  {
    dossier: 'calibre-electricite', groupe: 'batiment',
    nom: 'Calibre Électricité',
    type: 'Électricien',
    metier: 'artisans-batiment',
    texte: 'Net et contrasté, il aide à repérer une installation à risque avant le devis.',
    inclus: [
      'Signes d’alerte et bons réflexes, sans inviter à intervenir soi-même',
      'Devis avec photos du tableau : chez un vrai client, la visite arrive dans l’agenda',
      'Bouton de devis toujours visible, page très légère',
    ],
    lien: '/demos/calibre-electricite/',
    demo: true,
    apercu: { fond: '#0b0e13', accent: '#ffd60a', texte: '#e9edf3', mot: 'Calibre' },
  },
  {
    dossier: 'socle-batiment', groupe: 'batiment',
    nom: 'Socle Bâtiment',
    type: 'Maçonnerie et rénovation',
    metier: 'artisans-batiment',
    texte: 'Pour une entreprise générale : un seul interlocuteur, un projet clair, un chantier suivi.',
    inclus: [
      'Déroulé du projet, de la visite à la réception des travaux',
      'Point d’avancement chaque semaine avec photos, envoyé automatiquement au client',
      'Projet avec plans ou photos : chez un vrai client, la visite est proposée',
    ],
    lien: '/demos/socle-batiment/',
    demo: true,
    apercu: { fond: '#e6e3de', accent: '#e8601c', texte: '#24262a', mot: 'Socle' },
  },
  {
    dossier: 'nuance-finitions', groupe: 'batiment',
    nom: 'Nuance',
    type: 'Peintre et plaquiste',
    metier: 'artisans-batiment',
    texte: 'Un site clair et lumineux, qui rassure sur la propreté du chantier et mène au devis pièce par pièce.',
    inclus: [
      'Engagements de chantier propre et déroulé des travaux, de la visite à la réception',
      'Demande de devis avec photos des pièces : chez un vrai client, la visite est proposée dans l’agenda',
      'Bouton de devis toujours visible sur mobile, page très légère',
    ],
    lien: '/demos/nuance-finitions/',
    demo: true,
    apercu: { fond: '#f6f4ef', accent: '#5b7fa6', texte: '#1f2430', mot: 'Nuance' },
  },
  {
    dossier: 'verdure-paysage', groupe: 'batiment',
    nom: 'Verdure',
    type: 'Paysagiste',
    texte: 'Un site frais et lumineux, qui vend la création de jardins et l’entretien à l’année.',
    inclus: [
      'Contrat d’entretien : rappel la veille du passage et compte rendu après, envoyés automatiquement',
      'Calendrier du jardin, saison par saison',
      'Devis avec photos : chez un vrai client, les passages arrivent dans l’agenda',
    ],
    lien: '/demos/verdure-paysage/',
    demo: true,
    apercu: { fond: '#f7f9f2', accent: '#2f6b3a', texte: '#1c2a1e', mot: 'Verdure' },
  },
  {
    dossier: 'ardoise-et-sel',
    groupe: 'immersif',
    nom: 'Ardoise & Sel',
    type: 'Restaurant de saison',
    metier: 'commerces-restaurants',
    texte: 'Une ambiance de nuit et de braises, pour un restaurant qui veut donner envie de réserver.',
    inclus: [
      'Particules de braise en 3D sur grand écran, page légère sur mobile',
      'Formulaire de réservation : chez un vrai client, il remplit l’agenda et envoie la confirmation',
      'Version sans animation pour qui les a désactivées',
    ],
    lien: '/demos/ardoise-et-sel/',
    demo: true,
    apercu: { fond: '#1a1210', accent: '#e8833a', texte: '#f5e9dc', mot: 'Braise' },
  },
  {
    dossier: 'atelier-veine',
    groupe: 'immersif',
    nom: 'Atelier Veine',
    type: 'Ébéniste',
    metier: 'artisans-batiment',
    texte: 'La matière et la lumière rasante, pour un artisan qui veut montrer la qualité de son travail.',
    inclus: [
      'Planche de bois en 3D sur grand écran, dont les veines bougent au défilement',
      'Demande de devis : chez un vrai client, elle crée la fiche client',
      'Version sans animation pour qui les a désactivées',
    ],
    lien: '/demos/atelier-veine/',
    demo: true,
    apercu: { fond: '#2a1d14', accent: '#c8935a', texte: '#f3e6d6', mot: 'Veine' },
  },
  {
    dossier: 'verrance-vitrerie',
    groupe: 'immersif',
    nom: 'Verrance',
    type: 'Vitrier-miroitier',
    metier: 'artisans-batiment',
    texte: 'Le verre et ses reflets, pour un vitrier qui veut montrer la précision de son travail.',
    inclus: [
      'Plaque de verre en 3D sur grand écran, dont le reflet glisse au défilement',
      'Demande de devis : chez un vrai client, elle crée la fiche client',
      'Version sans animation pour qui les a désactivées',
    ],
    lien: '/demos/verrance-vitrerie/',
    demo: true,
    apercu: { fond: '#161c20', accent: '#9fc7bd', texte: '#e8eef0', mot: 'Reflet' },
  },
  {
    dossier: 'seuil',
    groupe: 'immersif',
    nom: 'Seuil',
    type: 'Agence immobilière de caractère',
    metier: 'agences-immobilieres',
    texte: 'Une ambiance calme et architecturale, pour une agence qui vend des biens singuliers.',
    inclus: [
      'Maison en 3D qui s’assemble au défilement, sur grand écran',
      'Demande de visite : chez un vrai client, elle arrive dans l’agenda du négociateur',
      'Version sans animation pour qui les a désactivées',
    ],
    lien: '/demos/seuil/',
    demo: true,
    apercu: { fond: '#e9e6df', accent: '#3f5a52', texte: '#1f2623', mot: 'Seuil' },
  },
]

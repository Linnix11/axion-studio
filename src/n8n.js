// Contenu de la page « Agence n8n » (/agence-n8n) et de la FAQ des tarifs.
// Les textes passent par typo() au chargement : espaces insécables avant : ; ? ! » et après «.

const typo = v => typeof v === 'string'
  ? v.replace(/ :/g, ' :').replace(/ ([;?!»])/g, ' $1').replace(/« /g, '« ').replace(/ €/g, ' €')
  : Array.isArray(v) ? v.map(typo)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typo(x)]))
  : v

export const n8n = typo({
  title: 'Agence n8n pour TPE et PME',
  seoTitle: 'Agence n8n : automatisation sur mesure',
  description: 'Agence d’automatisation n8n pour TPE et PME en France : création, hébergement et maintenance de workflows, IA, intégrations. Audit gratuit, dès 150 €.',
  intro: 'n8n est un logiciel qui relie vos outils entre eux et fait à votre place les tâches répétitives : ces enchaînements s’appellent des workflows. Axion Studio, agence n8n indépendante à Montlignon (95), les crée, les installe et les entretient, partout en France. Tout reste à votre nom.',
  pourquoi: [
    { titre: 'Vos données chez vous', texte: 'n8n peut tourner sur un serveur à votre nom. Vos fichiers clients ne passent pas par une plateforme de plus, ce qui simplifie le RGPD.' },
    { titre: 'Un prix qui ne grimpe pas', texte: 'Installé chez vous, n8n ne fait pas payer chaque tâche effectuée. Si vos workflows tournent souvent, l’écart avec les outils payés à l’usage devient vite important.' },
    { titre: 'Il se branche sur presque tout', texte: 'Gmail, Outlook, Google Sheets, fichier clients, logiciel de facturation… et la plupart des logiciels qui acceptent une connexion.' },
    { titre: 'L’IA au bon endroit', texte: 'n8n peut demander à une IA de lire un document, de trier une demande ou de préparer un brouillon, entre deux étapes classiques.' },
  ],
  prestations: [
    'L’audit de vos tâches et le choix de celles qui font gagner le plus de temps',
    'L’installation de n8n : sur n8n Cloud, ou sur un serveur à votre nom',
    'La création des workflows, testés sur vos vraies données, même avec un logiciel sans branchement tout prêt',
    'Des étapes d’IA si c’est utile : lire des documents, trier, préparer des brouillons',
    'Un mode d’emploi en mots simples : tout reste à votre nom',
    'La surveillance, les corrections et les évolutions avec le suivi mensuel',
  ],
  exemples: [
    { titre: 'Devis et relances', texte: 'Chaque demande reçue crée une fiche client et un brouillon de devis, et vous êtes prévenu sur votre téléphone. Devis sans réponse et factures impayées sont relancés à date fixe, jusqu’à la signature ou au paiement.' },
    { titre: 'Factures fournisseurs', texte: 'Les factures reçues par e-mail sont lues, renommées, rangées dans le bon dossier et notées dans un tableau de suivi.' },
    { titre: 'Agenda et rendez-vous', texte: 'Le client choisit un créneau libre, le rendez-vous arrive dans le bon agenda, un rappel part la veille et un créneau annulé est reproposé.' },
    { titre: 'Chez Axion Studio', texte: 'J’utilise n8n pour mon entreprise. Il trouve des entreprises dans l’annuaire public (en respectant leur refus d’être démarchées) et prépare des e-mails que je relis avant envoi. Il surveille aussi les automatisations de mes clients et affiche les erreurs dans leur espace client.' },
  ],
  faq: [
    { q: 'Qu’est-ce que n8n ?', a: 'Un logiciel qui relie vos outils entre eux (messagerie, agenda, tableur, facturation) et enchaîne des tâches à votre place. Il s’utilise en ligne (n8n Cloud) ou installé sur un serveur à votre nom.' },
    { q: 'Que fait une agence d’automatisation n8n ?', a: 'Elle repère avec vous les tâches à automatiser, installe n8n, construit et teste les workflows sur vos données, puis les surveille et les fait évoluer. Chez Axion Studio, c’est la même personne du début à la fin.' },
    { q: 'n8n, Make ou Zapier : lequel choisir ?', a: 'n8n convient quand il y a beaucoup de tâches, quand vos données doivent rester chez vous ou quand le besoin est sur mesure. Make et Zapier sont plus simples pour de petits besoins. Je vous conseille l’outil le plus simple à entretenir pour votre cas.' },
    { q: 'Combien coûte un projet n8n ?', a: 'Les projets démarrent à 150 € au forfait, prix exact fixé après l’audit gratuit. L’hébergement de n8n (n8n Cloud ou serveur) reste à votre nom et à votre charge ; son coût est indiqué dans la proposition.' },
    { q: 'Mon logiciel peut-il être relié à n8n ?', a: 'Presque toujours. n8n se branche directement sur des centaines de logiciels, et sur la plupart des autres quand ils acceptent une connexion (ce qu’on appelle une API).' },
    { q: 'Pouvez-vous reprendre des workflows n8n existants ?', a: 'Oui : vérification de ce qui est en place, corrections, mise à jour et mode d’emploi, puis suivi si vous le souhaitez.' },
    { q: 'Mes workflows m’appartiennent-ils ?', a: 'Oui. Ils tournent sur votre compte ou votre serveur, avec vos accès. Vous pouvez les exporter, les modifier ou changer de prestataire à tout moment.' },
  ],
})

export const tarifsFaq = typo([
  { q: 'Combien coûte une automatisation pour une TPE ?', a: 'À partir de 150 € au forfait. Le prix dépend du nombre de logiciels à relier, de l’IA éventuelle et des cas particuliers. Il est fixé par écrit après l’audit gratuit : si le travail prend plus de temps que prévu, c’est pour moi, pas pour vous.' },
  { q: 'Comment se passe le paiement ?', a: 'Un acompte de 30 % à la commande, le solde à la livraison, par virement, payable sous 30 jours. Le détail est dans les conditions générales de vente.' },
  { q: 'Faut-il payer autre chose ?', a: 'Parfois : les abonnements aux logiciels utilisés (outil d’automatisation comme n8n ou Make, service d’IA, hébergement) sont à votre nom et à votre charge. Beaucoup sont gratuits ou peu chers pour démarrer, et leur coût est indiqué dans la proposition.' },
  { q: 'Le suivi mensuel est-il obligatoire ?', a: 'Non. Un mois de suivi est inclus dans chaque projet. Ensuite, le suivi à partir de 250 € par mois est sans engagement, ou vous pouvez faire appel à moi au cas par cas.' },
  { q: 'Comment savoir si ça vaut le coup ?', a: 'C’est le rôle de l’audit gratuit : on estime le temps que la tâche vous prend chaque semaine et le temps qu’elle vous rendrait. Si le gain ne justifie pas le prix, je vous le dis.' },
])

// FAQ de la page Contact. Les liens s'écrivent [texte](/chemin/) ; ils sont retirés dans les données structurées.
export const contactFaq = typo([
  { q: 'L’audit est-il vraiment gratuit ?', a: 'Oui. Il dure 30 minutes et ne vous engage à rien. Si rien chez vous ne vaut la peine d’être automatisé, je vous le dis.' },
  { q: 'Que préparer avant l’audit ?', a: 'Rien d’obligatoire. Si vous avez cinq minutes, notez les tâches qui reviennent chaque semaine, les logiciels que vous utilisez et le temps que ça vous prend.' },
  { q: 'Travaillez-vous hors d’Île-de-France ?', a: 'Oui. L’audit et la mise en place se font à distance, partout en France. Je travaille uniquement avec des professionnels : entreprises, indépendants, professions libérales et associations.' },
  { q: 'Que deviennent les informations de ce formulaire ?', a: 'Elles servent uniquement à vous répondre et, si vous le souhaitez, à préparer une proposition. Elles ne sont pas enregistrées sur ce site. Détails dans la [politique de confidentialité](/confidentialite/) et sur la page [sécurité et données](/securite/).' },
])

/** Retire la syntaxe [texte](/chemin/) pour ne garder que le texte. */
export const sansLiens = t => t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

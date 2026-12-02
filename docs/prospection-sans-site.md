# Prospection : entreprises sans site internet autour de Montlignon

Objectif : trouver les entreprises proches qui n'ont pas de site, comprendre leur activité, et préparer pour Arthur
de quoi les contacter (appel, courrier, e-mail quand c'est permis) pour leur proposer un site vitrine relié à leurs outils.
Les démos de `/realisations` (couvreur, plombier, électricien, maçonnerie, paysagiste) servent d'exemples à montrer.

**Les agents trouvent, analysent et préparent. Arthur appelle, envoie et décide.** Aucun agent ne téléphone,
n'envoie d'e-mail ni de courrier, et aucun robot d'appel n'est utilisé.

## Où sont les données

Les données des prospects ne vont **jamais** dans ce dépôt (il est public sur GitHub). Elles vivent dans
`~/Documents/Axion-prospection/`, sur le Mac d'Arthur :

| Fichier | Contenu |
|---|---|
| `prospects.csv` | Une ligne par entreprise (colonnes ci-dessous) |
| `fiches/<siren>.md` | L'analyse de l'entreprise (agent `prospect-analyse`) |
| `contacts/<siren>.md` | Script d'appel, message de répondeur, courrier, e-mail si permis (agent `prospect-contact`) |
| `a-appeler.md` | La liste du jour, triée, prête à l'emploi (agent `prospect-chef`) |

Colonnes de `prospects.csv` (séparateur `;`, UTF-8) :
`siren;siret;nom;metier;naf;adresse;code_postal;commune;date_creation;presence_web;lien_presence;telephone_public;email_public;score;statut;date_dernier_contact;notes`

- `presence_web` : `aucune`, `fiche Google seule`, `réseaux sociaux seuls`, `annuaires seuls`, `site` (écarté).
- `telephone_public` / `email_public` : uniquement s'ils sont **publiés par l'entreprise elle-même** (sa fiche Google,
  sa page Facebook, une affiche), jamais devinés ni pris dans une base achetée.
- `statut` : `à analyser`, `à contacter`, `appelé`, `rappeler`, `intéressé`, `pas intéressé`, `désinscrit`.
  Une ligne `désinscrit` n'est jamais supprimée : elle empêche de recontacter l'entreprise.

## Zone et métiers (à ajuster par Arthur)

- **Zone** : Montlignon et les communes voisines (environ 10 km). Codes postaux de départ, à vérifier sur
  `https://geo.api.gouv.fr` : 95680, 95390, 95600, 95120, 95160, 95170, 95320, 95330, 95580, 95130, 95150, 95250.
- **Métiers prioritaires** (ceux des démos) : plomberie-chauffage, électricité, couverture, maçonnerie générale,
  menuiserie, peinture, plâtrerie, paysage. Les codes d'activité (NAF) sont à vérifier sur le site de l'INSEE avant usage.

## Sources

1. **Annuaire officiel des entreprises** : `https://recherche-entreprises.api.gouv.fr/search` (gratuit, sans clé,
   7 appels par seconde au plus ; en cas de réponse 429, attendre et réessayer). Le workflow n8n de collecte s'en sert déjà
   (`automatisations/n8n/source/build.py`). Champs utilisés : `siren`, `nom_complet`, `activite_principale`,
   `date_creation`, `opposition_diffusion_commerciale`, `statut_diffusion`, `matching_etablissements[]`
   (`etat_administratif`, `statut_diffusion_etablissement`, `adresse`, `code_postal`, `libelle_commune`).
2. **Présence en ligne** : une recherche web par entreprise (nom + commune) pour voir si elle a un site à elle,
   seulement une fiche Google, une page Facebook ou des annuaires. On observe les résultats ; on ne recopie pas
   d'annuaire privé en masse.

## Règles (prospection B2B, CNIL)

- **Écarter** toute entreprise avec `opposition_diffusion_commerciale = true`, `statut_diffusion` différent de `O`,
  ou un établissement fermé ou non diffusible. Écarter aussi celles qui ont déjà un site.
- **Uniquement des professionnels**, contactés pour leur activité professionnelle, avec une offre en rapport avec leur métier.
- **Appels** : passés par Arthur lui-même, sur un numéro professionnel publié par l'entreprise, en semaine et à des heures
  de travail (de préférence 10 h-12 h et 14 h-18 h, pas pendant les chantiers du matin tôt). Jamais d'automate d'appel ni
  de voix artificielle. Un « non » ou « ne me rappelez pas » : statut `désinscrit` le jour même.
- **E-mail** : seulement vers une adresse professionnelle publiée par l'entreprise elle-même (sa fiche Google, sa page
  Facebook ou Instagram) ou sur une fiche d'annuaire professionnel qu'elle renseigne (PagesJaunes, Chambre de métiers,
  France Rénov' / RGE, fédération), avec la source notée. Jamais d'adresse devinée, achetée ou personnelle trouvée ailleurs.
  Dans le CRM, ces entreprises portent la pastille « E-mail » et se filtrent avec « Avec e-mail ». Le message dit qui écrit,
  comment l'adresse a été trouvée et comment ne plus être contacté (répondre « STOP »). Un seul message, une relance au plus.
- **Courrier** : possible à l'adresse de l'établissement donnée par l'annuaire officiel.
- **Honnêteté** : rien d'inventé (pas de « vous perdez X clients », pas de faux chiffres, pas de fausse urgence).
  Les démos sont présentées comme des exemples d'entreprises fictives. Prix : ceux de `src/data.js` (offres), sans remise inventée.
- **Durée** : effacer une ligne 3 ans après le dernier contact sans réponse (sauf `désinscrit`, gardé pour ne pas recontacter).

## Envoi automatique dans le CRM

À la fin de chaque tournée, `prospect-chef` lance `node scripts/envoyer-prospects.mjs` : les prospects arrivent dans l'administration
d'axionstudio.fr (onglet Entreprises), avec leur fiche d'analyse et leur script d'appel dans l'historique. Sans doublon ; un statut
noté dans le CRM (appelé, intéressé…) n'est jamais écrasé ; un « désinscrit » ne bouge plus. Ensuite, **le CRM fait foi** :
c'est là qu'Arthur note ses appels. Le fichier `prospects.csv` reste la mémoire des agents.

Jeton réservé à cet import (`crm_import_token`, il n'ouvre que l'import des prospects) : créé sur le Mac dans
`~/.config/axion/crm-token` (lisible par Arthur seul), et recopié une fois dans `domains/axionstudio.fr/axion-config.php` sur Hostinger,
sur une ligne `'crm_import_token' => '…',` à l'intérieur du tableau.
Le script ne l'affiche jamais. Côté serveur : `public/api/crm/n8n.php`, action `prospects`.

## Les agents (`.claude/agents/`)

| Agent | Rôle |
|---|---|
| `prospect-chef` | Lance une tournée : choisit zone et métiers, appelle les trois autres, produit `a-appeler.md` |
| `prospect-collecte` | Annuaire officiel + présence en ligne → nouvelles lignes `à analyser` dans `prospects.csv` |
| `prospect-analyse` | Une fiche par entreprise : activité, présence actuelle, ce qu'un site lui apporterait, démo à montrer, score |
| `prospect-contact` | Script d'appel de 45 secondes, message de répondeur, courrier, e-mail si permis ; passe la ligne en `à contacter` |

Pour lancer une tournée : demander à Claude « lance prospect-chef sur <métiers> à <communes> ».

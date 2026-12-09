# Prospection Axion Studio avec n8n

> Un troisième workflow, **Suivi des automatisations clients** (`axion-3-suivi-clients.json`), envoie toutes les 15 minutes
> l'état des workflows à l'espace client du site. Mise en route : `docs/espace-client.md`.
>
> Un quatrième workflow, **Axion 4 · E-mails (envoi espacé et réponses)** (`axion-4-reponses-emails.json`, anciennement
> « Axion 4 · Réponses aux e-mails ») fait deux choses :
> - **toutes les 2 minutes**, il demande au site d'envoyer **au plus un** e-mail de la file d'envoi (`n8n.php`, action `envoi-file`) :
>   les e-mails cochés dans l'onglet **E-mails** de l'administration partent un par un, du lundi au vendredi (hors jours fériés)
>   de 9 h à 18 h, à l'écart réglé (2 minutes par défaut) après le précédent, sans dépasser le plafond du jour (Paramètres du CRM, 30 par défaut).
>   En dehors de ces moments, le site ne fait rien. Si Hostinger refuse 3 fois de suite, la file se met en pause (bouton
>   « Reprendre l'envoi » dans l'onglet). Tant que l'onglet E-mails est ouvert, il fait aussi avancer la file (secours) ;
>   il signale quand n8n n'est pas passé depuis 30 minutes ;
> - **toutes les 15 minutes**, il demande au site de lire les réponses aux e-mails de prospection (`n8n.php`, action `reponses`).
>   C'est le site qui lit la boîte de arthur.champagne@axionstudio.fr, par l'API Mail de Hostinger, **en lecture seule** (rien n'est
>   supprimé, déplacé ni marqué comme lu) : une réponse « STOP » (ou « désinscrire », « ne plus me contacter »…) passe la fiche du CRM
>   en « désinscrit » et annule ses tâches ; toute autre réponse arrive dans l'onglet **Réponses** de l'administration, avec une tâche
>   « Répondre à … » pour le jour même ; les réponses automatiques et les inconnus sont ignorés.
>
> Seul accès n8n : « Espace client Axion (X-Axion-Token) ». Il est **inactif** : activez-le dans n8n une fois le site publié (sinon
> l'action `envoi-file` n'existe pas encore en ligne). Il faut la clé `hostinger_mail_token` dans `axion-config.php`
> (la même que pour l'envoi un par un). Installer ou mettre à jour ce seul workflow (le nom changé est retrouvé tout seul) :
> `N8N_URL=https://n8n-ic2h.srv2151065.hstgr.cloud SEULEMENT=axion-4-reponses-emails.json node mettre-a-jour.mjs`.
> Généré par `python3 source/build.py axion-4-reponses-emails.json`. Côté site : `public/api/crm/_crm_envoi_file.php` et
> `_crm_reponses.php`, testés par `python3 scripts/test-crm-envoi-file.py` et `python3 scripts/test-crm-reponses.py`.

Deux workflows de prospection :

1. **Collecte de prospects** (`axion-1-collecte-prospects.json`), lancé à la main.
   Plusieurs métiers et départements en un seul lancement → annuaire officiel des entreprises (SIRENE) →
   site et téléphone via Google → **outils repérés sur le site** (WordPress, Wix, Shopify, Calendly, Planity,
   Doctolib, HubSpot, Brevo, WhatsApp, formulaire…) et 1 ou 2 pistes d'automatisation → e-mail générique
   trouvé sur le site (accueil, puis page contact) → une ligne par entreprise dans la feuille.
2. **Brouillons des e-mails** (`axion-2-envoi-emails.json`), chaque jour ouvré à 9 h 40. **Rien n'est envoyé.**
   n8n appelle le site (`n8n.php`, action `brouillons`), qui fait tout : il prend dans le **CRM d'axionstudio.fr** jusqu'à 20 prospects
   « à contacter » qui ont une adresse e-mail publiée et l'e-mail déjà rédigé par les agents de prospection (`docs/prospection-sans-site.md`),
   les range dans le dossier **Brouillons** de arthur.champagne@axionstudio.fr (IMAP Hostinger, avec le mot de passe de cette boîte
   dans `axion-config.php`, ligne `crm_imap_password`), puis les note dans la fiche du CRM (historique « Brouillon e-mail créé » et tâche
   « Relire et envoyer le brouillon e-mail »). Un prospect n'est mis en brouillon qu'une fois.
   Vous relisez et envoyez chaque brouillon vous-même depuis votre messagerie, puis notez la suite dans le CRM.
   Seul accès n8n : « Espace client Axion (X-Axion-Token) » (Header Auth), le même que le workflow 3. Aucun module à installer.
   Côté site : `public/api/crm/_crm_brouillons.php`, testé par `python3 scripts/test-crm-brouillons.py`.

La feuille Google Sheets ne sert plus qu'au workflow 1 (collecte).

## 1. La feuille Google Sheets

1. Créez une feuille Google Sheets, par exemple « Prospects Axion ».
2. Fichier → Importer → `feuille-prospects-en-tetes.csv` → « Remplacer la feuille actuelle ».
3. Le nom de l'onglet n'a pas d'importance : les workflows utilisent toujours le **premier onglet** de la feuille.
4. Partagez la feuille en **Éditeur** avec le compte Google branché dans n8n (pour un compte de service, son adresse
   en `…iam.gserviceaccount.com`), puis collez l'adresse de la feuille dans chaque nœud Google Sheets des deux workflows,
   ou laissez le script le faire : `FEUILLE="<adresse copiée dans la barre du navigateur, avec #gid=…>" node mettre-a-jour.mjs` (le `gid` désigne l'onglet ; une feuille créée par import n'a pas forcément un premier onglet au numéro 0).

Colonne **statut** : `nouveau` (à contacter), `sans e-mail`, `brouillon` (dans Brouillons, à relire et envoyer), `erreur brouillon`, `envoyé` (à mettre vous-même), `désinscrit`.
Vous pouvez la modifier à la main ; seules les lignes `nouveau` reçoivent un e-mail.

### Choisir les métiers et les départements

Dans le nœud « Critères de recherche » du workflow 1 :
- **metiers** : une ligne par métier, au format `code d'activité = métier en mots`, par exemple
  `43.22A = plombiers et chauffagistes`. Le métier en mots est repris dans l'e-mail. Codes utiles : 43.22A plomberie,
  43.21A électricité, 43.32A menuiserie, 69.20Z experts-comptables, 56.10A restaurants, 96.02A coiffure, 47.71Z vêtements.
- **departements** : séparés par des virgules, par exemple `95, 78, 92`.
- **pages** : 25 entreprises par page, pour chaque métier et chaque département.
- **max_entreprises** : plafond par lancement (80 par défaut), pour maîtriser le coût de Google Places.

### Mettre à jour une installation existante

**En une commande (recommandé)** : le script `mettre-a-jour.mjs` remplace les deux workflows dans votre n8n
en gardant vos accès et l'adresse de votre feuille.

1. Dans n8n : Settings → n8n API → Create an API key. Copiez la clé.
2. Ouvrez le Terminal sur l'ordinateur où tourne n8n et collez :
   ```bash
   curl -fsSL https://raw.githubusercontent.com/Linnix11/axion-studio/main/automatisations/n8n/mettre-a-jour.mjs -o mettre-a-jour.mjs && node mettre-a-jour.mjs
   ```
   Collez la clé quand elle est demandée (la première fois seulement : elle est ensuite gardée sur votre ordinateur,
   dans `~/.config/axion/n8n-api-key`). Le script affiche « mis à jour » et la feuille branchée pour chaque workflow.
   Rechargez ensuite la page du workflow dans n8n avant de le tester.
3. Dans la feuille, ajoutez deux colonnes à la fin de la ligne 1 : `outils` et `pistes`.

**À la main** : ajoutez les colonnes `outils` et `pistes`, réimportez les deux workflows (Import from URL),
choisissez vos accès et collez l'adresse de la feuille, puis supprimez les anciens pour éviter les envois en double.

## 2. Les accès à créer dans n8n (Credentials)

| Nom dans le workflow | Type n8n | Ce qu'il faut |
|---|---|---|
| Google Sheets | Google Sheets OAuth2 API, **ou** Google Service Account | Connexion avec votre compte Google, ou un compte de service (`…iam.gserviceaccount.com`). Avec un compte de service, mettez **Authentication = Service Account** dans chaque nœud Google Sheets et partagez la feuille en Éditeur avec son adresse |
| Google Places (clé d'API) | Header Auth | Nom : `X-Goog-Api-Key`, valeur : une clé Google Cloud avec « Places API (New) » activée |
| Google Gemini (clé d'API) | Google Gemini (PaLM) API | La même clé Gemini que le chatbot du site convient |

Après l'import, ouvrez chaque nœud marqué d'un triangle et choisissez l'accès correspondant.

## 3. Premier essai

1. Workflow 1 : dans « Critères de recherche », gardez `pages = 1` (25 entreprises) et cliquez sur
   « Test workflow ». Vérifiez les lignes ajoutées dans la feuille, en particulier la colonne
   `nom_google` : si Google a renvoyé une autre entreprise, effacez l'e-mail de cette ligne.
2. Workflow 2 : dans la feuille, mettez **votre propre adresse** dans la colonne `email` d'une ligne
   `nouveau`, passez toutes les autres lignes en `test`, puis cliquez sur « Tester maintenant ».
   Relisez l'e-mail reçu.
3. Remettez les autres lignes en `nouveau`, puis activez le workflow 2 (interrupteur « Active »).

## 4. Coûts

- Annuaire de l'État : gratuit.
- Google Places : quota gratuit mensuel, puis environ 3 à 4 centimes par entreprise cherchée
  (les champs site et téléphone sont facturés au tarif « Enterprise »). 25 entreprises par page.
- Gemini : quelques centimes pour 20 e-mails.

## 5. Règles à respecter (prospection B2B, CNIL)

Les workflows appliquent déjà :
- les entreprises qui ont refusé la prospection commerciale dans l'annuaire SIRENE sont écartées ;
- l'e-mail dit qui écrit, d'où vient l'adresse, et comment ne plus être contacté (répondre « STOP ») ;
- e-mails envoyés depuis l'administration : un toutes les 2 minutes environ, en semaine de 9 h à 18 h, 30 par jour au plus au début
  (réglable dans les Paramètres du CRM, 40 au maximum : montez à 25 à 30 après deux semaines sans souci) ; jamais deux e-mails à
  la même adresse ; objets en majuscules ou avec « gratuit », « urgent », « !!! », « € », « promo » et messages de plus de 2 liens refusés.

À faire de votre côté :
- **Quand quelqu'un répond « STOP »** à un e-mail envoyé depuis l'administration, le workflow 4 passe sa fiche en `désinscrit`
  tout seul (vérifiez de temps en temps l'onglet Réponses, rubrique « Désinscriptions récentes »). Pour une ligne de la feuille,
  passez-la en `désinscrit` le jour même, et ne la supprimez pas : elle empêche aussi que l'entreprise soit recollectée.
- Le message doit rester en rapport avec le métier de la personne (c'est le cas : automatisation
  de leurs tâches administratives).
- Ne gardez pas les lignes plus de 3 ans après le dernier contact sans réponse.
- Les entrepreneurs individuels (artisans en nom propre) sont des personnes physiques :
  écrivez uniquement à une adresse professionnelle publiée sur leur site, jamais à une adresse
  trouvée ailleurs.

## 6. Limites connues

- Google Places renvoie parfois une entreprise voisine au nom proche : la colonne `nom_google`
  sert à le repérer.
- Les outils sont repérés sur la page d'accueil seulement, d'après les traces visibles dans son code :
  un outil utilisé en interne (logiciel de facturation, tableur…) ne se voit pas. Les pistes sont des hypothèses à confirmer à l'audit.
- Certains sites n'affichent l'e-mail qu'en image ou via un formulaire : la ligne reste « sans e-mail ».
  Le téléphone est souvent rempli quand même.
- Les sites construits entièrement en JavaScript peuvent ne rien montrer à n8n.
- Pas de relance automatique : à ajouter plus tard si le premier envoi donne de bons résultats.

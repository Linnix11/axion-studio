# CRM dans l'administration du site

L'administration (`/espace-client/admin/`) devient le CRM complet d'Axion Studio, en ligne, et garde tout ce qu'elle
faisait déjà : comptes de l'espace client, automatisations n8n suivies, onglet Prospection, coffre des accès, journal
des e-mails, synchronisations n8n. Le CRM local (`~/Desktop/axion-crm`, même modèle de données) sert de référence :
ses écrans et sa logique se reprennent ici, adaptés à PHP et au style du site.

Utilisateur : Arthur, micro-entrepreneur, pas développeur. Français simple, rapide à utiliser, sur ordinateur et sur téléphone.

## Où sont les choses
- **Base** : la même SQLite que l'espace client (hors du dossier public). Tables `crm_*` dans `public/api/crm/_crm_schema.php`
  (référence commune, `crm_db()`, `crm_journaliser()`, `crm_total()`, `crm_parametres()`). Une fiche `crm_entreprises` est créée
  automatiquement pour chaque client de l'espace client (`client_id`).
- **API** : `public/api/crm/crm.php?p=/chemin` (GET, POST, PUT, DELETE, JSON), administrateur seulement ; toute écriture porte
  l'en-tête `X-Requested-With: axion`. Routes déclarées par `crm_route($methode, '/chemin/:id', fn($params, $query, $corps) => [...])`
  dans `_crm_relation.php`, `_crm_ventes.php`, `_crm_auto.php`, `_crm_emails.php` (avec `_crm_envoi_file.php`) et `_crm_reponses.php`. Erreur : `crm_erreur(422, 'Message clair', ['champ' => '…'])`.
  Les fichiers commençant par « _ » sont refusés depuis le web (`public/.htaccess`).
- **Interface** : `src/pages/EspaceAdmin.jsx` (coquille, onglets, garde l'existant) et `src/pages/admin/*.jsx` (un fichier par écran).
  Navigation par l'adresse : `?vue=entreprises&id=12` (pas de nouvelles adresses : le site est statique). Appels : `crm.get/post/put/del`
  de `src/espace/crm.jsx` (avec `euros`, `dateCourte`, `ETAPES`, `STATUTS_PROSPECTION`, `Pastille`, `Modale`, `Vide`) ; composants de base
  `src/espace/ui.jsx` (Alert, Badge, Field, card, input, depuis, n…) et `btn`, `textLink` de `src/components/ui.jsx`. Couleurs du site
  uniquement (ink, muted, rule, paper, paper-2, pen, on-pen, marker, error, ok). Aucune nouvelle dépendance.

## Règles communes
- Requêtes SQL préparées uniquement. Entrées validées (`text()`, `long_text()` de `_crm.php`). Réponses en français clair.
- Toute action importante → `crm_journaliser()` dans l'historique de l'entreprise.
- Pas de suppression de données sans confirmation dans l'interface ; une facture émise ne se supprime jamais (avoir).
- Typographie française dans les textes (U+00A0 avant « : », U+202F avant ; ? !).
- Les tests de l'espace client (`scripts/test-espace-client.py`) doivent toujours passer ; ajoute les tests du CRM dans `scripts/test-crm-relation.py` et
  `scripts/test-crm-ventes.py` (même méthode : serveur PHP local, base de test).
- Ne touche qu'à TES fichiers. Aucun commit.

## Contrat de l'API (`crm.php?p=…`) — mêmes formes que le CRM local (`~/Desktop/axion-crm/docs/ARCHITECTURE.md`)

### Relation (`_crm_relation.php`)
- `GET /entreprises?q=&type=&statut=` → `[{ ...entreprise, nb_affaires, prochaine_tache }]` ; `POST /entreprises` ; `PUT /entreprises/:id` ;
  `DELETE /entreprises/:id` (refusé si facture émise ou compte de l'espace client lié)
- `GET /entreprises/:id` → `{ entreprise, contacts, affaires, activites, taches, devis, factures, client, maquette }` où `client` = le compte de l'espace
  client lié (id, compte, derniere_connexion) ou null, et `maquette` = `{ url, dossier, vues, premiere_vue, derniere_vue, maj_le }` ou null
  (voir « Maquettes personnalisées »)
- `POST /entreprises/:id/contacts` ; `PUT /contacts/:id` ; `DELETE /contacts/:id`
- `POST /entreprises/:id/activites` `{ type, resume, resultat, statut_prospection?, rappel_le? }` (crée la tâche de rappel si `rappel_le`)
- `POST /entreprises/:id/espace-client` : crée le compte de l'espace client à partir de la fiche (réutilise `create_client()` de `_crm.php`,
  envoie l'e-mail d'accès si demandé) et relie `client_id`
- `GET /affaires?etape=` ; `POST /affaires` ; `PUT /affaires/:id` (changement d'étape : `etape_depuis`, historique) ; `DELETE /affaires/:id`
- `GET /taches?vue=aujourdhui|retard|avenir|faites` ; `POST /taches` ; `PUT /taches/:id` ; `DELETE /taches/:id`
- `GET /tableau-de-bord` → `{ taches_du_jour, taches_en_retard, pipeline: [{ etape, nb, montant }], encaisse_mois, a_encaisser,
  devis_en_attente, prospects_a_contacter, activite_recente }` (lance aussi le moteur d'automatisations, au plus une fois par minute)
- `GET /recherche?q=` → `{ entreprises, contacts }`
- `POST /import/prospects` `{ csv, fiches: { siren: texte }, scripts: { siren: texte } }` : textes envoyés par l'interface (fichiers choisis
  sur le Mac : `prospects.csv`, `fiches/*.md`, `contacts/*.md`) ; dédoublonne par siren ; ne sort jamais une entreprise de `désinscrit` ;
  renvoie `{ ajoutes, mis_a_jour, inchanges }` ; champ facultatif `maquettes: { siren: objet }` (voir « Maquettes personnalisées »), le bilan
  reçoit alors `maquettes: { enregistrees, inchangees, figees, refusees: [{ siren, raison }] }`
  (même import par `n8n.php`, action `prospects`, avec le jeton de n8n : envoyé depuis le Mac par `scripts/envoyer-prospects.mjs`)

### Ventes (`_crm_ventes.php`)
- `GET /parametres` ; `PUT /parametres` : nom_entreprise, dirigeant, forme_juridique (EI), adresse, siret, email, telephone, iban,
  mention_tva, delai_paiement_jours, penalites_retard, indemnite_recouvrement, escompte, webhook_n8n, email_alertes, resume_quotidien (oui/non),
  emails_par_jour (plafond de la file d'envoi des e-mails de prospection, 1 à 60, 30 par défaut), ecart_minutes (écart moyen entre deux
  e-mails de la file, 1 à 60, 2 par défaut), envoi_auto (oui/non, non par défaut : envoi automatique des e-mails prêts, sans relecture)
- Devis : `GET /devis?statut=` ; `POST /devis` ; `GET /devis/:id` ; `PUT /devis/:id` (brouillon) ; `DELETE` (brouillon) ;
  `POST /devis/:id/envoyer` (DE-AAAA-NNNN) ; `POST /devis/:id/accepter` (affaire gagnée, entreprise client, facture d'acompte en brouillon) ;
  `POST /devis/:id/refuser` `{ raison }`
- Factures : `GET /factures?statut=` ; `POST /factures` `{ entreprise_id, devis_id?, nature }` ; `GET /factures/:id` (émetteur et client
  figés si émise) ; `PUT /factures/:id` (brouillon : lignes, notes, date_prestation) ; `DELETE` (brouillon) ;
  `POST /factures/:id/emettre` (FA-AAAA-NNNN en transaction, sans trou ; refus si nom, dirigeant, adresse, SIRET ou adresse du client manque ;
  fige émetteur et client) ; `POST /factures/:id/payer` `{ date }` ; `POST /factures/:id/avoir`

### Automatisations (`_crm_auto.php`)
- `GET /automatisations/n8n` → `{ workflows: [{ id, instance, workflow_id, nom, client_id, client_entreprise, crm_entreprise_id, etat,
  active, dernier_statut, derniere_execution, executions_7j, erreurs_7j, description, visible, absent }], synchros }` : TOUS les workflows
  n8n connus (clients, prospection, internes, retirés en fin de liste), erreurs d'abord
- `GET /automatisations` ; `POST` ; `PUT /automatisations/:id` ; `DELETE` ; `GET /automatisations/modeles` ;
  `POST /automatisations/:id/tester` → `{ cibles }` ; `GET /automatisations/journal?limite=`
- `crm_moteur()` : applique les règles actives (anti-doublon par `crm_journal_automatisations`). Lancé par `GET /tableau-de-bord`
  (au plus une fois par minute) et par n8n (`n8n.php`, action `moteur`, jeton existant) toutes les 15 minutes.
- Déclencheurs : affaire_etape_depuis, devis_sans_reponse, facture_echue, prospect_statut_depuis, tache_en_retard, nouvelle_entreprise,
  client_automatisation_en_erreur (une automatisation n8n d'un client en erreur), quotidien.
- Actions : creer_tache, changer_etape, email (à `email_alertes`, via `send_mail()`), webhook (URL http(s) saisie par Arthur).
- Règles par défaut : relance devis 7 j, relance facture échue 1 j, rappel prospect 3 j, devis 3 j après audit, tâche quand une
  automatisation n8n d'un client passe en erreur, résumé quotidien par e-mail à 8 h.

### E-mails de prospection (`_crm_emails.php`, fonctions dans `_crm_brouillons.php`) : onglet « E-mails »
- `GET /emails-prospection` → `{ boite, pret, message, prospects: [{ id, nom, email, metier, commune, objet, message, en_file, maquette }], sans_texte, adresse_differente }` :
  prospects « à contacter » avec une adresse publiée et l'e-mail rédigé par les agents (section « E-mail » du script de contact),
  sans e-mail déjà envoyé, les mieux notés d'abord. `pret` : la clé d'API donne accès à la boîte (sinon `message` dit pourquoi).
- `POST /emails-prospection/:id/envoyer { objet, message }` → `{ envoye_a }` : envoi par l'API Mail de Hostinger
  (`POST https://api.mail.hostinger.com/api/v1/mailboxes/{resourceId}/send`), depuis `arthur.champagne@axionstudio.fr`, à l'adresse de la fiche
  seulement. Refusé si « STOP » manque (422), si le prospect est désinscrit / pas intéressé ou déjà contacté par e-mail, ou si son adresse
  a déjà reçu un e-mail depuis une autre fiche (409), si Hostinger refuse (502, rien d'envoyé). Ensuite : activité « E-mail de prospection
  envoyé » (texte envoyé), tâche de relance unique à J+7, envoi noté dans `crm_envois_file` (origine `manuel`, compte dans le plafond du jour ;
  un e-mail du même prospect resté en file est annulé).
- Réglage dans `axion-config.php` : `'hostinger_mail_token'` (hPanel → Agentic Mail → API access, boîte d'Arthur, actions SMTP/IMAP).
  L'API Mail ne sait pas créer de brouillon (spec OpenAPI 1.4.0) : la relecture se fait dans l'onglet. Le dépôt de vrais brouillons par IMAP
  (`n8n.php`, action `brouillons`, workflow n8n 2) reste possible avec `'crm_imap_password'`. Tests : `scripts/test-crm-emails.py`.

### Envoi groupé et espacé (`_crm_envoi_file.php`) : onglet « E-mails », « Envoyer les e-mails sélectionnés »
- Arthur coche des e-mails (« Tout sélectionner », compteur), clique « Envoyer les e-mails sélectionnés » ; une fenêtre dit combien partiront,
  à quel rythme et quand partiront les derniers, et liste ceux qui ne partiront pas (avec la raison). La relecture un par un reste disponible.
  Un e-mail déjà en file ne peut pas être recoché (`en_file`).
- Table `crm_envois_file` (`_crm_schema.php`) : entreprise, adresse (minuscules), objet et message **figés à la mise en file**, statut
  `en_attente` | `envoi` (en cours) | `envoyé` | `annulé` | `erreur`, origine `file` | `manuel`, `prevu_le`, `envoye_le` (horodatages Unix), erreur.
  État interne dans `crm_parametres` (clés « _ », jamais renvoyées) : `_envoi_prochain`, `_envoi_echecs`, `_envoi_pause`, `_envoi_n8n_le`.
- Mise en file refusée (par e-mail, les autres passent ; `crm_ef_refus()`, commun à la main et à l'envoi automatique) : plus prêt (déjà contacté,
  désinscrit, sans texte), déjà en file, objet en majuscules ou contenant « gratuit », « urgent », « !!! », « € », « promo », message de plus
  de 2 liens, **lien de démo inconnu** (`https://axionstudio.fr/demos/<dossier>/` dont le dossier n'existe pas dans `public/demos/`, hors `_lib`,
  avec un `index.html`), adresse déjà en file / déjà contactée / présente deux fois dans la sélection (jamais deux e-mails à la même adresse,
  même si deux fiches la partagent).
- **Passage** (`crm_ef_passage()`) : au plus UN e-mail, et seulement si : pas en pause ; jour ouvré (lundi à vendredi, hors jours fériés
  français, Pâques compris) entre 8 h et 20 h, heure de Paris ; écart depuis le dernier envoi écoulé (`ecart_minutes`, 2 par défaut, tiré
  au hasard entre 70 % et 130 %, jamais moins d'une minute ; n8n passant toutes les 2 minutes, onglet fermé l'écart réel n'est jamais plus court
  que 2 minutes, ce que l'onglet et le résumé disent quand l'écart réglé est plus court) ; plafond du jour (`emails_par_jour`, envois à la main
  compris) pas atteint ; heure prévue passée. L'élément est réservé
  dans une transaction `BEGIN IMMEDIATE` (deux passages simultanés n'envoient jamais deux e-mails). Juste avant l'envoi, `crm_br_envoyer()`
  est rappelée telle quelle (refus rattrapés par `crm_br_essayer()` : `crm_erreur()` lève `CrmRefus` au lieu de répondre) : désinscrit,
  pas intéressé, déjà contacté, « STOP » absent, adresse déjà contactée → élément en `erreur` avec la raison, le suivant part au passage d'après.
  Hostinger : données refusées (4xx sauf 401/403/429) → élément en erreur ; clé refusée, accès refusé, 429, 5xx ou injoignable → l'e-mail reste
  en attente, et au 3e refus d'affilée la file se met en **pause** (tout de suite si la clé manque ou ne donne pas accès à la boîte).
  Un envoi resté « en cours » plus de 10 minutes passe en erreur, jamais renvoyé d'office.
- Heures prévues recalculées à chaque passage, mise en file et annulation : à l'écart réglé (2 minutes au moins) dans les heures d'envoi, plafond respecté.
- **Envoi automatique** (`envoi_auto` = oui ; `crm_ef_auto()`, au début de chaque passage, n8n ou onglet) : met d'abord en file (origine `auto`),
  dans l'ordre de `crm_br_a_faire` (les mieux notés d'abord), les e-mails prêts ni envoyés ni en file, avec les contrôles de la mise en file à la
  main, plus deux exigences : au moins un lien de démo, vers une démo qui existe (sans lien : « Aucun lien de démo »), et chaque lien de démo est la
  **maquette personnalisée de cette entreprise** (`/maquette/<jeton>/` ou `?pour=<jeton>` de sa ligne `crm_maquettes`), sinon « Maquette personnalisée manquante ». Jamais plus que ce que le
  plafond permet d'envoyer dans les 2 jours ouvrés à venir (file comprise, `crm_ef_auto_places()`). Rien en pause. Transaction `BEGIN IMMEDIATE`.
  Activité « E-mail de prospection mis en file automatiquement » sur la fiche. Un refus est gardé dans `crm_envois_auto_refus` (empreinte = adresse,
  objet, message) : réexaminé seulement si le texte de la fiche change. Jamais repris non plus, au même texte : un e-mail annulé par Arthur ou
  resté en erreur. Réglage sur non (Paramètres ou bouton « Couper l'envoi automatique ») : plus aucune mise en file automatique, et les e-mails
  `auto` pas encore partis sont annulés (« Envoi automatique coupé ») ; ils reviennent si le réglage est remis sur oui. Les e-mails cochés à la
  main ne sont pas touchés.
- Routes : `GET /envoi-file` → `{ maintenant, par_jour, ecart_minutes, n8n_minutes, envoyes_aujourdhui, auto: { actif, a_venir, a_mettre,
  prochain_texte, refuses: [{ id, nom, raison }], nb_refuses } | { actif: false }, en_attente: [{ id, entreprise_id, nom, email, objet, prevu_le,
  prevu_texte, statut }], envoyes, erreurs (14 derniers jours), pause: { raison, depuis } | null, horaires, reprise, n8n_dernier, n8n_en_retard }` ;
  `POST /envoi-file { ids, simuler? }` → `{ acceptes, refuses: [{ id, nom, raison }], debut_prevu, fin_prevue, par_jour, resume }` ;
  `POST /envoi-file/:id/annuler` (409 si plus en attente) ; `POST /envoi-file/annuler-tout` ; `POST /envoi-file/reprendre` (lève la pause) ;
  `POST /envoi-file/passage` (secours : l'onglet E-mails l'appelle chaque minute tant que des e-mails attendent ou que l'envoi automatique est
  activé ; ne fait rien si ce n'est pas l'heure) ; `POST /envoi-file/auto/couper` → `{ annules }` (réglage sur non, file automatique vidée).
- Onglet : bandeau « Envoi automatique activé : 23 e-mails partiront tout seuls, prochain aujourd'hui vers 10 h 08 », lien vers le réglage
  (`?vue=parametres#param-envoi_auto`, le champ reçoit le focus), bouton « Couper l'envoi automatique », liste « Écartés par l'envoi automatique ».
- n8n : `n8n.php`, action `envoi-file` (jeton `X-Axion-Token`) → `{ etat, message, envoye, auto: { mis_en_file, annules } }` (etat : pause, vide, hors_horaires, plafond, attente,
  envoye, erreur, hostinger). Workflow « Axion 4 · E-mails (envoi espacé et réponses) », toutes les 2 minutes (relève des réponses toutes les
  15 minutes), créé inactif. L'onglet signale quand n8n n'est pas passé depuis 30 minutes.
- Pas d'en-tête `List-Unsubscribe` (l'API Mail n'accepte pas d'en-têtes personnalisés) : la désinscription reste la réponse « STOP ».
- Tests : `scripts/test-crm-envoi-file.py` (fausse API Mail, horloge simulée par `CRM_HORLOGE_FICHIER`, uniquement en test).

### Maquettes personnalisées (`_crm_maquettes.php`, API publique `public/api/maquette.php`)
Chaque e-mail de prospection envoyé automatiquement pointe vers une maquette du site du prospect : `https://axionstudio.fr/maquette/<jeton>/` (adresse propre, réécrite par `.htaccess` vers
`public/api/maquette-page.php`, qui sert la page de la démo avec des adresses de fichiers absolues, le titre et la description de la maquette,
et le jeton dans `<meta name="axion-maquette">` ; l'ancienne forme `https://axionstudio.fr/demos/<dossier>/?pour=<jeton>` marche aussi)
(`<dossier>` : une démo de `public/demos/`, hors `_lib` ; `<jeton>` : 24 caractères hexadécimaux minuscules). La démo (`public/demos/_lib/perso.js`)
appelle l'API publique et remplit la page ; sans `?pour=` ou avec un jeton inconnu, la démo fictive s'affiche normalement.
- **Fichier par prospect** : `~/Documents/Axion-prospection/maquettes/<siren>.json` (écrit par l'agent de prospection, jamais dans le dépôt) :
  `{ version: 1, jeton, dossier, entreprise: { nom, metier, commune, departement?, telephone?, zone }, titre_page, hero: { surtitre, titre, texte },
  prestations: [{ titre, texte }], atouts: [texte], etapes: [{ titre, texte }], faq: [{ q, r }], cta }`.
- **Import** : `scripts/envoyer-prospects.mjs` lit `maquettes/*.json` et les envoie dans `maquettes` (`POST /import/prospects` ou n8n `prospects`) ; il affiche
  « 42 maquettes enregistrées, 1 refusée : » puis `<siren> <raison>` (un JSON illisible est signalé sur le Mac et pas envoyé). Le serveur vérifie
  strictement chaque fichier et le refuse en entier, avec la raison, s'il ne respecte pas : champs exactement ceux ci-dessus (inconnu ou manquant :
  refus ; `departement` et `telephone` facultatifs, `telephone` vide accepté), `version` 1, jeton de 24 hexadécimaux minuscules et pas déjà pris par
  une autre entreprise, dossier existant, texte brut sur une ligne (ni `<`, `>`, entité HTML, lien, adresse e-mail, retour à la ligne ou caractère
  invisible), longueurs (nom 80, métier 2 à 6 mots et 60, commune 80, département 60, téléphone français, zone 4 à 10 communes de 60, titre_page 120,
  surtitre 60, titre 70, texte 260, prestations 3 à 6 de 50 / 200, atouts 2 à 4 de 90, étapes 3 à 4 de 50 / 160, FAQ 3 à 4 de 90 / 260, cta 40).
  L'entreprise doit exister (dans le CSV du même import ou déjà dans le CRM) et ne pas être désinscrite.
- **Mise à jour** : une maquette déjà enregistrée est remplacée tant qu'aucun e-mail de prospection n'est parti (activité « E-mail de prospection envoyé »
  ou file `envoi` / `envoyé`) ; ensuite elle est **figée**, jeton compris (compté dans `figees`). Tant qu'un e-mail en file d'attente porte son lien,
  le contenu peut changer mais pas le jeton ni le dossier (refus). Chaque enregistrement efface le refus mémorisé de l'envoi automatique pour cette
  fiche (`crm_envois_auto_refus`) : l'e-mail est réexaminé au passage suivant. Historique : « Maquette personnalisée enregistrée / mise à jour (import) ».
- **Table** `crm_maquettes` : `id, entreprise_id (unique), jeton (unique), dossier, contenu (JSON sans le jeton), cree_le, maj_le, vues, premiere_vue, derniere_vue`.
- **API publique** `GET /api/maquette.php?t=<jeton>` (sans connexion) → 200 `{ ok: true, dossier, contenu }` ; 404 `{ ok: false }` si le jeton est
  inconnu ou mal formé ; 405 si ce n'est pas un GET ; 429 au-delà de 60 appels par heure et par adresse IP (`hit_limit`, `client_ip`). En-têtes
  `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow` (`.htaccess` ne la met pas en cache : ses règles visent `.js`, `.css`, `.woff2`, `.html`
  et elle ne commence pas par « _ »). Chaque appel compte une ouverture ; la première (transaction `BEGIN IMMEDIATE`, une seule fois) ajoute
  l'activité « A ouvert sa maquette », la tâche du jour « Appeler <Entreprise> : il a ouvert sa maquette » (priorité haute) et envoie une alerte
  à `email_alertes` (`send_mail()`, après la réponse). Prospect désinscrit : l'ouverture est notée, sans tâche ni alerte.
  **Ne comptent pas** : l'administrateur connecté (session active, par exemple « Voir la maquette » depuis le CRM) et les robots (agent utilisateur
  contenant bot, crawl, spider, headless, lighthouse, preview, scanner…).
- **Écrans** : onglet E-mails, lien « Voir la maquette » (nouvel onglet) à côté de chaque e-mail qui en a une ; fiche entreprise, ligne
  « Maquette : ouverte 3 fois, dernière le 12/12 à 10 h 05 » ou « pas encore ouverte », avec un lien « Voir ».
- Tests : `scripts/test-crm-maquettes.py` (base de test, fausse API Mail, prospects inventés).

### Réponses aux e-mails de prospection (`_crm_reponses.php`) : onglet « Réponses »
- Relève de la boîte de réception (`INBOX`) de `arthur.champagne@axionstudio.fr` par l'API Mail de Hostinger, même jeton que l'envoi
  (`hostinger_mail_token`) : `POST …/folders/INBOX/messages/search?page=&perPage=100&sort=-uid { since }` depuis la dernière relève complète
  moins 2 jours (30 jours la première fois), puis pour chaque message d'un prospect connu `GET …/{uid}/source` (en-têtes seulement, 64 Ko au plus)
  et `GET …/{uid}/text`. **Lecture seule** : aucun appel qui supprime, déplace ou marque un message (`/text` et `/source` ne changent pas `\Seen`).
  40 messages de prospects lus en détail par relève au plus ; la suite au passage suivant.
- Déjà traité ? Table `crm_emails_recus` (dossier, uid, message_id ; Message-ID unique) : un message n'est jamais traité deux fois,
  même par deux relèves simultanées (transaction `BEGIN IMMEDIATE`). Chaque relève est notée dans `crm_releves_emails`.
- Rattachement : adresse de l'expéditeur = e-mail de la fiche ou d'un contact (sans tenir compte des majuscules), prospects seulement,
  ceux déjà contactés par e-mail d'abord.
- Texte lu sans la citation de notre e-mail (lignes « > », « Le … a écrit : », « On … wrote: », « De : », « -----Original Message----- »,
  trait de soulignés, blocs cités du HTML) et sans notre phrase « répondez STOP ». Un « STOP » présent seulement dans la citation ne compte pas.
- **STOP** (« STOP » en majuscules, réponse qui commence par « stop », « désinscrire », « ne plus me contacter », « ne m'écrivez plus »,
  « retirez-moi », « supprimez mon adresse », « unsubscribe »…) : fiche `désinscrit` (l'import ne la change plus jamais), toutes ses tâches
  ouvertes cochées avec « · annulée (désinscrit par e-mail) », activité « Désinscription demandée par e-mail ».
- **Autre réponse** : à traiter dans l'onglet, relance J+7 cochée « · annulée (il a répondu) », tâche « Répondre à <Entreprise> » pour le jour
  même (priorité haute), activité « Réponse reçue à l'e-mail de prospection » avec le texte. Le statut de prospection ne change pas.
- **Ignorés** (comptés, jamais affichés) : réponses automatiques (`Auto-Submitted` autre que `no`, `X-Autoreply`, `X-Autorespond`,
  `Precedence: auto_reply/bulk/junk`, avis de non-remise, expéditeur `no-reply`/`mailer-daemon`, objet « Réponse automatique », « Absence »,
  « Out of office », « Accusé de réception »…), expéditeurs inconnus (rien de leur contenu n'est gardé), prospects déjà désinscrits.
- Routes : `GET /reponses-prospection` → `{ boite, pret, message, cle_absente, a_traiter, reponses: [{ id, entreprise_id, entreprise,
  statut_prospection, expediteur, objet, texte, recu_le, statut, traite_le }], desinscriptions, derniere_releve, ignores }` (à traiter d'abord,
  puis traitées) ; `GET /reponses-prospection/compte` → `{ a_traiter }` (compteur de l'onglet, rappel de l'Accueil) ;
  `POST /reponses-prospection/relever` (bouton « Vérifier maintenant », 502 avec un message clair si la clé manque ou ne donne pas accès à la boîte) ;
  `POST /reponses-prospection/:id/traiter` (coche aussi la tâche « Répondre à … ») ; `POST /reponses-prospection/:id/sans-suite`
  (statut `pas intéressé` sauf si désinscrit, tâches ouvertes annulées, activité).
- n8n : `n8n.php`, action `reponses` (jeton `X-Axion-Token`) → `{ lus, stop, reponses, ignores, restants, depuis }`, ou 502 `{ erreur }`.
  Workflow « Axion 4 · E-mails (envoi espacé et réponses) » (`automatisations/n8n/axion-4-reponses-emails.json`), relève toutes les 15 minutes, créé inactif.
- Tests : `scripts/test-crm-reponses.py` (fausse API Mail).

## Écrans (`src/pages/admin/`)
Onglets de l'administration, dans cet ordre : **Accueil** (journée d'Arthur + l'actuel « À traiter »), **Entreprises** (prospects et clients ;
la fiche d'un client regroupe la fiche CRM ET tout ce que montrait l'ancienne fiche client : compte de l'espace client, automatisations
n8n, accès demandés, suppression), **Pipeline**, **Tâches**, **E-mails**, **Réponses** (réponses des prospects, avec un compteur ; rappel sur l'Accueil), **Devis**, **Factures**, **Automatisations** (règles du CRM + workflows n8n :
prospection, sans client, synchronisations), **Paramètres** (facturation, alertes, import des prospects, journal des e-mails, aide n8n).
Composants de l'ancienne administration déplacés dans `src/pages/admin/n8n.jsx` (exports nommés) : `WorkflowsProspection({ autos })`,
`WorkflowsSansClient({ orphelins, clients, onChange })`, `Synchros({ synchros, onChange })`, `JournalEmails({ emails })`, `AideN8n()`.
Leurs données viennent de `api.admin.tableau()` (`src/espace/api.js`).
Toutes les pages sont aussi rendues au build (pré-rendu) : rien qui touche `window` ou `document` en dehors d'un effet.
Impression d'un devis ou d'une facture : `?vue=imprimer&sorte=facture&id=…`, sans le cadre de l'administration.

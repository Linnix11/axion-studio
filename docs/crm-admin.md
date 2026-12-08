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
  dans trois fichiers : `_crm_relation.php`, `_crm_ventes.php`, `_crm_auto.php`. Erreur : `crm_erreur(422, 'Message clair', ['champ' => '…'])`.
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
- `GET /entreprises/:id` → `{ entreprise, contacts, affaires, activites, taches, devis, factures, client }` où `client` = le compte de l'espace
  client lié (id, compte, derniere_connexion) ou null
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
  renvoie `{ ajoutes, mis_a_jour, inchanges }`
  (même import par `n8n.php`, action `prospects`, avec le jeton de n8n : envoyé depuis le Mac par `scripts/envoyer-prospects.mjs`)

### Ventes (`_crm_ventes.php`)
- `GET /parametres` ; `PUT /parametres` : nom_entreprise, dirigeant, forme_juridique (EI), adresse, siret, email, telephone, iban,
  mention_tva, delai_paiement_jours, penalites_retard, indemnite_recouvrement, escompte, webhook_n8n, email_alertes, resume_quotidien (oui/non)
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
- `GET /emails-prospection` → `{ boite, pret, message, prospects: [{ id, nom, email, metier, commune, objet, message }], sans_texte, adresse_differente }` :
  prospects « à contacter » avec une adresse publiée et l'e-mail rédigé par les agents (section « E-mail » du script de contact),
  sans e-mail déjà envoyé, les mieux notés d'abord. `pret` : la clé d'API donne accès à la boîte (sinon `message` dit pourquoi).
- `POST /emails-prospection/:id/envoyer { objet, message }` → `{ envoye_a }` : envoi par l'API Mail de Hostinger
  (`POST https://api.mail.hostinger.com/api/v1/mailboxes/{resourceId}/send`), depuis `arthur.champagne@axionstudio.fr`, à l'adresse de la fiche
  seulement. Refusé si « STOP » manque (422), si le prospect est désinscrit / pas intéressé ou déjà contacté par e-mail (409), si Hostinger
  refuse (502, rien d'envoyé). Ensuite : activité « E-mail de prospection envoyé » (texte envoyé) et tâche de relance unique à J+7.
- Réglage dans `axion-config.php` : `'hostinger_mail_token'` (hPanel → Agentic Mail → API access, boîte d'Arthur, actions SMTP/IMAP).
  L'API Mail ne sait pas créer de brouillon (spec OpenAPI 1.4.0) : la relecture se fait dans l'onglet. Le dépôt de vrais brouillons par IMAP
  (`n8n.php`, action `brouillons`, workflow n8n 2) reste possible avec `'crm_imap_password'`. Tests : `scripts/test-crm-emails.py`.

## Écrans (`src/pages/admin/`)
Onglets de l'administration, dans cet ordre : **Accueil** (journée d'Arthur + l'actuel « À traiter »), **Entreprises** (prospects et clients ;
la fiche d'un client regroupe la fiche CRM ET tout ce que montrait l'ancienne fiche client : compte de l'espace client, automatisations
n8n, accès demandés, suppression), **Pipeline**, **Tâches**, **Devis**, **Factures**, **Automatisations** (règles du CRM + workflows n8n :
prospection, sans client, synchronisations), **Paramètres** (facturation, alertes, import des prospects, journal des e-mails, aide n8n).
Composants de l'ancienne administration déplacés dans `src/pages/admin/n8n.jsx` (exports nommés) : `WorkflowsProspection({ autos })`,
`WorkflowsSansClient({ orphelins, clients, onChange })`, `Synchros({ synchros, onChange })`, `JournalEmails({ emails })`, `AideN8n()`.
Leurs données viennent de `api.admin.tableau()` (`src/espace/api.js`).
Toutes les pages sont aussi rendues au build (pré-rendu) : rien qui touche `window` ou `document` en dehors d'un effet.
Impression d'un devis ou d'une facture : `?vue=imprimer&sorte=facture&id=…`, sans le cadre de l'administration.

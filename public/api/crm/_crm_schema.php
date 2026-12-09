<?php
// Tables du CRM (préfixe crm_), dans la même base SQLite que l'espace client. Référence commune : docs/crm-admin.md.
// Un client de l'espace client (table clients) a sa fiche CRM (crm_entreprises.client_id) : créée ici si elle manque.

function crm_db(): PDO {
  static $pret = false;
  $pdo = db();
  if ($pret) return $pdo;
  $pdo->exec(<<<SQL
    CREATE TABLE IF NOT EXISTS crm_entreprises (
      id INTEGER PRIMARY KEY,
      nom TEXT NOT NULL,
      siren TEXT UNIQUE,
      metier TEXT NOT NULL DEFAULT '',
      adresse TEXT NOT NULL DEFAULT '',
      code_postal TEXT NOT NULL DEFAULT '',
      commune TEXT NOT NULL DEFAULT '',
      site TEXT NOT NULL DEFAULT '',
      telephone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'prospect',            -- prospect | client | ancien_client | partenaire
      statut_prospection TEXT NOT NULL DEFAULT 'à contacter',
      score INTEGER,
      source TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      client_id INTEGER UNIQUE REFERENCES clients(id) ON DELETE SET NULL,   -- compte de l'espace client, s'il existe
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      maj_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_contacts (
      id INTEGER PRIMARY KEY,
      entreprise_id INTEGER REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      prenom TEXT NOT NULL DEFAULT '', nom TEXT NOT NULL DEFAULT '', role TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '', telephone TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_affaires (
      id INTEGER PRIMARY KEY,
      entreprise_id INTEGER NOT NULL REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      titre TEXT NOT NULL,
      etape TEXT NOT NULL DEFAULT 'nouveau',           -- nouveau | contacté | audit planifié | audit fait | devis envoyé | gagné | perdu
      montant REAL NOT NULL DEFAULT 0, offre TEXT NOT NULL DEFAULT '', date_prevue TEXT NOT NULL DEFAULT '',
      raison_perte TEXT NOT NULL DEFAULT '',
      etape_depuis TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      maj_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_activites (
      id INTEGER PRIMARY KEY,
      entreprise_id INTEGER REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      contact_id INTEGER REFERENCES crm_contacts(id) ON DELETE SET NULL,
      affaire_id INTEGER REFERENCES crm_affaires(id) ON DELETE SET NULL,
      type TEXT NOT NULL DEFAULT 'note',               -- appel | email | rdv | note | courrier | systeme
      date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      resume TEXT NOT NULL DEFAULT '', resultat TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS crm_taches (
      id INTEGER PRIMARY KEY,
      titre TEXT NOT NULL, echeance TEXT NOT NULL DEFAULT '',
      fait INTEGER NOT NULL DEFAULT 0, fait_le TEXT, priorite INTEGER NOT NULL DEFAULT 2,
      entreprise_id INTEGER REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      affaire_id INTEGER REFERENCES crm_affaires(id) ON DELETE SET NULL,
      origine TEXT NOT NULL DEFAULT 'manuel',          -- manuel | auto:<id>
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_devis (
      id INTEGER PRIMARY KEY,
      numero TEXT UNIQUE,
      entreprise_id INTEGER NOT NULL REFERENCES crm_entreprises(id),
      affaire_id INTEGER REFERENCES crm_affaires(id) ON DELETE SET NULL,
      date TEXT NOT NULL DEFAULT (date('now','localtime')),
      validite_jours INTEGER NOT NULL DEFAULT 30,
      statut TEXT NOT NULL DEFAULT 'brouillon',        -- brouillon | envoyé | accepté | refusé
      lignes TEXT NOT NULL DEFAULT '[]', total REAL NOT NULL DEFAULT 0, acompte_pct INTEGER NOT NULL DEFAULT 30,
      notes TEXT NOT NULL DEFAULT '', envoye_le TEXT,
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_factures (
      id INTEGER PRIMARY KEY,
      numero TEXT UNIQUE,                               -- FA-AAAA-NNNN à l'émission, continu
      entreprise_id INTEGER NOT NULL REFERENCES crm_entreprises(id),
      devis_id INTEGER REFERENCES crm_devis(id) ON DELETE SET NULL,
      nature TEXT NOT NULL DEFAULT 'simple',           -- simple | acompte | solde | avoir
      date TEXT NOT NULL DEFAULT (date('now','localtime')),
      echeance TEXT NOT NULL DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'brouillon',        -- brouillon | émise | payée | annulée
      lignes TEXT NOT NULL DEFAULT '[]', total REAL NOT NULL DEFAULT 0,
      payee_le TEXT, notes TEXT NOT NULL DEFAULT '',
      date_prestation TEXT NOT NULL DEFAULT '',
      instantane TEXT NOT NULL DEFAULT '',             -- émetteur et client figés à l'émission
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_automatisations (
      id INTEGER PRIMARY KEY,
      nom TEXT NOT NULL, declencheur TEXT NOT NULL, parametres TEXT NOT NULL DEFAULT '{}',
      action TEXT NOT NULL, action_parametres TEXT NOT NULL DEFAULT '{}',   -- creer_tache | changer_etape | email | webhook
      actif INTEGER NOT NULL DEFAULT 1, derniere_execution TEXT,
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS crm_journal_automatisations (
      id INTEGER PRIMARY KEY,
      automatisation_id INTEGER NOT NULL REFERENCES crm_automatisations(id) ON DELETE CASCADE,
      cible TEXT NOT NULL, date TEXT NOT NULL DEFAULT (datetime('now','localtime')), resultat TEXT NOT NULL DEFAULT '',
      UNIQUE (automatisation_id, cible)
    );
    CREATE TABLE IF NOT EXISTS crm_parametres (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL DEFAULT '');
    -- Réponses aux e-mails de prospection (_crm_reponses.php) : chaque message lu dans la boîte, une seule fois
    CREATE TABLE IF NOT EXISTS crm_emails_recus (
      id INTEGER PRIMARY KEY,
      dossier TEXT NOT NULL, uid INTEGER NOT NULL, message_id TEXT NOT NULL DEFAULT '',
      recu_le TEXT NOT NULL DEFAULT '',
      categorie TEXT NOT NULL,                         -- reponse | stop | auto | inconnu | ignore
      entreprise_id INTEGER REFERENCES crm_entreprises(id) ON DELETE SET NULL,
      expediteur TEXT NOT NULL DEFAULT '', objet TEXT NOT NULL DEFAULT '', texte TEXT NOT NULL DEFAULT '',
      statut TEXT NOT NULL DEFAULT '',                 -- réponses : à traiter | traité | sans suite
      tache_id INTEGER REFERENCES crm_taches(id) ON DELETE SET NULL,
      traite_le TEXT,
      lu_le TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_crm_emails_recus_uid ON crm_emails_recus(dossier, uid);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_crm_emails_recus_mid ON crm_emails_recus(message_id) WHERE message_id <> '';
    CREATE INDEX IF NOT EXISTS idx_crm_emails_recus_statut ON crm_emails_recus(categorie, statut);
    CREATE TABLE IF NOT EXISTS crm_releves_emails (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL DEFAULT (datetime('now','localtime')), depuis TEXT NOT NULL DEFAULT '',
      lus INTEGER NOT NULL DEFAULT 0, stop INTEGER NOT NULL DEFAULT 0, reponses INTEGER NOT NULL DEFAULT 0, ignores INTEGER NOT NULL DEFAULT 0,
      complet INTEGER NOT NULL DEFAULT 1, erreur TEXT NOT NULL DEFAULT ''
    );
    -- File d'envoi espacé des e-mails de prospection (_crm_envoi_file.php) : un e-mail par passage, jamais de rafale.
    -- Les envois faits un par un depuis l'onglet E-mails y sont aussi notés (origine « manuel ») : ils comptent dans le plafond du jour.
    CREATE TABLE IF NOT EXISTS crm_envois_file (
      id INTEGER PRIMARY KEY,
      entreprise_id INTEGER REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      email TEXT NOT NULL,                              -- adresse en minuscules, au moment de la mise en file
      objet TEXT NOT NULL, message TEXT NOT NULL,       -- figés au moment de la mise en file
      statut TEXT NOT NULL DEFAULT 'en_attente',        -- en_attente | envoi (en cours) | envoyé | annulé | erreur
      origine TEXT NOT NULL DEFAULT 'file',             -- file (cochés par Arthur) | auto (envoi automatique) | manuel
      prevu_le INTEGER, envoye_le INTEGER,              -- horodatages Unix (heure prévue, approximative ; heure d'envoi)
      erreur TEXT NOT NULL DEFAULT '',
      cree_le INTEGER NOT NULL, maj_le INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_crm_envois_file ON crm_envois_file(statut, prevu_le);
    CREATE INDEX IF NOT EXISTS idx_crm_envois_file_email ON crm_envois_file(email);
    -- Envoi automatique : e-mails refusés par les contrôles, pour ne pas les réessayer à chaque passage.
    -- empreinte = adresse, objet et message au moment du refus : un nouveau texte sur la fiche les fait réexaminer.
    CREATE TABLE IF NOT EXISTS crm_envois_auto_refus (
      entreprise_id INTEGER PRIMARY KEY REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      empreinte TEXT NOT NULL, raison TEXT NOT NULL DEFAULT '', le INTEGER NOT NULL
    );
    -- Maquettes personnalisées (_crm_maquettes.php) : une par entreprise, ouverte par /demos/<dossier>/?pour=<jeton>.
    -- contenu = l'objet JSON importé, sans le jeton. Dates au format 'AAAA-MM-JJ HH:MM:SS' (heure locale).
    CREATE TABLE IF NOT EXISTS crm_maquettes (
      id INTEGER PRIMARY KEY,
      entreprise_id INTEGER NOT NULL UNIQUE REFERENCES crm_entreprises(id) ON DELETE CASCADE,
      jeton TEXT NOT NULL UNIQUE,                       -- 24 caractères hexadécimaux minuscules
      dossier TEXT NOT NULL,                            -- démo de public/demos/
      contenu TEXT NOT NULL,
      cree_le TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      maj_le TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      vues INTEGER NOT NULL DEFAULT 0,                  -- ouvertures par le prospect (jamais celles de l'administrateur)
      premiere_vue TEXT, derniere_vue TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_crm_affaires_etape ON crm_affaires(etape);
    CREATE INDEX IF NOT EXISTS idx_crm_activites ON crm_activites(entreprise_id, date);
    CREATE INDEX IF NOT EXISTS idx_crm_taches ON crm_taches(fait, echeance);
  SQL);
  // Chaque client de l'espace client a sa fiche CRM
  $pdo->exec("INSERT INTO crm_entreprises (nom, email, telephone, type, statut_prospection, source, client_id, notes)
              SELECT c.entreprise, c.email, c.telephone, 'client', 'intéressé', 'espace client', c.id, ''
              FROM clients c WHERE NOT EXISTS (SELECT 1 FROM crm_entreprises e WHERE e.client_id = c.id)");
  $pret = true;
  return $pdo;
}

/** Note un événement dans l'historique d'une entreprise. */
function crm_journaliser(?int $entreprise_id, string $resume, string $type = 'systeme', ?int $affaire_id = null, string $resultat = ''): void {
  crm_db()->prepare('INSERT INTO crm_activites (entreprise_id, affaire_id, type, resume, resultat) VALUES (?, ?, ?, ?, ?)')
    ->execute([$entreprise_id, $affaire_id, $type, $resume, $resultat]);
}

/** Lignes [{designation, quantite, prix_unitaire}] → total arrondi au centime. */
function crm_total(array $lignes): float {
  $t = 0.0;
  foreach ($lignes as $l) $t += (float) ($l['quantite'] ?? 0) * (float) ($l['prix_unitaire'] ?? 0);
  return round($t, 2);
}

/** Paramètres de facturation (nom, SIRET, mentions…) en tableau. */
function crm_parametres(): array {
  return crm_db()->query('SELECT cle, valeur FROM crm_parametres')->fetchAll(PDO::FETCH_KEY_PAIR);
}

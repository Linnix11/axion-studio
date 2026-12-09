<?php
// CRM, partie « relation » : entreprises, contacts, historique, affaires, tâches, tableau de bord, recherche,
// import de la prospection, création du compte de l'espace client depuis une fiche. Contrat : docs/crm-admin.md.
// Chargé par crm.php (crm_route, crm_erreur, crm_db). Logique reprise du CRM local (~/Desktop/axion-crm/server/routes).

require_once __DIR__ . '/_crm_maquettes.php';

const CRM_REL_TYPES = ['prospect', 'client', 'ancien_client', 'partenaire'];
const CRM_REL_STATUTS = ['à analyser', 'à contacter', 'appelé', 'rappeler', 'intéressé', 'pas intéressé', 'désinscrit'];
const CRM_REL_ACTIVITES = ['appel', 'email', 'rdv', 'note', 'courrier'];   // « systeme » : réservé au journal automatique
const CRM_REL_ETAPES = ['nouveau', 'contacté', 'audit planifié', 'audit fait', 'devis envoyé', 'gagné', 'perdu'];
const CRM_REL_SOURCE_PROSPECTION = 'prospection sans site';
const CRM_REL_CSV_MAX = 2000000;      // prospects.csv : 2 Mo au plus
const CRM_REL_NOTE_MAX = 200000;      // une fiche ou un script : 200 Ko au plus
const CRM_REL_FICHIERS_MAX = 5000;    // nombre de fiches (ou de scripts) par import
const CRM_REL_LIGNES_MAX = 20000;

// Typographie française : espace insécable avant « : », fine insécable avant ; ? !
const CRM_REL_DP = "\u{a0}:";
const CRM_REL_G1 = "«\u{a0}";
const CRM_REL_G2 = "\u{a0}»";
const CRM_REL_A_CORRIGER = "Certains champs sont à corriger.";

function crm_rel_un(string $sql, array $p = []): ?array {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  $r = $st->fetch();
  return $r === false ? null : $r;
}

function crm_rel_tous(string $sql, array $p = []): array {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  return $st->fetchAll();
}

function crm_rel_exec(string $sql, array $p = []): PDOStatement {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  return $st;
}

/** Tout ou rien. */
function crm_rel_transaction(callable $fn) {
  $pdo = crm_db();
  $pdo->beginTransaction();
  try { $r = $fn(); $pdo->commit(); return $r; }
  catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
}

/** Identifiant entier positif tiré de l'adresse, sinon 404. */
function crm_rel_id($v, string $quoi): int {
  $n = filter_var($v, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
  if ($n === false) crm_erreur(404, "$quoi introuvable.");
  return $n;
}

/** Identifiant facultatif dans un corps JSON : null si vide, sinon entier (0 si invalide). */
function crm_rel_id_facultatif($v): ?int {
  if ($v === null || $v === '' || $v === false) return null;
  $n = filter_var($v, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
  return $n === false ? 0 : $n;
}

function crm_rel_email_valide(string $e): bool {
  return filter_var($e, FILTER_VALIDATE_EMAIL) !== false;
}

/** Motif LIKE échappé (\ % _). */
function crm_rel_motif(string $q): string {
  return '%' . addcslashes($q, '\\%_') . '%';
}

/** Date AAAA-MM-JJ ou AAAA-MM-JJ HH:MM(:SS) → forme stockée, null si invalide, '' si vide. */
function crm_rel_date(string $d): ?string {
  if ($d === '') return '';
  if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/', $d, $m)) return null;
  if (!checkdate((int) $m[2], (int) $m[3], (int) $m[1])) return null;
  if (!isset($m[4])) return $d;
  if ((int) $m[4] > 23 || (int) $m[5] > 59 || (int) ($m[6] ?? 0) > 59) return null;
  return strlen($d) === 16 ? $d . ':00' : $d;
}

// ——— Entreprises ———

const CRM_REL_CHAMPS_ENTREPRISE = ['nom', 'siren', 'metier', 'adresse', 'code_postal', 'commune', 'site', 'telephone', 'email',
  'type', 'statut_prospection', 'score', 'source', 'tags', 'notes'];
const CRM_REL_CHAMPS_CONTACT = ['prenom', 'nom', 'role', 'email', 'telephone', 'notes'];

function crm_rel_entreprise(int $id): array {
  $e = crm_rel_un('SELECT * FROM crm_entreprises WHERE id = ?', [$id]);
  if (!$e) crm_erreur(404, 'Entreprise introuvable.');
  return $e;
}

/** Vérifie et normalise une fiche complète (après fusion avec l'existant). */
function crm_rel_verifier_entreprise(array $e, ?int $idActuel = null): array {
  $longueurs = ['nom' => 160, 'siren' => 20, 'metier' => 120, 'adresse' => 250, 'code_postal' => 10, 'commune' => 120, 'site' => 250,
    'telephone' => 30, 'email' => 200, 'type' => 30, 'statut_prospection' => 30, 'source' => 120, 'tags' => 250];
  $v = [];
  foreach ($longueurs as $c => $max) $v[$c] = text($e[$c] ?? '', $max);
  $v['notes'] = long_text($e['notes'] ?? '', 20000);
  $champs = [];
  if ($v['nom'] === '') $champs['nom'] = 'Le nom de l’entreprise est obligatoire.';
  if ($v['type'] === '') $v['type'] = 'prospect';
  if (!in_array($v['type'], CRM_REL_TYPES, true)) $champs['type'] = 'Choisissez' . CRM_REL_DP . ' prospect, client, ancien client ou partenaire.';
  if ($v['statut_prospection'] === '') $v['statut_prospection'] = 'à contacter';
  if (!in_array($v['statut_prospection'], CRM_REL_STATUTS, true)) $champs['statut_prospection'] = 'Statut de prospection inconnu.';
  $v['email'] = strtolower($v['email']);
  if ($v['email'] !== '' && !crm_rel_email_valide($v['email'])) $champs['email'] = 'Adresse e-mail invalide (exemple' . CRM_REL_DP . ' nom@domaine.fr).';
  $v['siren'] = preg_replace('/\s+/', '', $v['siren']);
  if ($v['siren'] !== '') {
    if (!preg_match('/^\d{9}$/', $v['siren'])) $champs['siren'] = 'Le SIREN compte 9 chiffres.';
    else {
      $autre = crm_rel_un('SELECT id, nom FROM crm_entreprises WHERE siren = ? AND id IS NOT ?', [$v['siren'], $idActuel]);
      if ($autre) $champs['siren'] = 'Ce SIREN est déjà celui de ' . CRM_REL_G1 . $autre['nom'] . CRM_REL_G2 . '.';
    }
  }
  if ($v['code_postal'] !== '' && !preg_match('/^\d{5}$/', $v['code_postal'])) $champs['code_postal'] = 'Le code postal compte 5 chiffres.';
  $score = $e['score'] ?? null;
  if ($score === null || $score === '') $v['score'] = null;
  else {
    $s = filter_var($score, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 5]]);
    if ($s === false) $champs['score'] = 'Le score est un nombre entier de 0 à 5.';
    else $v['score'] = $s;
  }
  if ($champs) crm_erreur(422, CRM_REL_A_CORRIGER, $champs);
  if ($v['siren'] === '') $v['siren'] = null;
  return $v;
}

function crm_rel_inserer_entreprise(array $v): int {
  $c = CRM_REL_CHAMPS_ENTREPRISE;
  crm_rel_exec('INSERT INTO crm_entreprises (' . implode(', ', $c) . ') VALUES (' . implode(', ', array_fill(0, count($c), '?')) . ')',
    array_map(fn($k) => $v[$k], $c));
  return (int) crm_db()->lastInsertId();
}

/** Compte de l'espace client lié (état comme compte_state() d'admin.php), ou null. */
function crm_rel_client(?int $clientId): ?array {
  if (!$clientId) return null;
  $c = crm_rel_un("SELECT c.id, c.slug, c.email, u.id AS user_id, u.password_hash IS NOT NULL AS active_compte, u.actif AS acces, u.derniere_connexion
                   FROM clients c LEFT JOIN users u ON u.client_id = c.id AND u.role = 'client' WHERE c.id = ?", [$clientId]);
  if (!$c) return null;
  $compte = !$c['user_id'] ? 'sans-compte' : (!$c['acces'] ? 'suspendu' : ($c['active_compte'] ? 'actif' : 'invite'));
  return ['id' => (int) $c['id'], 'slug' => $c['slug'], 'email' => $c['email'], 'compte' => $compte,
          'derniere_connexion' => $c['derniere_connexion'] ? (int) $c['derniere_connexion'] : null];
}

function crm_rel_verifier_contact(array $c): array {
  $v = ['prenom' => text($c['prenom'] ?? '', 80), 'nom' => text($c['nom'] ?? '', 120), 'role' => text($c['role'] ?? '', 120),
        'email' => strtolower(text($c['email'] ?? '', 200)), 'telephone' => text($c['telephone'] ?? '', 30), 'notes' => long_text($c['notes'] ?? '', 4000)];
  $champs = [];
  if ($v['prenom'] === '' && $v['nom'] === '' && $v['email'] === '' && $v['telephone'] === '') $champs['nom'] = 'Indiquez au moins un nom, un e-mail ou un téléphone.';
  if ($v['email'] !== '' && !crm_rel_email_valide($v['email'])) $champs['email'] = 'Adresse e-mail invalide (exemple' . CRM_REL_DP . ' nom@domaine.fr).';
  if ($champs) crm_erreur(422, CRM_REL_A_CORRIGER, $champs);
  return $v;
}

function crm_rel_nom_contact(array $c): string {
  return trim(($c['prenom'] ?? '') . ' ' . ($c['nom'] ?? '')) ?: ($c['email'] ?: $c['telephone']);
}

crm_route('GET', '/entreprises', function ($p, $q) {
  $texte = text($q['q'] ?? '', 120);
  $motif = crm_rel_motif($texte);
  $type = text($q['type'] ?? '', 30);
  $statut = text($q['statut'] ?? '', 30);
  $lignes = crm_rel_tous("SELECT e.*,
      (SELECT COUNT(*) FROM crm_affaires a WHERE a.entreprise_id = e.id) AS nb_affaires,
      (SELECT json_object('id', t.id, 'titre', t.titre, 'echeance', t.echeance) FROM crm_taches t
        WHERE t.entreprise_id = e.id AND t.fait = 0 ORDER BY t.echeance = '', t.echeance, t.priorite LIMIT 1) AS prochaine_tache
    FROM crm_entreprises e
    WHERE (? = '' OR e.nom LIKE ? ESCAPE '\\' OR e.commune LIKE ? ESCAPE '\\' OR e.metier LIKE ? ESCAPE '\\'
           OR e.siren LIKE ? ESCAPE '\\' OR e.email LIKE ? ESCAPE '\\' OR e.telephone LIKE ? ESCAPE '\\')
      AND (? = '' OR e.type = ?)
      AND (? = '' OR e.statut_prospection = ?)
    ORDER BY e.maj_le DESC, e.id DESC",
    [$texte, $motif, $motif, $motif, $motif, $motif, $motif, $type, $type, $statut, $statut]);
  foreach ($lignes as &$l) $l['prochaine_tache'] = $l['prochaine_tache'] ? json_decode($l['prochaine_tache'], true) : null;
  return $lignes;
});

crm_route('POST', '/entreprises', function ($p, $q, $corps) {
  $v = crm_rel_verifier_entreprise($corps);
  $id = crm_rel_inserer_entreprise($v);
  crm_journaliser($id, 'Entreprise créée' . ($v['source'] !== '' ? ' (source' . CRM_REL_DP . ' ' . $v['source'] . ')' : ''));
  return crm_rel_entreprise($id);
});

crm_route('GET', '/entreprises/:id', function ($p) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  $e = crm_rel_entreprise($id);
  return [
    'entreprise' => $e,
    'contacts' => crm_rel_tous('SELECT * FROM crm_contacts WHERE entreprise_id = ? ORDER BY nom, prenom', [$id]),
    'affaires' => crm_rel_tous('SELECT * FROM crm_affaires WHERE entreprise_id = ? ORDER BY maj_le DESC, id DESC', [$id]),
    'activites' => crm_rel_tous("SELECT ac.*, TRIM(c.prenom || ' ' || c.nom) AS contact_nom, af.titre AS affaire_titre
      FROM crm_activites ac LEFT JOIN crm_contacts c ON c.id = ac.contact_id LEFT JOIN crm_affaires af ON af.id = ac.affaire_id
      WHERE ac.entreprise_id = ? ORDER BY ac.date DESC, ac.id DESC", [$id]),
    'taches' => crm_rel_tous("SELECT * FROM crm_taches WHERE entreprise_id = ? ORDER BY fait, echeance = '', echeance, priorite", [$id]),
    'devis' => crm_rel_tous('SELECT * FROM crm_devis WHERE entreprise_id = ? ORDER BY date DESC, id DESC', [$id]),
    'factures' => crm_rel_tous('SELECT * FROM crm_factures WHERE entreprise_id = ? ORDER BY date DESC, id DESC', [$id]),
    'client' => crm_rel_client($e['client_id'] !== null ? (int) $e['client_id'] : null),
    'maquette' => crm_maq_resume($id),   // maquette personnalisée : adresse et ouvertures, ou null
  ];
});

crm_route('PUT', '/entreprises/:id', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  $avant = crm_rel_entreprise($id);
  $v = crm_rel_verifier_entreprise(array_merge($avant, array_intersect_key($corps, array_flip(CRM_REL_CHAMPS_ENTREPRISE))), $id);
  $c = CRM_REL_CHAMPS_ENTREPRISE;
  crm_rel_exec('UPDATE crm_entreprises SET ' . implode(', ', array_map(fn($k) => "$k = ?", $c)) . ", maj_le = datetime('now','localtime') WHERE id = ?",
    [...array_map(fn($k) => $v[$k], $c), $id]);
  if ($avant['statut_prospection'] !== $v['statut_prospection'])
    crm_journaliser($id, 'Statut de prospection' . CRM_REL_DP . ' ' . $avant['statut_prospection'] . ' → ' . $v['statut_prospection']);
  if ($avant['type'] !== $v['type']) crm_journaliser($id, 'Type' . CRM_REL_DP . ' ' . $avant['type'] . ' → ' . $v['type']);
  return crm_rel_entreprise($id);
});

crm_route('DELETE', '/entreprises/:id', function ($p) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  $e = crm_rel_entreprise($id);
  if ($e['client_id'] !== null && crm_rel_un('SELECT 1 FROM clients WHERE id = ?', [$e['client_id']]))
    crm_erreur(409, 'Impossible de supprimer ' . CRM_REL_G1 . $e['nom'] . CRM_REL_G2 . CRM_REL_DP . ' un compte de l’espace client y est relié. Supprimez d’abord le client depuis sa fiche.');
  $emises = (int) crm_rel_un("SELECT COUNT(*) AS n FROM crm_factures WHERE entreprise_id = ? AND (statut <> 'brouillon' OR numero IS NOT NULL)", [$id])['n'];
  if ($emises)
    crm_erreur(409, 'Impossible de supprimer ' . CRM_REL_G1 . $e['nom'] . CRM_REL_G2 . CRM_REL_DP . " $emises facture(s) émise(s) doivent être conservées. Passez-la plutôt en " . CRM_REL_G1 . 'ancien client' . CRM_REL_G2 . '.');
  crm_rel_transaction(function () use ($id) {
    // Brouillons de factures et devis : pas de suppression en cascade, on les retire d'abord.
    crm_rel_exec('DELETE FROM crm_factures WHERE entreprise_id = ?', [$id]);
    crm_rel_exec('DELETE FROM crm_devis WHERE entreprise_id = ?', [$id]);
    crm_rel_exec('DELETE FROM crm_entreprises WHERE id = ?', [$id]);
  });
  crm_journaliser(null, 'Entreprise supprimée' . CRM_REL_DP . ' ' . $e['nom']);
  return ['ok' => true];
});

// ——— Contacts ———

crm_route('POST', '/entreprises/:id/contacts', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  crm_rel_entreprise($id);
  $v = crm_rel_verifier_contact($corps);
  $c = CRM_REL_CHAMPS_CONTACT;
  crm_rel_exec('INSERT INTO crm_contacts (entreprise_id, ' . implode(', ', $c) . ') VALUES (?' . str_repeat(', ?', count($c)) . ')',
    [$id, ...array_map(fn($k) => $v[$k], $c)]);
  $cid = (int) crm_db()->lastInsertId();
  crm_journaliser($id, 'Contact ajouté' . CRM_REL_DP . ' ' . crm_rel_nom_contact($v));
  return crm_rel_un('SELECT * FROM crm_contacts WHERE id = ?', [$cid]);
});

crm_route('PUT', '/contacts/:id', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Contact');
  $avant = crm_rel_un('SELECT * FROM crm_contacts WHERE id = ?', [$id]);
  if (!$avant) crm_erreur(404, 'Contact introuvable.');
  $v = crm_rel_verifier_contact(array_merge($avant, array_intersect_key($corps, array_flip(CRM_REL_CHAMPS_CONTACT))));
  $c = CRM_REL_CHAMPS_CONTACT;
  crm_rel_exec('UPDATE crm_contacts SET ' . implode(', ', array_map(fn($k) => "$k = ?", $c)) . ' WHERE id = ?', [...array_map(fn($k) => $v[$k], $c), $id]);
  return crm_rel_un('SELECT * FROM crm_contacts WHERE id = ?', [$id]);
});

crm_route('DELETE', '/contacts/:id', function ($p) {
  $id = crm_rel_id($p['id'], 'Contact');
  $c = crm_rel_un('SELECT * FROM crm_contacts WHERE id = ?', [$id]);
  if (!$c) crm_erreur(404, 'Contact introuvable.');
  crm_rel_exec('DELETE FROM crm_contacts WHERE id = ?', [$id]);
  crm_journaliser($c['entreprise_id'] !== null ? (int) $c['entreprise_id'] : null, 'Contact supprimé' . CRM_REL_DP . ' ' . crm_rel_nom_contact($c));
  return ['ok' => true];
});

// ——— Historique : appel, e-mail, rendez-vous, note, courrier (+ statut de prospection, + rappel) ———

crm_route('POST', '/entreprises/:id/activites', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  $e = crm_rel_entreprise($id);
  $type = text($corps['type'] ?? '', 20) ?: 'note';
  $resume = text($corps['resume'] ?? '', 300);
  $resultat = long_text($corps['resultat'] ?? '', 20000);
  $statut = text($corps['statut_prospection'] ?? '', 30);
  $date = crm_rel_date(text($corps['date'] ?? '', 19));
  $rappel = crm_rel_date(text($corps['rappel_le'] ?? '', 19));
  $contactId = crm_rel_id_facultatif($corps['contact_id'] ?? null);
  $affaireId = crm_rel_id_facultatif($corps['affaire_id'] ?? null);
  $champs = [];
  if (!in_array($type, CRM_REL_ACTIVITES, true)) $champs['type'] = 'Choisissez' . CRM_REL_DP . ' appel, e-mail, rendez-vous, note ou courrier.';
  if ($resume === '' && $resultat === '') $champs['resume'] = 'Écrivez en quelques mots ce qui s’est passé.';
  if ($statut !== '' && !in_array($statut, CRM_REL_STATUTS, true)) $champs['statut_prospection'] = 'Statut de prospection inconnu.';
  if ($date === null) $champs['date'] = 'Date attendue au format 2026-12-01 ou 2026-12-01 10:30.';
  if ($rappel === null) $champs['rappel_le'] = 'Date de rappel attendue au format 2026-12-01 ou 2026-12-01 10:30.';
  if ($contactId !== null && !crm_rel_un('SELECT 1 FROM crm_contacts WHERE id = ? AND entreprise_id = ?', [$contactId, $id]))
    $champs['contact_id'] = 'Ce contact n’appartient pas à cette entreprise.';
  if ($affaireId !== null && !crm_rel_un('SELECT 1 FROM crm_affaires WHERE id = ? AND entreprise_id = ?', [$affaireId, $id]))
    $champs['affaire_id'] = 'Cette affaire n’appartient pas à cette entreprise.';
  if ($champs) crm_erreur(422, CRM_REL_A_CORRIGER, $champs);

  $activiteId = crm_rel_transaction(function () use ($id, $e, $type, $resume, $resultat, $statut, $date, $rappel, $contactId, $affaireId) {
    crm_rel_exec("INSERT INTO crm_activites (entreprise_id, contact_id, affaire_id, type, date, resume, resultat)
                  VALUES (?, ?, ?, ?, COALESCE(?, datetime('now','localtime')), ?, ?)",
      [$id, $contactId, $affaireId, $type, $date !== '' ? $date : null, $resume, $resultat]);
    $aid = (int) crm_db()->lastInsertId();
    if ($statut !== '' && $statut !== $e['statut_prospection']) {
      crm_rel_exec("UPDATE crm_entreprises SET statut_prospection = ?, maj_le = datetime('now','localtime') WHERE id = ?", [$statut, $id]);
      crm_journaliser($id, 'Statut de prospection' . CRM_REL_DP . ' ' . $e['statut_prospection'] . ' → ' . $statut);
    } else {
      crm_rel_exec("UPDATE crm_entreprises SET maj_le = datetime('now','localtime') WHERE id = ?", [$id]);
    }
    if ($rappel !== '') {
      $titre = 'Rappeler ' . $e['nom'];
      crm_rel_exec("INSERT INTO crm_taches (titre, echeance, priorite, entreprise_id, affaire_id, origine) VALUES (?, ?, 2, ?, ?, 'manuel')",
        [$titre, $rappel, $id, $affaireId]);
      crm_journaliser($id, 'Tâche ajoutée' . CRM_REL_DP . " $titre (pour le " . substr($rappel, 0, 10) . ')', 'systeme', $affaireId);
    }
    return $aid;
  });
  return crm_rel_un('SELECT * FROM crm_activites WHERE id = ?', [$activiteId]);
});

// ——— Compte de l'espace client créé depuis la fiche ———

crm_route('POST', '/entreprises/:id/espace-client', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Entreprise');
  $e = crm_rel_entreprise($id);
  if ($e['client_id'] !== null && crm_rel_un('SELECT 1 FROM clients WHERE id = ?', [$e['client_id']]))
    crm_erreur(409, 'Cette entreprise a déjà un compte de l’espace client.');
  $email = strtolower(text($corps['email'] ?? $e['email'], 200));
  if ($email === '') crm_erreur(422, 'Indiquez l’adresse e-mail du client' . CRM_REL_DP . ' elle lui sert d’identifiant.', ['email' => 'Adresse e-mail obligatoire.']);
  if (!crm_rel_email_valide($email)) crm_erreur(422, CRM_REL_A_CORRIGER, ['email' => 'Adresse e-mail invalide (exemple' . CRM_REL_DP . ' nom@domaine.fr).']);
  if (crm_rel_un('SELECT 1 FROM users WHERE email = ?', [$email])) crm_erreur(422, 'Un compte existe déjà avec cette adresse.', ['email' => 'Un compte existe déjà avec cette adresse.']);
  $contact = $corps['contact'] ?? null;
  if ($contact === null) {
    $premier = crm_rel_un('SELECT prenom, nom FROM crm_contacts WHERE entreprise_id = ? ORDER BY id LIMIT 1', [$id]);
    $contact = $premier ? trim($premier['prenom'] . ' ' . $premier['nom']) : '';
  }
  $envoyer = !empty($corps['envoyer']);
  [$client, , $envoye] = create_client([
    'entreprise' => $corps['entreprise'] ?? $e['nom'],
    'contact' => $contact,
    'email' => $email,
    'telephone' => $corps['telephone'] ?? $e['telephone'],
    'formule' => $corps['formule'] ?? '',
    'suivi' => !empty($corps['suivi']),
    'date_contrat' => $corps['date_contrat'] ?? date('Y-m-d'),
  ], $envoyer);
  crm_rel_exec("UPDATE crm_entreprises SET client_id = ?, type = CASE WHEN type = 'prospect' THEN 'client' ELSE type END,
                email = CASE WHEN email = '' THEN ? ELSE email END, maj_le = datetime('now','localtime') WHERE id = ?",
    [$client['id'], $email, $id]);
  crm_journaliser($id, 'Compte de l’espace client créé (' . $email . ')' . ($envoyer ? ($envoye ? ', e-mail d’accès envoyé' : ', e-mail d’accès NON envoyé') : ''));
  return ['ok' => true, 'client' => crm_rel_client($client['id']), 'mail_envoye' => $envoye];
});

// ——— Affaires ———

const CRM_REL_CHAMPS_AFFAIRE = ['entreprise_id', 'titre', 'etape', 'montant', 'offre', 'date_prevue', 'raison_perte'];
const CRM_REL_AFFAIRE_SQL = "SELECT a.*, e.nom AS entreprise_nom,
  CAST(julianday('now','localtime') - julianday(a.etape_depuis) AS INTEGER) AS jours_dans_etape
  FROM crm_affaires a JOIN crm_entreprises e ON e.id = a.entreprise_id";

function crm_rel_affaire(int $id): array {
  $a = crm_rel_un(CRM_REL_AFFAIRE_SQL . ' WHERE a.id = ?', [$id]);
  if (!$a) crm_erreur(404, 'Affaire introuvable.');
  return $a;
}

function crm_rel_verifier_affaire(array $a): array {
  $champs = [];
  $v = ['titre' => text($a['titre'] ?? '', 200), 'etape' => text($a['etape'] ?? '', 30), 'offre' => text($a['offre'] ?? '', 200),
        'date_prevue' => text($a['date_prevue'] ?? '', 10), 'raison_perte' => text($a['raison_perte'] ?? '', 300)];
  $v['entreprise_id'] = crm_rel_id_facultatif($a['entreprise_id'] ?? null);
  if (!$v['entreprise_id'] || !crm_rel_un('SELECT 1 FROM crm_entreprises WHERE id = ?', [$v['entreprise_id']]))
    $champs['entreprise_id'] = 'Choisissez l’entreprise concernée.';
  if ($v['titre'] === '') $champs['titre'] = 'Donnez un titre à l’affaire (exemple' . CRM_REL_DP . ' ' . CRM_REL_G1 . 'Site vitrine' . CRM_REL_G2 . ').';
  if ($v['etape'] === '') $v['etape'] = 'nouveau';
  if (!in_array($v['etape'], CRM_REL_ETAPES, true)) $champs['etape'] = 'Étape inconnue.';
  $m = $a['montant'] ?? '';
  $m = is_string($m) ? str_replace([',', ' ', "\u{a0}", "\u{202f}", '€'], ['.', '', '', '', ''], trim($m)) : $m;
  if ($m === '' || $m === null) $v['montant'] = 0.0;
  elseif (!is_numeric($m) || (float) $m < 0 || !is_finite((float) $m)) $champs['montant'] = 'Le montant est un nombre positif, en euros.';
  else $v['montant'] = round((float) $m, 2);
  if ($v['date_prevue'] !== '' && (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $v['date_prevue']) || crm_rel_date($v['date_prevue']) === null))
    $champs['date_prevue'] = 'Date attendue au format 2026-12-01.';
  if ($champs) crm_erreur(422, CRM_REL_A_CORRIGER, $champs);
  return $v;
}

crm_route('GET', '/affaires', function ($p, $q) {
  $etape = text($q['etape'] ?? '', 30);
  $ent = text($q['entreprise_id'] ?? '', 12);
  return crm_rel_tous(CRM_REL_AFFAIRE_SQL . " WHERE (? = '' OR a.etape = ?) AND (? = '' OR a.entreprise_id = ?)
    ORDER BY a.etape_depuis DESC, a.id DESC", [$etape, $etape, $ent, (int) $ent]);
});

crm_route('POST', '/affaires', function ($p, $q, $corps) {
  $v = crm_rel_verifier_affaire($corps);
  $c = CRM_REL_CHAMPS_AFFAIRE;
  crm_rel_exec('INSERT INTO crm_affaires (' . implode(', ', $c) . ') VALUES (' . implode(', ', array_fill(0, count($c), '?')) . ')',
    array_map(fn($k) => $v[$k], $c));
  $id = (int) crm_db()->lastInsertId();
  crm_journaliser($v['entreprise_id'], 'Affaire créée' . CRM_REL_DP . ' ' . $v['titre'] . ' (étape ' . CRM_REL_G1 . $v['etape'] . CRM_REL_G2 . ')', 'systeme', $id);
  return crm_rel_affaire($id);
});

crm_route('PUT', '/affaires/:id', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Affaire');
  $avant = crm_rel_affaire($id);
  $v = crm_rel_verifier_affaire(array_merge($avant, array_intersect_key($corps, array_flip(CRM_REL_CHAMPS_AFFAIRE))));
  $c = CRM_REL_CHAMPS_AFFAIRE;
  crm_rel_transaction(function () use ($id, $v, $c, $avant) {
    crm_rel_exec('UPDATE crm_affaires SET ' . implode(', ', array_map(fn($k) => "$k = ?", $c)) . ", maj_le = datetime('now','localtime') WHERE id = ?",
      [...array_map(fn($k) => $v[$k], $c), $id]);
    if ($v['etape'] !== $avant['etape']) {
      crm_rel_exec("UPDATE crm_affaires SET etape_depuis = datetime('now','localtime') WHERE id = ?", [$id]);
      $raison = $v['etape'] === 'perdu' && $v['raison_perte'] !== '' ? ' (raison' . CRM_REL_DP . ' ' . $v['raison_perte'] . ')' : '';
      crm_journaliser($v['entreprise_id'], CRM_REL_G1 . $v['titre'] . CRM_REL_G2 . CRM_REL_DP . ' ' . $avant['etape'] . ' → ' . $v['etape'] . $raison, 'systeme', $id);
    }
  });
  return crm_rel_affaire($id);
});

crm_route('DELETE', '/affaires/:id', function ($p) {
  $id = crm_rel_id($p['id'], 'Affaire');
  $a = crm_rel_affaire($id);
  crm_rel_exec('DELETE FROM crm_affaires WHERE id = ?', [$id]);
  crm_journaliser((int) $a['entreprise_id'], 'Affaire supprimée' . CRM_REL_DP . ' ' . $a['titre']);
  return ['ok' => true];
});

// ——— Tâches ———

const CRM_REL_TACHE_SQL = 'SELECT t.*, e.nom AS entreprise_nom, a.titre AS affaire_titre
  FROM crm_taches t LEFT JOIN crm_entreprises e ON e.id = t.entreprise_id LEFT JOIN crm_affaires a ON a.id = t.affaire_id';
// « Du jour » : échéance aujourd'hui ou passée ; « en retard » : passée. Comparaison sur la date seule.
const CRM_REL_VUES = [
  'aujourdhui' => "t.fait = 0 AND t.echeance <> '' AND substr(t.echeance, 1, 10) <= date('now','localtime') ORDER BY t.echeance, t.priorite",
  'retard' => "t.fait = 0 AND t.echeance <> '' AND substr(t.echeance, 1, 10) < date('now','localtime') ORDER BY t.echeance, t.priorite",
  'avenir' => "t.fait = 0 AND (t.echeance = '' OR substr(t.echeance, 1, 10) > date('now','localtime')) ORDER BY t.echeance = '', t.echeance, t.priorite",
  'faites' => 't.fait = 1 ORDER BY t.fait_le DESC, t.id DESC',
];

function crm_rel_taches_vue(string $vue): array {
  return crm_rel_tous(CRM_REL_TACHE_SQL . ' WHERE ' . CRM_REL_VUES[$vue]);
}

function crm_rel_tache(int $id): array {
  $t = crm_rel_un(CRM_REL_TACHE_SQL . ' WHERE t.id = ?', [$id]);
  if (!$t) crm_erreur(404, 'Tâche introuvable.');
  return $t;
}

function crm_rel_verifier_tache(array $t): array {
  $champs = [];
  $v = ['titre' => text($t['titre'] ?? '', 200)];
  if ($v['titre'] === '') $champs['titre'] = 'Décrivez la tâche en quelques mots.';
  $v['echeance'] = crm_rel_date(text($t['echeance'] ?? '', 19));
  if ($v['echeance'] === null) $champs['echeance'] = 'Date attendue au format 2026-12-01 ou 2026-12-01 10:30.';
  $pr = $t['priorite'] ?? null;
  $v['priorite'] = ($pr === null || $pr === '') ? 2 : filter_var($pr, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 3]]);
  if ($v['priorite'] === false) $champs['priorite'] = 'Priorité' . CRM_REL_DP . ' 1 (haute), 2 (normale) ou 3 (basse).';
  $v['entreprise_id'] = crm_rel_id_facultatif($t['entreprise_id'] ?? null);
  $v['affaire_id'] = crm_rel_id_facultatif($t['affaire_id'] ?? null);
  if ($v['entreprise_id'] !== null && !crm_rel_un('SELECT 1 FROM crm_entreprises WHERE id = ?', [$v['entreprise_id']])) $champs['entreprise_id'] = 'Entreprise introuvable.';
  if ($v['affaire_id'] !== null) {
    $a = crm_rel_un('SELECT entreprise_id FROM crm_affaires WHERE id = ?', [$v['affaire_id']]);
    if (!$a) $champs['affaire_id'] = 'Affaire introuvable.';
    elseif ($v['entreprise_id'] === null) $v['entreprise_id'] = (int) $a['entreprise_id'];
    elseif ((int) $a['entreprise_id'] !== $v['entreprise_id']) $champs['affaire_id'] = 'Cette affaire concerne une autre entreprise.';
  }
  if ($champs) crm_erreur(422, CRM_REL_A_CORRIGER, $champs);
  return $v;
}

crm_route('GET', '/taches', function ($p, $q) {
  $vue = text($q['vue'] ?? '', 20);
  if ($vue !== '' && !array_key_exists($vue, CRM_REL_VUES)) crm_erreur(422, 'Vue inconnue' . CRM_REL_DP . ' aujourdhui, retard, avenir ou faites.', ['vue' => 'Vue inconnue.']);
  if ($vue !== '') return crm_rel_taches_vue($vue);
  return crm_rel_tous(CRM_REL_TACHE_SQL . " ORDER BY t.fait, t.echeance = '', t.echeance, t.priorite");
});

crm_route('POST', '/taches', function ($p, $q, $corps) {
  $v = crm_rel_verifier_tache($corps);
  $origine = text($corps['origine'] ?? '', 40) ?: 'manuel';
  crm_rel_exec('INSERT INTO crm_taches (titre, echeance, priorite, entreprise_id, affaire_id, origine) VALUES (?, ?, ?, ?, ?, ?)',
    [$v['titre'], $v['echeance'], $v['priorite'], $v['entreprise_id'], $v['affaire_id'], $origine]);
  $id = (int) crm_db()->lastInsertId();
  if ($v['entreprise_id'])
    crm_journaliser($v['entreprise_id'], 'Tâche ajoutée' . CRM_REL_DP . ' ' . $v['titre'] . ($v['echeance'] !== '' ? ' (pour le ' . substr($v['echeance'], 0, 10) . ')' : ''), 'systeme', $v['affaire_id']);
  return crm_rel_tache($id);
});

crm_route('PUT', '/taches/:id', function ($p, $q, $corps) {
  $id = crm_rel_id($p['id'], 'Tâche');
  $avant = crm_rel_tache($id);
  $v = crm_rel_verifier_tache(array_merge($avant, array_intersect_key($corps, array_flip(['titre', 'echeance', 'priorite', 'entreprise_id', 'affaire_id']))));
  $fait = (int) $avant['fait'];
  if (array_key_exists('fait', $corps)) $fait = in_array($corps['fait'], [true, 1, '1', 'true'], true) ? 1 : 0;
  $faitLe = $fait ? ($avant['fait'] ? $avant['fait_le'] : null) : null;
  crm_rel_exec("UPDATE crm_taches SET titre = ?, echeance = ?, priorite = ?, entreprise_id = ?, affaire_id = ?, fait = ?,
                fait_le = CASE WHEN CAST(? AS INTEGER) = 1 THEN COALESCE(?, datetime('now','localtime')) ELSE NULL END WHERE id = ?",
    [$v['titre'], $v['echeance'], $v['priorite'], $v['entreprise_id'], $v['affaire_id'], $fait, $fait, $faitLe, $id]);
  if ($fait && !$avant['fait'] && $v['entreprise_id'])
    crm_journaliser($v['entreprise_id'], 'Tâche faite' . CRM_REL_DP . ' ' . $v['titre'], 'systeme', $v['affaire_id']);
  return crm_rel_tache($id);
});

crm_route('DELETE', '/taches/:id', function ($p) {
  $id = crm_rel_id($p['id'], 'Tâche');
  crm_rel_tache($id);
  crm_rel_exec('DELETE FROM crm_taches WHERE id = ?', [$id]);
  return ['ok' => true];
});

// ——— Tableau de bord ———

/** Lance crm_moteur() (automatisations, _crm_auto.php) au plus une fois par minute, même si plusieurs pages s'ouvrent ensemble. */
function crm_rel_moteur(): void {
  if (!function_exists('crm_moteur')) return;
  $maintenant = time();
  crm_rel_exec("INSERT OR IGNORE INTO crm_parametres (cle, valeur) VALUES ('_moteur_dernier', '0')");
  $pris = crm_rel_exec("UPDATE crm_parametres SET valeur = ? WHERE cle = '_moteur_dernier' AND CAST(valeur AS INTEGER) <= CAST(? AS INTEGER)",
    [(string) $maintenant, $maintenant - 60])->rowCount();
  if (!$pris) return;
  try { crm_moteur(); }
  catch (Throwable $e) {
    if (crm_db()->inTransaction()) crm_db()->rollBack();
    error_log('crm_moteur : ' . $e->getMessage());   // le tableau de bord s'affiche quand même
  }
}

crm_route('GET', '/tableau-de-bord', function () {
  crm_rel_moteur();
  $parEtape = [];
  foreach (crm_rel_tous('SELECT etape, COUNT(*) AS nb, SUM(montant) AS montant FROM crm_affaires GROUP BY etape') as $r) $parEtape[$r['etape']] = $r;
  $somme = fn(string $sql) => round((float) (crm_rel_un($sql)['total'] ?? 0), 2);
  return [
    'taches_du_jour' => crm_rel_taches_vue('aujourdhui'),
    'taches_en_retard' => crm_rel_taches_vue('retard'),
    'pipeline' => array_map(fn($etape) => ['etape' => $etape, 'nb' => (int) ($parEtape[$etape]['nb'] ?? 0),
      'montant' => round((float) ($parEtape[$etape]['montant'] ?? 0), 2)], CRM_REL_ETAPES),
    'encaisse_mois' => $somme("SELECT SUM(total) AS total FROM crm_factures WHERE statut = 'payée' AND substr(payee_le, 1, 7) = strftime('%Y-%m', 'now', 'localtime')"),
    'a_encaisser' => $somme("SELECT SUM(total) AS total FROM crm_factures WHERE statut = 'émise' AND payee_le IS NULL"),
    'devis_en_attente' => crm_rel_tous("SELECT d.*, e.nom AS entreprise_nom FROM crm_devis d JOIN crm_entreprises e ON e.id = d.entreprise_id
      WHERE d.statut = 'envoyé' ORDER BY d.envoye_le, d.id"),
    'prospects_a_contacter' => crm_rel_tous("SELECT * FROM crm_entreprises WHERE type = 'prospect' AND statut_prospection IN ('à contacter', 'rappeler')
      ORDER BY statut_prospection = 'rappeler' DESC, score IS NULL, score DESC, nom LIMIT 50"),
    'activite_recente' => crm_rel_tous('SELECT ac.*, e.nom AS entreprise_nom FROM crm_activites ac LEFT JOIN crm_entreprises e ON e.id = ac.entreprise_id
      ORDER BY ac.date DESC, ac.id DESC LIMIT 15'),
  ];
});

// ——— Recherche ———

crm_route('GET', '/recherche', function ($p, $q) {
  $texte = text($q['q'] ?? '', 120);
  if ($texte === '') return ['entreprises' => [], 'contacts' => []];
  $motif = crm_rel_motif($texte);
  $chiffres = preg_replace('/[\s.\-]/', '', $texte);
  $motifTel = preg_match('/^\+?\d{2,}$/', $chiffres) ? '%' . $chiffres . '%' : null;
  $L = fn($col) => "lower($col) LIKE lower(?) ESCAPE '\\'";
  return [
    'entreprises' => crm_rel_tous("SELECT id, nom, commune, metier, type, statut_prospection FROM crm_entreprises
      WHERE {$L('nom')} OR {$L('commune')} OR {$L('metier')} OR siren LIKE ? ESCAPE '\\' ORDER BY nom LIMIT 20", [$motif, $motif, $motif, $motif]),
    'contacts' => crm_rel_tous("SELECT c.id, c.prenom, c.nom, c.email, c.telephone, c.role, c.entreprise_id, e.nom AS entreprise_nom
      FROM crm_contacts c LEFT JOIN crm_entreprises e ON e.id = c.entreprise_id
      WHERE {$L('c.nom')} OR {$L('c.prenom')} OR {$L("c.prenom || ' ' || c.nom")} OR {$L('c.email')} OR {$L('c.telephone')}
        OR (? IS NOT NULL AND replace(replace(replace(c.telephone, ' ', ''), '.', ''), '-', '') LIKE ?)
      ORDER BY c.nom, c.prenom LIMIT 20", [$motif, $motif, $motif, $motif, $motif, $motifTel, $motifTel]),
  ];
});

// ——— Import de la prospection (prospects.csv, fiches/*.md, contacts/*.md envoyés en texte par l'interface) ———

/** Texte CSV (guillemets, "" échappés, retours à la ligne dans un champ, CRLF, BOM) → objets indexés par en-tête normalisé. */
function crm_rel_lire_csv(string $texte, string $sep = ';'): array {
  $texte = preg_replace('/^\xEF\xBB\xBF/', '', $texte);
  $f = fopen('php://memory', 'r+');
  fwrite($f, $texte);
  rewind($f);
  $lignes = [];
  while (($l = fgetcsv($f, null, $sep, '"', '')) !== false) {
    if (count(array_filter($l, fn($x) => trim((string) $x) !== '')) === 0) continue;
    $lignes[] = $l;
    if (count($lignes) > CRM_REL_LIGNES_MAX + 1) { fclose($f); crm_erreur(422, 'Fichier trop long' . CRM_REL_DP . ' ' . CRM_REL_LIGNES_MAX . ' lignes au plus.', ['csv' => 'Trop de lignes.']); }
  }
  fclose($f);
  $entete = array_shift($lignes) ?? [];
  $cles = array_map(fn($h) => preg_replace('/[\s-]+/', '_', strtolower(trim((string) $h))), $entete);
  $objets = [];
  foreach ($lignes as $l) {
    $o = [];
    foreach ($cles as $i => $k) $o[$k] = trim((string) ($l[$i] ?? ''));
    $objets[] = $o;
  }
  return [$cles, $objets];
}

/** { siren: texte } envoyé par l'interface → tableau vérifié. */
function crm_rel_textes_par_siren($d, string $champ): array {
  if ($d === null || $d === []) return [];
  if (!is_array($d)) crm_erreur(422, 'Format inattendu pour les fichiers ' . $champ . '.', [$champ => 'Objet { siren: texte } attendu.']);
  if (count($d) > CRM_REL_FICHIERS_MAX) crm_erreur(422, 'Trop de fichiers ' . $champ . CRM_REL_DP . ' ' . CRM_REL_FICHIERS_MAX . ' au plus.', [$champ => 'Trop de fichiers.']);
  $out = [];
  foreach ($d as $siren => $t) {
    $siren = preg_replace('/\.md$/i', '', trim((string) $siren));
    if (!preg_match('/^\d{9}$/', $siren) || !is_string($t)) continue;   // fichier mal nommé : ignoré
    if (strlen($t) > CRM_REL_NOTE_MAX) crm_erreur(422, "Le fichier $champ/$siren.md est trop gros (200" . "\u{a0}Ko au plus).", [$champ => 'Fichier trop gros.']);
    $t = trim(str_replace("\0", '', preg_replace('/^\xEF\xBB\xBF/', '', $t)));
    if ($t !== '') $out[$siren] = $t;
  }
  return $out;
}

/**
 * Ajoute ou met à jour la note (Analyse, Script d'appel) d'une entreprise. Renvoie true si quelque chose a changé.
 * $remplacer = false : une note déjà présente n'est pas réécrite (elle est seulement créée si elle manque).
 */
function crm_rel_note(int $entrepriseId, ?string $contenu, string $titre, bool $remplacer = true): bool {
  if ($contenu === null) return false;
  $n = crm_rel_un("SELECT id, resultat FROM crm_activites WHERE entreprise_id = ? AND type = 'note' AND resume = ? ORDER BY id LIMIT 1", [$entrepriseId, $titre]);
  if (!$n) {
    crm_rel_exec("INSERT INTO crm_activites (entreprise_id, type, resume, resultat) VALUES (?, 'note', ?, ?)", [$entrepriseId, $titre, $contenu]);
    return true;
  }
  if ($n['resultat'] === $contenu || !$remplacer) return false;
  crm_rel_exec("UPDATE crm_activites SET resultat = ?, date = datetime('now','localtime') WHERE id = ?", [$contenu, $n['id']]);
  return true;
}

/**
 * Le texte de l'e-mail de prospection (note « Script d'appel ») peut-il encore être remplacé par un import ? Oui tant qu'aucun
 * e-mail de prospection n'est parti (historique « E-mail de prospection envoyé » ou file d'envoi « envoi » / « envoyé ») et que le
 * statut est encore « à analyser » ou « à contacter ». Ensuite le texte reste celui qui a servi : le CRM fait foi.
 */
function crm_rel_script_modifiable(int $entrepriseId, string $statut): bool {
  if (!in_array($statut, ['à analyser', 'à contacter'], true)) return false;
  return !crm_rel_un("SELECT 1 FROM crm_activites WHERE entreprise_id = ? AND type = 'email' AND resume = 'E-mail de prospection envoyé'
    UNION ALL SELECT 1 FROM crm_envois_file WHERE entreprise_id = ? AND statut IN ('envoi', 'envoyé') LIMIT 1", [$entrepriseId, $entrepriseId]);
}

/** Import de la prospection : utilisé par l'administration (bouton) et par n8n.php (action « prospects », envoi automatique depuis le Mac). */
function crm_rel_importer_prospects(array $corps): array {
  $csv = $corps['csv'] ?? '';
  if (!is_string($csv) || trim($csv) === '') crm_erreur(422, 'Choisissez le fichier prospects.csv.', ['csv' => 'Le fichier est vide.']);
  if (strlen($csv) > CRM_REL_CSV_MAX) crm_erreur(422, 'Fichier trop gros' . CRM_REL_DP . ' 2' . "\u{a0}" . 'Mo au plus.', ['csv' => 'Fichier trop gros.']);
  if (!mb_check_encoding($csv, 'UTF-8')) crm_erreur(422, 'Le fichier doit être enregistré en UTF-8.', ['csv' => 'Encodage non reconnu.']);
  $fiches = crm_rel_textes_par_siren($corps['fiches'] ?? null, 'fiches');
  $scripts = crm_rel_textes_par_siren($corps['scripts'] ?? null, 'scripts');
  $maquettes = $corps['maquettes'] ?? null;   // { siren: maquette } (_crm_maquettes.php) ; absent : rien ne change
  crm_maq_format($maquettes);
  [$cles, $objets] = crm_rel_lire_csv($csv, ';');
  if (!in_array('siren', $cles, true) || !in_array('nom', $cles, true))
    crm_erreur(422, 'Ce fichier ne ressemble pas à prospects.csv' . CRM_REL_DP . ' colonnes ' . CRM_REL_G1 . 'siren' . CRM_REL_G2 . ' et ' . CRM_REL_G1 . 'nom' . CRM_REL_G2 . ' attendues, séparées par ' . CRM_REL_G1 . ';' . CRM_REL_G2 . '.', ['csv' => 'En-têtes non reconnus.']);

  $bilan = ['ajoutes' => 0, 'mis_a_jour' => 0, 'inchanges' => 0, 'ignores' => 0];
  crm_rel_transaction(function () use ($objets, $fiches, $scripts, $maquettes, &$bilan) {
    foreach ($objets as $o) {
      $g = fn($k, $max = 250) => text($o[$k] ?? '', $max);
      $siren = preg_replace('/\s+/', '', $g('siren', 20));
      $nom = $g('nom', 160);
      if (!preg_match('/^\d{9}$/', $siren) || $nom === '') { $bilan['ignores']++; continue; }
      $score = preg_match('/^\d$/', $g('score', 5)) && (int) $g('score', 5) <= 5 ? (int) $g('score', 5) : null;
      $statutCsv = in_array($g('statut', 30), CRM_REL_STATUTS, true) ? $g('statut', 30) : '';
      $presence = $g('presence_web');
      $details = implode(' ; ', array_filter([
        $g('siret') !== '' ? 'SIRET ' . $g('siret') : '',
        $g('naf') !== '' ? 'NAF ' . $g('naf') : '',
        $g('date_creation') !== '' ? 'créée le ' . $g('date_creation') : '',
        $presence !== '' ? 'présence en ligne' . CRM_REL_DP . ' ' . $presence . ($g('lien_presence', 1000) !== '' ? ' (' . $g('lien_presence', 1000) . ')' : '') : '',
        $g('date_dernier_contact') !== '' ? 'dernier contact' . CRM_REL_DP . ' ' . $g('date_dernier_contact') : '',
      ]));
      $notes = implode("\n\n", array_filter([long_text($o['notes'] ?? '', 10000), $details]));
      $email = strtolower($g('email_public', 200));
      $cp = $g('code_postal', 10);
      $v = [
        'nom' => $nom, 'siren' => $siren, 'metier' => $g('metier', 120), 'adresse' => $g('adresse'),
        'code_postal' => preg_match('/^\d{5}$/', $cp) ? $cp : '', 'commune' => $g('commune', 120), 'site' => '',
        'telephone' => $g('telephone_public', 30), 'email' => crm_rel_email_valide($email) ? $email : '',
        'type' => 'prospect', 'statut_prospection' => $statutCsv ?: 'à contacter', 'score' => $score,
        'source' => CRM_REL_SOURCE_PROSPECTION, 'tags' => '', 'notes' => $notes,
      ];
      $e = crm_rel_un('SELECT * FROM crm_entreprises WHERE siren = ?', [$siren]);
      $change = false;
      $maj = [];
      if (!$e) {
        $id = crm_rel_inserer_entreprise($v);
        crm_journaliser($id, 'Ajoutée par l’import de la prospection');
        $bilan['ajoutes']++;
      } else {
        $id = (int) $e['id'];
        // Une entreprise désinscrite ne bouge plus jamais.
        if ($e['statut_prospection'] === 'désinscrit') { $bilan['inchanges']++; continue; }
        foreach (['metier', 'adresse', 'code_postal', 'commune', 'telephone', 'email', 'notes'] as $c) if ($e[$c] === '' && $v[$c] !== '') $maj[$c] = $v[$c];
        if ($score !== null && $score !== ($e['score'] === null ? null : (int) $e['score'])) $maj['score'] = $score;
        // Le CSV ne change que les statuts d'avant le premier appel : ensuite le CRM fait foi (sauf « désinscrit », toujours appliqué).
        if ($statutCsv !== '' && $statutCsv !== $e['statut_prospection']
            && ($statutCsv === 'désinscrit' || in_array($e['statut_prospection'], ['à analyser', 'à contacter'], true)))
          $maj['statut_prospection'] = $statutCsv;
        if ($maj) {
          crm_rel_exec('UPDATE crm_entreprises SET ' . implode(', ', array_map(fn($k) => "$k = ?", array_keys($maj))) . ", maj_le = datetime('now','localtime') WHERE id = ?",
            [...array_values($maj), $id]);
          if (isset($maj['statut_prospection']))
            crm_journaliser($id, 'Statut de prospection (import)' . CRM_REL_DP . ' ' . $e['statut_prospection'] . ' → ' . $maj['statut_prospection']);
          $change = true;
        }
      }
      if (crm_rel_note($id, $fiches[$siren] ?? null, 'Analyse')) $change = true;
      $statut = $e ? ($maj['statut_prospection'] ?? $e['statut_prospection']) : $v['statut_prospection'];
      if (crm_rel_note($id, $scripts[$siren] ?? null, "Script d'appel", crm_rel_script_modifiable($id, $statut))) $change = true;
      if ($e) $bilan[$change ? 'mis_a_jour' : 'inchanges']++;
    }
    // Après les fiches : une maquette peut viser une entreprise ajoutée par ce même import
    if ($maquettes !== null) $bilan['maquettes'] = crm_maq_importer($maquettes);
    crm_journaliser(null, 'Import de la prospection' . CRM_REL_DP . " {$bilan['ajoutes']} ajoutée(s), {$bilan['mis_a_jour']} mise(s) à jour, {$bilan['inchanges']} inchangée(s)"
      . ($bilan['ignores'] ? ", {$bilan['ignores']} ligne(s) ignorée(s)" : '')
      . (isset($bilan['maquettes']) ? ", {$bilan['maquettes']['enregistrees']} maquette(s) enregistrée(s), " . count($bilan['maquettes']['refusees']) . ' refusée(s)' : ''));
  });
  return $bilan;
}

crm_route('POST', '/import/prospects', fn($p, $q, $corps) => crm_rel_importer_prospects($corps));

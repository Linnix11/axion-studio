<?php
// Ventes du CRM : paramètres de facturation, devis, factures, avoirs. Contrat : docs/crm-admin.md (« Ventes »).
// Numéros : devis DE-AAAA-NNNN à l'envoi ; factures FA-AAAA-NNNN à l'émission, dans une transaction BEGIN IMMEDIATE
// (chronologique, continu, sans trou ni doublon). Une facture émise ne se modifie ni ne se supprime : on émet un avoir.
// Émetteur et client sont figés dans « instantane » à l'émission.
//
// Ce fichier ne fait que déclarer des fonctions ; les routes ne sont enregistrées que s'il est chargé par crm.php
// (fonction crm_route présente). n8n.php peut donc l'inclure (via _crm_auto.php) sans lancer le routeur.

const CRM_V_PARAMETRES_DEFAUT = [
  'nom_entreprise' => 'Axion Studio',
  'dirigeant' => 'Arthur Champagne-Forterre',
  'forme_juridique' => 'EI',   // mention obligatoire de l'entrepreneur individuel, à côté du nom (loi du 14 février 2022)
  'adresse' => '5 allée des Pommiers, 95680 Montlignon',
  'siret' => '',
  'email' => 'contact@axionstudio.fr',
  'telephone' => '06 48 61 23 50',
  'iban' => '',
  'mention_tva' => 'TVA non applicable, art. 293 B du CGI',
  'delai_paiement_jours' => '30',
  'penalites_retard' => 'Pénalités de retard : trois fois le taux d\'intérêt légal',
  'indemnite_recouvrement' => 'Indemnité forfaitaire pour frais de recouvrement : 40 €',
  'escompte' => 'Pas d\'escompte pour paiement anticipé.',
  'webhook_n8n' => '',
  'email_alertes' => 'contact@axionstudio.fr',
  'resume_quotidien' => 'oui',
  'emails_par_jour' => '30',   // file d'envoi des e-mails de prospection (_crm_envoi_file.php) : plafond par jour, 60 au plus
  'ecart_minutes' => '2',      // écart moyen entre deux e-mails de la file, 1 à 60 minutes (tiré entre 70 % et 130 %)
  'envoi_auto' => 'non',       // oui : les e-mails prêts entrent seuls dans la file, sans relecture
];
const CRM_V_OBLIGATOIRES = ['nom_entreprise' => 'Nom de l\'entreprise', 'dirigeant' => 'Nom du dirigeant', 'adresse' => 'Adresse', 'siret' => 'SIRET'];
const CRM_V_NATURES = ['acompte', 'solde', 'simple'];
const CRM_V_REF_AVOIR = '/^Avoir sur la facture (FA-\d{4}-\d{4})/u';

// ---------- Outils ----------

/** Paramètres par défaut, une seule fois (INSERT OR IGNORE : une valeur changée par Arthur n'est jamais écrasée). */
function crm_v_init(): void {
  static $fait = false;
  if ($fait) return;
  $ins = crm_db()->prepare('INSERT OR IGNORE INTO crm_parametres (cle, valeur) VALUES (?, ?)');
  foreach (CRM_V_PARAMETRES_DEFAUT as $cle => $valeur) $ins->execute([$cle, $valeur]);
  // Décembre 2026 : envoi resserré. Les anciennes valeurs par défaut (8 minutes, 15 par jour) passent une seule fois aux nouvelles ;
  // une valeur choisie par Arthur (autre que l'ancien défaut) n'est pas touchée.
  $pdo = crm_db();
  if ($pdo->exec("INSERT OR IGNORE INTO crm_parametres (cle, valeur) VALUES ('_rythme_resserre', 'oui')") > 0) {
    $pdo->exec("UPDATE crm_parametres SET valeur = '2' WHERE cle = 'ecart_minutes' AND valeur = '8'");
    $pdo->exec("UPDATE crm_parametres SET valeur = '30' WHERE cle = 'emails_par_jour' AND valeur = '15'");
  }
  $fait = true;
}

/** Paramètres visibles par l'interface (les clés internes commencent par « _ »). */
function crm_v_parametres_publics(): array {
  crm_v_init();
  return array_filter(crm_parametres(), fn($cle) => $cle[0] !== '_', ARRAY_FILTER_USE_KEY);
}

/** Date du jour en France (dates des devis et factures, échéances). */
function crm_v_jour(int $decalage = 0): string {
  $d = new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'));
  return $decalage ? $d->modify(($decalage > 0 ? '+' : '') . $decalage . ' days')->format('Y-m-d') : $d->format('Y-m-d');
}

function crm_v_ajouter_jours(string $jour, int $n): string {
  return (new DateTimeImmutable($jour))->modify(($n >= 0 ? '+' : '') . $n . ' days')->format('Y-m-d');
}

function crm_v_euros(float $n): string { return number_format($n, 2, ',', "\u{202F}") . "\u{00A0}€"; }

function crm_v_lire(?array $l): ?array {
  if (!$l) return null;
  if (array_key_exists('lignes', $l)) $l['lignes'] = json_decode($l['lignes'] ?: '[]', true) ?: [];
  return $l;
}

/** Vérifie et nettoie les lignes. null : champ absent. $libre : prix négatifs permis (solde, avoir). */
function crm_v_lignes($lignes, bool $libre = false): ?array {
  if ($lignes === null) return null;
  if (!is_array($lignes) || !array_is_list($lignes) || count($lignes) > 200) crm_erreur(422, 'Les lignes sont illisibles.', ['lignes' => 'Liste attendue']);
  $champs = [];
  $propres = [];
  foreach ($lignes as $i => $l) {
    $l = is_array($l) ? $l : [];
    $designation = long_text($l['designation'] ?? '', 500);
    $q = $l['quantite'] ?? null;
    $p = $l['prix_unitaire'] ?? null;
    if ($designation === '') $champs["lignes.$i.designation"] = 'Désignation vide';
    if (!is_numeric($q) || (float) $q <= 0 || (float) $q > 1e6) $champs["lignes.$i.quantite"] = 'La quantité doit être supérieure à 0';
    if (!is_numeric($p) || (!$libre && (float) $p < 0) || abs((float) $p) > 1e8) $champs["lignes.$i.prix_unitaire"] = 'Le prix ne peut pas être négatif';
    $propres[] = ['designation' => $designation, 'quantite' => is_numeric($q) ? $q + 0 : 0, 'prix_unitaire' => is_numeric($p) ? round((float) $p, 2) : 0];
  }
  if ($champs) crm_erreur(422, 'Certaines lignes sont incomplètes.', $champs);
  return $propres;
}

function crm_v_entier($v, string $nom, int $min, int $max): int {
  if (is_string($v)) $v = trim($v);
  if (!is_numeric($v) || (float) $v != (int) $v || (int) $v < $min || (int) $v > $max) {
    crm_erreur(422, "Valeur incorrecte pour $nom.", [$nom => "Nombre entier entre $min et $max"]);
  }
  return (int) $v;
}

function crm_v_un(string $sql, array $p = []): ?array {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  $r = $st->fetch();
  return $r ?: null;
}

function crm_v_tous(string $sql, array $p = []): array {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  return $st->fetchAll();
}

/** Passe une affaire à une étape (et le note dans l'historique). */
function crm_v_changer_etape(?int $affaire_id, string $etape, ?string $raison_perte = null): void {
  if (!$affaire_id) return;
  $a = crm_v_un('SELECT id, entreprise_id, etape FROM crm_affaires WHERE id = ?', [$affaire_id]);
  if (!$a || $a['etape'] === $etape) return;
  crm_db()->prepare("UPDATE crm_affaires SET etape = ?, etape_depuis = datetime('now','localtime'), maj_le = datetime('now','localtime'),
    raison_perte = COALESCE(?, raison_perte) WHERE id = ?")->execute([$etape, $raison_perte, $affaire_id]);
  crm_journaliser((int) $a['entreprise_id'], "Affaire passée de « {$a['etape']} » à « {$etape} »", 'systeme', $affaire_id);
}

// ---------- Devis ----------

function crm_v_devis($id): array {
  $d = crm_v_lire(crm_v_un('SELECT * FROM crm_devis WHERE id = ?', [(int) $id]));
  if (!$d) crm_erreur(404, 'Devis introuvable.');
  return $d;
}

function crm_v_devis_brouillon(array $d): void {
  if ($d['statut'] !== 'brouillon') crm_erreur(409, "Ce devis est {$d['statut']} : il n'est plus modifiable.");
}

// ---------- Factures ----------

function crm_v_facture($id): array {
  $f = crm_v_lire(crm_v_un('SELECT * FROM crm_factures WHERE id = ?', [(int) $id]));
  if (!$f) crm_erreur(404, 'Facture introuvable.');
  return $f;
}

function crm_v_facture_brouillon(array $f): void {
  if ($f['statut'] !== 'brouillon') crm_erreur(409, "Cette facture est {$f['statut']} : elle n'est plus modifiable. Pour la corriger, faites un avoir.");
}

/** Pour un avoir : facture d'origine et montant encore annulable ; null si l'origine est introuvable. */
function crm_v_origine_avoir(array $avoir): ?array {
  if (!preg_match(CRM_V_REF_AVOIR, $avoir['notes'], $m)) return null;
  $origine = crm_v_un('SELECT * FROM crm_factures WHERE numero = ?', [$m[1]]);
  if (!$origine) return null;
  $deja = (float) crm_v_un("SELECT COALESCE(SUM(total), 0) AS s FROM crm_factures WHERE nature = 'avoir' AND numero IS NOT NULL AND notes LIKE ?",
    ['Avoir sur la facture ' . $m[1] . '%'])['s'];
  return ['origine' => $origine, 'reste' => round((float) $origine['total'] + $deja, 2)];
}

/** Émission : numéro, date, échéance, copie figée de l'émetteur et du client. Tout ou rien. */
function crm_v_emettre(array $f): array {
  $p = crm_v_parametres_publics();
  $manquants = array_keys(array_filter(CRM_V_OBLIGATOIRES, fn($libelle, $cle) => trim((string) ($p[$cle] ?? '')) === '', ARRAY_FILTER_USE_BOTH));
  if ($manquants) {
    crm_erreur(422, "Impossible d'émettre la facture : renseignez d'abord dans les Paramètres\u{00A0}: "
      . implode(', ', array_map(fn($c) => CRM_V_OBLIGATOIRES[$c], $manquants)) . '.',
      array_fill_keys($manquants, 'À renseigner dans les Paramètres'));
  }
  $client = crm_v_un('SELECT * FROM crm_entreprises WHERE id = ?', [$f['entreprise_id']]);
  if (!$client) crm_erreur(422, 'Entreprise de la facture introuvable.');
  if (trim($client['adresse']) === '' && trim($client['commune']) === '') {
    crm_erreur(422, "Impossible d'émettre la facture : l'adresse du client « {$client['nom']} » manque (mention obligatoire).",
      ['client_adresse' => 'À renseigner sur la fiche de l\'entreprise']);
  }
  if (!$f['lignes']) crm_erreur(422, 'La facture n\'a aucune ligne.', ['lignes' => 'Aucune ligne']);
  $avoir = $f['nature'] === 'avoir';
  if ($avoir ? $f['total'] >= 0 : $f['total'] <= 0) {
    crm_erreur(422, $avoir ? 'Le montant d\'un avoir doit être négatif.' : 'Le total de la facture doit être positif.', ['lignes' => 'Total incorrect']);
  }

  $pdo = crm_db();
  $pdo->exec('BEGIN IMMEDIATE');   // verrou d'écriture pris tout de suite : deux émissions simultanées passent l'une après l'autre
  try {
    $erreur = null;
    $origine = null;
    $actuelle = crm_v_un('SELECT statut FROM crm_factures WHERE id = ?', [$f['id']]);
    if (!$actuelle || $actuelle['statut'] !== 'brouillon') $erreur = [409, 'Cette facture vient d\'être émise.'];
    if (!$erreur && $avoir) {
      $o = crm_v_origine_avoir($f);
      if (!$o) $erreur = [422, 'Facture d\'origine de cet avoir introuvable.'];
      elseif (-$f['total'] > $o['reste'] + 0.001) $erreur = [422, "L'avoir dépasse le montant restant de la facture {$o['origine']['numero']} (" . crm_v_euros($o['reste']) . ').', ['lignes' => 'Montant trop élevé']];
      else $origine = $o['origine'] + ['annulee' => abs($o['reste'] + $f['total']) < 0.005];
    }
    $date = crm_v_jour();
    if (!$erreur) {
      $derniere = crm_v_un('SELECT MAX(date) AS d FROM crm_factures WHERE numero IS NOT NULL')['d'] ?? null;
      if ($derniere && $derniere > $date) $erreur = [409, "La dernière facture est datée du {$derniere} : vérifiez la date du serveur."];
    }
    if ($erreur) {
      $pdo->exec('ROLLBACK');
      crm_erreur($erreur[0], $erreur[1], $erreur[2] ?? []);
    }
    $annee = substr($date, 0, 4);
    $dernier = (int) (crm_v_un('SELECT MAX(CAST(substr(numero, 9) AS INTEGER)) AS n FROM crm_factures WHERE numero LIKE ?', ["FA-$annee-%"])['n'] ?? 0);
    $numero = sprintf('FA-%s-%04d', $annee, $dernier + 1);
    $delai = (int) ($p['delai_paiement_jours'] ?? 30);
    $instantane = json_encode(['emetteur' => $p, 'client' => $client], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $pdo->prepare("UPDATE crm_factures SET numero = ?, statut = 'émise', date = ?, echeance = ?, instantane = ? WHERE id = ? AND statut = 'brouillon'")
        ->execute([$numero, $date, $avoir ? $date : crm_v_ajouter_jours($date, $delai), $instantane, $f['id']]);
    if ($origine && $origine['annulee'] && $origine['statut'] === 'émise') {
      $pdo->prepare("UPDATE crm_factures SET statut = 'annulée' WHERE id = ?")->execute([$origine['id']]);
    }
    $pdo->exec('COMMIT');
  } catch (Throwable $e) {
    try { $pdo->exec('ROLLBACK'); } catch (Throwable $_) {}
    throw $e;
  }
  $affaire_id = $f['devis_id'] ? (crm_v_un('SELECT affaire_id FROM crm_devis WHERE id = ?', [$f['devis_id']])['affaire_id'] ?? null) : null;
  crm_journaliser((int) $f['entreprise_id'], $avoir
    ? "Avoir $numero émis (" . crm_v_euros((float) $f['total']) . ") sur la facture {$origine['numero']}"
    : "Facture $numero émise (" . crm_v_euros((float) $f['total']) . ')', 'systeme', $affaire_id ? (int) $affaire_id : null);
  return crm_v_facture($f['id']);
}

// ---------- Routes ----------

function crm_ventes_routes(): void {
  crm_v_init();

  // Paramètres
  crm_route('GET', '/parametres', fn() => crm_v_parametres_publics());

  crm_route('PUT', '/parametres', function ($params, $query, $corps) {
    $champs = [];
    $valeurs = [];
    foreach ($corps as $cle => $v) {
      if (!array_key_exists($cle, CRM_V_PARAMETRES_DEFAUT)) continue;
      $valeur = in_array($cle, ['penalites_retard', 'indemnite_recouvrement', 'escompte', 'mention_tva', 'adresse'], true) ? text($v, 400) : text($v, 200);
      if ($cle === 'siret') {
        $valeur = preg_replace('/\s+/', '', $valeur);
        if ($valeur !== '' && !preg_match('/^\d{14}$/', $valeur)) { $champs[$cle] = 'Le SIRET compte 14 chiffres'; continue; }
      } elseif ($cle === 'delai_paiement_jours') {
        if (!preg_match('/^\d+$/', $valeur) || (int) $valeur > 60) { $champs[$cle] = 'Nombre de jours entre 0 et 60 (plafond légal)'; continue; }
        $valeur = (string) (int) $valeur;
      } elseif ($cle === 'emails_par_jour') {
        if (!preg_match('/^\d+$/', $valeur) || (int) $valeur < 1 || (int) $valeur > 60) { $champs[$cle] = 'Nombre entre 1 et 60'; continue; }
        $valeur = (string) (int) $valeur;
      } elseif ($cle === 'ecart_minutes') {
        if (!preg_match('/^\d+$/', $valeur) || (int) $valeur < 1 || (int) $valeur > 60) { $champs[$cle] = 'Nombre de minutes entre 1 et 60'; continue; }
        $valeur = (string) (int) $valeur;
      } elseif ($cle === 'resume_quotidien' || $cle === 'envoi_auto') {
        if (!in_array($valeur, ['oui', 'non'], true)) { $champs[$cle] = 'oui ou non'; continue; }
      } elseif ($cle === 'webhook_n8n') {
        if ($valeur !== '' && !crm_v_url_valide($valeur)) { $champs[$cle] = 'Adresse http:// ou https:// attendue'; continue; }
      } elseif ($cle === 'email' || $cle === 'email_alertes') {
        if ($valeur !== '' && !filter_var($valeur, FILTER_VALIDATE_EMAIL)) { $champs[$cle] = 'Adresse e-mail incorrecte'; continue; }
      } elseif ($cle === 'iban') {
        $valeur = strtoupper(preg_replace('/\s+/', '', $valeur));
        if ($valeur !== '' && !preg_match('/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/', $valeur)) { $champs[$cle] = 'IBAN incorrect'; continue; }
      } elseif (in_array($cle, ['nom_entreprise', 'dirigeant', 'adresse'], true) && $valeur === '') {
        $champs[$cle] = 'Obligatoire sur les factures'; continue;
      }
      $valeurs[$cle] = $valeur;
    }
    if ($champs) crm_erreur(422, 'Certains paramètres sont incorrects.', $champs);
    $ecrire = crm_db()->prepare('INSERT INTO crm_parametres (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur');
    foreach ($valeurs as $cle => $valeur) $ecrire->execute([$cle, $valeur]);
    return crm_v_parametres_publics();
  });

  // Devis
  crm_route('GET', '/devis', function ($params, $query) {
    $statut = text($query['statut'] ?? '', 20);
    return array_map('crm_v_lire', crm_v_tous("SELECT d.*, e.nom AS entreprise_nom, a.titre AS affaire_titre FROM crm_devis d
      JOIN crm_entreprises e ON e.id = d.entreprise_id LEFT JOIN crm_affaires a ON a.id = d.affaire_id
      WHERE (? = '' OR d.statut = ?) ORDER BY d.date DESC, d.id DESC", [$statut, $statut]));
  });

  crm_route('POST', '/devis', function ($params, $query, $corps) {
    $e = crm_v_un('SELECT id FROM crm_entreprises WHERE id = ?', [(int) ($corps['entreprise_id'] ?? 0)]);
    if (!$e) crm_erreur(422, 'Choisissez une entreprise.', ['entreprise_id' => 'Entreprise introuvable']);
    $affaire = null;
    if (!empty($corps['affaire_id'])) {
      $affaire = crm_v_un('SELECT * FROM crm_affaires WHERE id = ? AND entreprise_id = ?', [(int) $corps['affaire_id'], $e['id']]);
      if (!$affaire) crm_erreur(422, 'Cette affaire n\'appartient pas à cette entreprise.', ['affaire_id' => 'Affaire introuvable']);
    }
    // Lignes fournies, sinon une première ligne reprise de l'affaire (offre et montant)
    $lignes = crm_v_lignes($corps['lignes'] ?? null);
    if ($lignes === null) {
      $lignes = $affaire && $affaire['montant'] > 0
        ? [['designation' => $affaire['offre'] ?: $affaire['titre'], 'quantite' => 1, 'prix_unitaire' => round((float) $affaire['montant'], 2)]] : [];
    }
    $acompte = isset($corps['acompte_pct']) ? crm_v_entier($corps['acompte_pct'], 'acompte_pct', 0, 100) : 30;
    $validite = isset($corps['validite_jours']) ? crm_v_entier($corps['validite_jours'], 'validite_jours', 1, 365) : 30;
    $pdo = crm_db();
    $pdo->prepare('INSERT INTO crm_devis (entreprise_id, affaire_id, date, lignes, total, acompte_pct, validite_jours, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$e['id'], $affaire['id'] ?? null, crm_v_jour(), json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes), $acompte, $validite, long_text($corps['notes'] ?? '', 4000)]);
    return crm_v_devis($pdo->lastInsertId());
  });

  crm_route('GET', '/devis/:id', function ($params) {
    $d = crm_v_devis($params['id']);
    return $d + [
      'entreprise' => crm_v_un('SELECT * FROM crm_entreprises WHERE id = ?', [$d['entreprise_id']]),
      'affaire' => $d['affaire_id'] ? crm_v_un('SELECT * FROM crm_affaires WHERE id = ?', [$d['affaire_id']]) : null,
      'factures' => crm_v_tous('SELECT id, numero, nature, statut, total, date FROM crm_factures WHERE devis_id = ? ORDER BY id', [$d['id']]),
      'parametres' => crm_v_parametres_publics(),
    ];
  });

  crm_route('PUT', '/devis/:id', function ($params, $query, $corps) {
    $d = crm_v_devis($params['id']);
    crm_v_devis_brouillon($d);
    $lignes = crm_v_lignes($corps['lignes'] ?? null) ?? $d['lignes'];
    $affaire_id = $d['affaire_id'];
    if (array_key_exists('affaire_id', $corps)) {
      $affaire_id = $corps['affaire_id'] ? (int) $corps['affaire_id'] : null;
      if ($affaire_id && !crm_v_un('SELECT 1 AS x FROM crm_affaires WHERE id = ? AND entreprise_id = ?', [$affaire_id, $d['entreprise_id']])) {
        crm_erreur(422, 'Cette affaire n\'appartient pas à cette entreprise.', ['affaire_id' => 'Affaire introuvable']);
      }
    }
    crm_db()->prepare('UPDATE crm_devis SET lignes = ?, total = ?, acompte_pct = ?, validite_jours = ?, notes = ?, affaire_id = ? WHERE id = ?')->execute([
      json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes),
      isset($corps['acompte_pct']) ? crm_v_entier($corps['acompte_pct'], 'acompte_pct', 0, 100) : $d['acompte_pct'],
      isset($corps['validite_jours']) ? crm_v_entier($corps['validite_jours'], 'validite_jours', 1, 365) : $d['validite_jours'],
      array_key_exists('notes', $corps) ? long_text($corps['notes'], 4000) : $d['notes'], $affaire_id, $d['id'],
    ]);
    return crm_v_devis($d['id']);
  });

  crm_route('DELETE', '/devis/:id', function ($params) {
    $d = crm_v_devis($params['id']);
    crm_v_devis_brouillon($d);
    crm_db()->prepare("DELETE FROM crm_devis WHERE id = ? AND statut = 'brouillon'")->execute([$d['id']]);
    return ['ok' => true];
  });

  crm_route('POST', '/devis/:id/envoyer', function ($params) {
    $d = crm_v_devis($params['id']);
    crm_v_devis_brouillon($d);
    if (!$d['lignes'] || $d['total'] <= 0) crm_erreur(422, 'Ajoutez au moins une ligne avec un montant avant d\'envoyer le devis.', ['lignes' => 'Aucune ligne']);
    $pdo = crm_db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
      $jour = crm_v_jour();
      $annee = substr($jour, 0, 4);
      $dernier = (int) (crm_v_un('SELECT MAX(CAST(substr(numero, 9) AS INTEGER)) AS n FROM crm_devis WHERE numero LIKE ?', ["DE-$annee-%"])['n'] ?? 0);
      $numero = sprintf('DE-%s-%04d', $annee, $dernier + 1);
      $st = $pdo->prepare("UPDATE crm_devis SET numero = ?, statut = 'envoyé', date = ?, envoye_le = datetime('now','localtime') WHERE id = ? AND statut = 'brouillon'");
      $st->execute([$numero, $jour, $d['id']]);
      if ($st->rowCount() !== 1) { $pdo->exec('ROLLBACK'); crm_erreur(409, 'Ce devis vient d\'être modifié, rechargez la page.'); }
      $pdo->exec('COMMIT');
    } catch (Throwable $e) {
      try { $pdo->exec('ROLLBACK'); } catch (Throwable $_) {}
      throw $e;
    }
    crm_journaliser((int) $d['entreprise_id'], "Devis $numero envoyé (" . crm_v_euros((float) $d['total']) . ')', 'systeme', $d['affaire_id']);
    crm_v_changer_etape($d['affaire_id'], 'devis envoyé');
    return crm_v_devis($d['id']);
  });

  crm_route('POST', '/devis/:id/accepter', function ($params) {
    $d = crm_v_devis($params['id']);
    if ($d['statut'] !== 'envoyé') crm_erreur(409, $d['statut'] === 'brouillon' ? 'Envoyez d\'abord le devis.' : "Ce devis est déjà {$d['statut']}.");
    $pdo = crm_db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
      $st = $pdo->prepare("UPDATE crm_devis SET statut = 'accepté' WHERE id = ? AND statut = 'envoyé'");
      $st->execute([$d['id']]);
      if ($st->rowCount() !== 1) { $pdo->exec('ROLLBACK'); crm_erreur(409, 'Ce devis vient de changer, rechargez la page.'); }
      $pdo->prepare("UPDATE crm_entreprises SET type = 'client', maj_le = datetime('now','localtime') WHERE id = ? AND type <> 'client'")->execute([$d['entreprise_id']]);
      $acompte_id = null;
      if ($d['acompte_pct'] > 0) {
        $lignes = [['designation' => "Acompte de {$d['acompte_pct']}\u{00A0}% sur le devis {$d['numero']}", 'quantite' => 1,
                    'prix_unitaire' => round($d['total'] * $d['acompte_pct']) / 100]];
        $pdo->prepare("INSERT INTO crm_factures (entreprise_id, devis_id, nature, lignes, total) VALUES (?, ?, 'acompte', ?, ?)")
            ->execute([$d['entreprise_id'], $d['id'], json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes)]);
        $acompte_id = (int) $pdo->lastInsertId();
      }
      $pdo->exec('COMMIT');
    } catch (Throwable $e) {
      try { $pdo->exec('ROLLBACK'); } catch (Throwable $_) {}
      throw $e;
    }
    $acompte = $acompte_id ? crm_v_facture($acompte_id) : null;
    crm_journaliser((int) $d['entreprise_id'], "Devis {$d['numero']} accepté" . ($acompte ? ', facture d\'acompte de ' . crm_v_euros((float) $acompte['total']) . ' préparée' : ''), 'systeme', $d['affaire_id']);
    crm_v_changer_etape($d['affaire_id'], 'gagné');
    return crm_v_devis($d['id']) + ['facture_acompte' => $acompte];
  });

  crm_route('POST', '/devis/:id/refuser', function ($params, $query, $corps) {
    $d = crm_v_devis($params['id']);
    if ($d['statut'] !== 'envoyé') crm_erreur(409, $d['statut'] === 'brouillon' ? 'Ce devis n\'a pas encore été envoyé.' : "Ce devis est déjà {$d['statut']}.");
    $raison = text($corps['raison'] ?? '', 300);
    crm_db()->prepare("UPDATE crm_devis SET statut = 'refusé', notes = CASE WHEN ? = '' THEN notes ELSE trim(notes || char(10) || 'Refus : ' || ?) END WHERE id = ?")
        ->execute([$raison, $raison, $d['id']]);
    crm_journaliser((int) $d['entreprise_id'], "Devis {$d['numero']} refusé", 'systeme', $d['affaire_id'], $raison);
    crm_v_changer_etape($d['affaire_id'], 'perdu', $raison);
    return crm_v_devis($d['id']);
  });

  // Factures
  crm_route('GET', '/factures', function ($params, $query) {
    $statut = text($query['statut'] ?? '', 20);
    $rows = crm_v_tous("SELECT f.*, e.nom AS entreprise_nom, d.numero AS devis_numero,
        (f.statut = 'émise' AND f.nature <> 'avoir' AND f.echeance <> '' AND f.echeance < ?) AS en_retard
      FROM crm_factures f JOIN crm_entreprises e ON e.id = f.entreprise_id LEFT JOIN crm_devis d ON d.id = f.devis_id
      WHERE (? = '' OR f.statut = ?) ORDER BY (f.numero IS NULL) DESC, f.numero DESC, f.id DESC", [crm_v_jour(), $statut, $statut]);
    return array_map(fn($f) => ['en_retard' => (bool) $f['en_retard']] + crm_v_lire($f), $rows);
  });

  crm_route('POST', '/factures', function ($params, $query, $corps) {
    $nature = $corps['nature'] ?? 'simple';
    if (!in_array($nature, CRM_V_NATURES, true)) crm_erreur(422, 'Nature de facture inconnue.', ['nature' => 'acompte, solde ou simple (un avoir se crée depuis la facture à corriger)']);
    $e = crm_v_un('SELECT id FROM crm_entreprises WHERE id = ?', [(int) ($corps['entreprise_id'] ?? 0)]);
    if (!$e) crm_erreur(422, 'Choisissez une entreprise.', ['entreprise_id' => 'Entreprise introuvable']);
    $devis = null;
    if (!empty($corps['devis_id'])) {
      $devis = crm_v_lire(crm_v_un('SELECT * FROM crm_devis WHERE id = ? AND entreprise_id = ?', [(int) $corps['devis_id'], $e['id']]));
      if (!$devis) crm_erreur(422, 'Ce devis n\'appartient pas à cette entreprise.', ['devis_id' => 'Devis introuvable']);
      if ($devis['statut'] !== 'accepté') crm_erreur(422, 'Le devis doit être accepté avant d\'être facturé.', ['devis_id' => "Devis {$devis['statut']}"]);
    } elseif ($nature !== 'simple') {
      crm_erreur(422, 'Une facture d\'acompte ou de solde se rattache à un devis.', ['devis_id' => 'Choisissez le devis']);
    }
    $lignes = crm_v_lignes($corps['lignes'] ?? null, $nature === 'solde');
    if ($lignes === null && $devis) {
      if ($nature === 'acompte') {
        $pct = isset($corps['acompte_pct']) ? crm_v_entier($corps['acompte_pct'], 'acompte_pct', 1, 100) : (int) $devis['acompte_pct'];
        if ($pct < 1) crm_erreur(422, 'Pourcentage d\'acompte incorrect.', ['acompte_pct' => 'Entre 1 et 100']);
        $lignes = [['designation' => "Acompte de $pct\u{00A0}% sur le devis {$devis['numero']}", 'quantite' => 1, 'prix_unitaire' => round($devis['total'] * $pct) / 100]];
      } else {
        $lignes = $devis['lignes'];
        if ($nature === 'solde') {
          // Les acomptes déjà facturés sont déduits du solde
          foreach (crm_v_tous("SELECT numero, total FROM crm_factures WHERE devis_id = ? AND nature = 'acompte' AND statut IN ('émise', 'payée') ORDER BY numero", [$devis['id']]) as $a) {
            $lignes[] = ['designation' => "Déduction de l'acompte facturé ({$a['numero']})", 'quantite' => 1, 'prix_unitaire' => -$a['total']];
          }
        }
      }
    }
    $lignes ??= [];
    $pdo = crm_db();
    $pdo->prepare('INSERT INTO crm_factures (entreprise_id, devis_id, nature, lignes, total, notes, date_prestation) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$e['id'], $devis['id'] ?? null, $nature, json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes),
                   long_text($corps['notes'] ?? '', 4000), text($corps['date_prestation'] ?? '', 60)]);
    return crm_v_facture($pdo->lastInsertId());
  });

  crm_route('GET', '/factures/:id', function ($params) {
    $f = crm_v_facture($params['id']);
    $fige = $f['instantane'] ? json_decode($f['instantane'], true) : null;
    $origine = $f['nature'] === 'avoir' && preg_match(CRM_V_REF_AVOIR, $f['notes'], $m)
      ? crm_v_un('SELECT id, numero, date, total FROM crm_factures WHERE numero = ?', [$m[1]]) : null;
    return $f + [
      'entreprise' => $fige['client'] ?? crm_v_un('SELECT * FROM crm_entreprises WHERE id = ?', [$f['entreprise_id']]),
      'parametres' => $fige['emetteur'] ?? crm_v_parametres_publics(),
      'fige' => (bool) $fige,
      'devis' => $f['devis_id'] ? crm_v_lire(crm_v_un('SELECT * FROM crm_devis WHERE id = ?', [$f['devis_id']])) : null,
      'facture_origine' => $origine,
      'avoirs' => $f['numero'] ? crm_v_tous("SELECT id, numero, statut, total, date FROM crm_factures WHERE nature = 'avoir' AND notes LIKE ? ORDER BY id",
        ['Avoir sur la facture ' . $f['numero'] . '%']) : [],
    ];
  });

  crm_route('PUT', '/factures/:id', function ($params, $query, $corps) {
    $f = crm_v_facture($params['id']);
    crm_v_facture_brouillon($f);
    $lignes = crm_v_lignes($corps['lignes'] ?? null, in_array($f['nature'], ['solde', 'avoir'], true)) ?? $f['lignes'];
    $notes = array_key_exists('notes', $corps) ? long_text($corps['notes'], 4000) : $f['notes'];
    if ($f['nature'] === 'avoir' && !preg_match(CRM_V_REF_AVOIR, $notes) && preg_match('/^Avoir sur la facture [^\n]*/u', $f['notes'], $ref)) {
      $notes = trim($ref[0] . "\n" . $notes);   // la référence à la facture d'origine reste
    }
    $prestation = array_key_exists('date_prestation', $corps) ? text($corps['date_prestation'], 60) : $f['date_prestation'];
    crm_db()->prepare("UPDATE crm_factures SET lignes = ?, total = ?, notes = ?, date_prestation = ? WHERE id = ? AND statut = 'brouillon'")
        ->execute([json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes), $notes, $prestation, $f['id']]);
    return crm_v_facture($f['id']);
  });

  crm_route('DELETE', '/factures/:id', function ($params) {
    $f = crm_v_facture($params['id']);
    if ($f['statut'] !== 'brouillon') crm_erreur(409, 'Une facture émise ne se supprime jamais : faites un avoir pour l\'annuler.');
    crm_db()->prepare("DELETE FROM crm_factures WHERE id = ? AND statut = 'brouillon' AND numero IS NULL")->execute([$f['id']]);
    return ['ok' => true];
  });

  crm_route('POST', '/factures/:id/emettre', function ($params) {
    $f = crm_v_facture($params['id']);
    crm_v_facture_brouillon($f);
    return crm_v_emettre($f);
  });

  crm_route('POST', '/factures/:id/payer', function ($params, $query, $corps) {
    $f = crm_v_facture($params['id']);
    if ($f['statut'] !== 'émise') crm_erreur(409, $f['statut'] === 'brouillon' ? 'Émettez d\'abord la facture.' : "Cette facture est déjà {$f['statut']}.");
    $date = text($corps['date'] ?? '', 10) ?: crm_v_jour();
    $ok = preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]) && $date <= crm_v_jour();
    if (!$ok) crm_erreur(422, 'Date de paiement incorrecte.', ['date' => 'Date au format AAAA-MM-JJ, pas dans le futur']);
    crm_db()->prepare("UPDATE crm_factures SET statut = 'payée', payee_le = ? WHERE id = ? AND statut = 'émise'")->execute([$date, $f['id']]);
    crm_journaliser((int) $f['entreprise_id'], $f['nature'] === 'avoir'
      ? "Avoir {$f['numero']} remboursé (" . crm_v_euros((float) $f['total']) . ')'
      : "Facture {$f['numero']} payée (" . crm_v_euros((float) $f['total']) . ')');
    return crm_v_facture($f['id']);
  });

  crm_route('POST', '/factures/:id/avoir', function ($params) {
    $f = crm_v_facture($params['id']);
    if ($f['nature'] === 'avoir') crm_erreur(409, 'On ne fait pas d\'avoir sur un avoir.');
    if (!in_array($f['statut'], ['émise', 'payée'], true)) {
      crm_erreur(409, $f['statut'] === 'brouillon' ? 'Cette facture est un brouillon : modifiez-la ou supprimez-la directement.' : 'Cette facture est déjà annulée.');
    }
    $deja = crm_v_un("SELECT id FROM crm_factures WHERE nature = 'avoir' AND statut = 'brouillon' AND notes LIKE ?", ['Avoir sur la facture ' . $f['numero'] . '%']);
    if ($deja) return crm_v_facture($deja['id']);   // un avoir en préparation existe déjà
    $lignes = array_map(fn($l) => ['prix_unitaire' => -$l['prix_unitaire']] + $l, $f['lignes']);
    $notes = "Avoir sur la facture {$f['numero']} du " . implode('/', array_reverse(explode('-', $f['date']))) . '.';
    $pdo = crm_db();
    $pdo->prepare("INSERT INTO crm_factures (entreprise_id, devis_id, nature, lignes, total, notes, date_prestation) VALUES (?, ?, 'avoir', ?, ?, ?, ?)")
        ->execute([$f['entreprise_id'], $f['devis_id'], json_encode($lignes, JSON_UNESCAPED_UNICODE), crm_total($lignes), $notes, $f['date_prestation']]);
    $id = $pdo->lastInsertId();
    crm_journaliser((int) $f['entreprise_id'], "Avoir préparé pour la facture {$f['numero']}");
    return crm_v_facture($id);
  });
}

/** Adresse http(s) avec un nom d'hôte (webhooks). */
function crm_v_url_valide(string $url): bool {
  $p = parse_url($url);
  return is_array($p) && in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'], true) && ($p['host'] ?? '') !== ''
    && !preg_match('/[\s\x00-\x1f]/', $url);
}

if (function_exists('crm_route')) crm_ventes_routes();

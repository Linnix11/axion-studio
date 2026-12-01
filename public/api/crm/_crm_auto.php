<?php
// Automatisations du CRM : règles « déclencheur → action », moteur crm_moteur(), journal. Contrat : docs/crm-admin.md.
// Le moteur est lancé par GET /tableau-de-bord (crm_moteur(60) : au plus une fois par minute) et par n8n (n8n.php, action « moteur »).
// Pour chaque règle active : cibles du déclencheur, moins celles déjà au journal (anti-doublon : une ligne
// crm_journal_automatisations réservée AVANT l'action), puis action et compte rendu au journal et dans l'historique.
// Une règle en erreur n'arrête pas les autres.
//
// Ce fichier ne fait que déclarer des fonctions ; les routes ne sont enregistrées que s'il est chargé par crm.php.

require_once __DIR__ . '/_crm_ventes.php';

const CRM_A_ETAPES = ['nouveau', 'contacté', 'audit planifié', 'audit fait', 'devis envoyé', 'gagné', 'perdu'];
const CRM_A_STATUTS = ['à analyser', 'à contacter', 'appelé', 'rappeler', 'intéressé', 'pas intéressé', 'désinscrit'];

/** Catalogue pour l'interface : libellés et champs (type : nombre | texte | choix | heure | url). */
function crm_a_modeles(): array {
  return [
    'declencheurs' => [
      ['code' => 'affaire_etape_depuis', 'libelle' => 'Une affaire reste à une étape depuis X jours', 'description' => 'Par exemple : « audit fait » depuis 3 jours sans devis.',
       'champs' => [['nom' => 'etape', 'libelle' => 'Étape', 'type' => 'choix', 'choix' => CRM_A_ETAPES, 'defaut' => 'audit fait', 'requis' => true],
                    ['nom' => 'jours', 'libelle' => 'Depuis combien de jours', 'type' => 'nombre', 'min' => 0, 'defaut' => 3, 'requis' => true]]],
      ['code' => 'devis_sans_reponse', 'libelle' => 'Un devis envoyé reste sans réponse', 'description' => 'Devis envoyé, ni accepté ni refusé.',
       'champs' => [['nom' => 'jours', 'libelle' => 'Jours après l\'envoi', 'type' => 'nombre', 'min' => 0, 'defaut' => 7, 'requis' => true]]],
      ['code' => 'facture_echue', 'libelle' => 'Une facture n\'est pas payée après son échéance', 'description' => 'Facture émise, échéance dépassée.',
       'champs' => [['nom' => 'jours_apres', 'libelle' => 'Jours après l\'échéance', 'type' => 'nombre', 'min' => 1, 'defaut' => 1, 'requis' => true]]],
      ['code' => 'prospect_statut_depuis', 'libelle' => 'Un prospect garde le même statut depuis X jours', 'description' => 'Compté depuis la dernière activité notée ou la dernière modification de la fiche.',
       'champs' => [['nom' => 'statut', 'libelle' => 'Statut de prospection', 'type' => 'choix', 'choix' => CRM_A_STATUTS, 'defaut' => 'rappeler', 'requis' => true],
                    ['nom' => 'jours', 'libelle' => 'Depuis combien de jours', 'type' => 'nombre', 'min' => 0, 'defaut' => 3, 'requis' => true]]],
      ['code' => 'tache_en_retard', 'libelle' => 'Une tâche est en retard', 'description' => 'Tâche non faite, échéance dépassée.',
       'champs' => [['nom' => 'jours', 'libelle' => 'Jours de retard', 'type' => 'nombre', 'min' => 1, 'defaut' => 1, 'requis' => true]]],
      ['code' => 'nouvelle_entreprise', 'libelle' => 'Une nouvelle entreprise est ajoutée', 'description' => 'Seulement les entreprises ajoutées après la création de la règle.', 'champs' => []],
      ['code' => 'client_automatisation_en_erreur', 'libelle' => 'Une automatisation n8n d\'un client est en erreur', 'description' => 'Dernière exécution en échec, d\'après la synchronisation n8n. Une fois par erreur.', 'champs' => []],
      ['code' => 'quotidien', 'libelle' => 'Chaque jour à une heure donnée', 'description' => 'Une fois par jour, avec le résumé : tâches du jour, en retard, devis sans réponse, factures échues.',
       'champs' => [['nom' => 'heure', 'libelle' => 'Heure', 'type' => 'heure', 'defaut' => '08:00', 'requis' => true]]],
    ],
    'actions' => [
      ['code' => 'creer_tache', 'libelle' => 'Créer une tâche', 'description' => 'Dans le titre : {entreprise}, {affaire}, {numero}, {automatisation} sont remplacés.',
       'champs' => [['nom' => 'titre', 'libelle' => 'Titre de la tâche', 'type' => 'texte', 'defaut' => 'Relancer {entreprise}', 'requis' => true],
                    ['nom' => 'echeance_jours', 'libelle' => 'À faire dans (jours)', 'type' => 'nombre', 'min' => 0, 'defaut' => 0],
                    ['nom' => 'priorite', 'libelle' => 'Priorité', 'type' => 'choix', 'choix' => [['valeur' => 1, 'libelle' => 'Haute'], ['valeur' => 2, 'libelle' => 'Normale'], ['valeur' => 3, 'libelle' => 'Basse']], 'defaut' => 2]]],
      ['code' => 'changer_etape', 'libelle' => 'Changer l\'étape de l\'affaire', 'description' => 'Seulement si le déclencheur concerne une affaire, un devis ou une facture liée à une affaire.',
       'champs' => [['nom' => 'etape', 'libelle' => 'Nouvelle étape', 'type' => 'choix', 'choix' => CRM_A_ETAPES, 'defaut' => 'perdu', 'requis' => true]]],
      ['code' => 'email', 'libelle' => 'M\'envoyer un e-mail', 'description' => 'À l\'adresse d\'alerte des Paramètres. Dans le message : {entreprise}, {affaire}, {numero}, {resume}, {libelle} sont remplacés.',
       'champs' => [['nom' => 'message', 'libelle' => 'Message', 'type' => 'texte', 'defaut' => '{libelle}', 'requis' => true]]],
      ['code' => 'webhook', 'libelle' => 'Prévenir n8n (webhook)', 'description' => 'Envoie les informations en JSON à l\'adresse indiquée. Vide : adresse n8n des Paramètres.',
       'champs' => [['nom' => 'url', 'libelle' => 'Adresse du webhook (http:// ou https://)', 'type' => 'url', 'defaut' => '']]],
    ],
  ];
}

const CRM_A_REGLES_DEFAUT = [
  ['Relancer un devis sans réponse depuis 7 jours', 'devis_sans_reponse', ['jours' => 7],
   'creer_tache', ['titre' => 'Relancer {entreprise} : devis {numero} sans réponse', 'echeance_jours' => 0, 'priorite' => 1]],
  ['Relancer une facture échue depuis 1 jour', 'facture_echue', ['jours_apres' => 1],
   'creer_tache', ['titre' => 'Relancer le paiement de la facture {numero} ({entreprise})', 'echeance_jours' => 0, 'priorite' => 1]],
  ['Rappeler un prospect en « rappeler » depuis 3 jours', 'prospect_statut_depuis', ['statut' => 'rappeler', 'jours' => 3],
   'creer_tache', ['titre' => 'Rappeler {entreprise}', 'echeance_jours' => 0, 'priorite' => 2]],
  ['Envoyer le devis 3 jours après l\'audit', 'affaire_etape_depuis', ['etape' => 'audit fait', 'jours' => 3],
   'creer_tache', ['titre' => 'Envoyer le devis à {entreprise} ({affaire})', 'echeance_jours' => 0, 'priorite' => 1]],
  ['Corriger une automatisation n8n en erreur', 'client_automatisation_en_erreur', [],
   'creer_tache', ['titre' => 'Corriger l\'automatisation « {automatisation} » de {entreprise}', 'echeance_jours' => 0, 'priorite' => 1]],
  ['Résumé de la journée à 8 h', 'quotidien', ['heure' => '08:00'],
   'email', ['message' => 'Aujourd\'hui : {resume}']],
];

/** Crée les règles par défaut une seule fois (si Arthur les supprime, elles ne reviennent pas). */
function crm_a_init(): void {
  static $fait = false;
  if ($fait) return;
  $pdo = crm_db();
  $fait = true;
  if ($pdo->query("SELECT 1 FROM crm_parametres WHERE cle = '_automatisations_initialisees'")->fetchColumn()) return;
  $pdo->exec('BEGIN IMMEDIATE');
  try {
    if (!$pdo->query("SELECT 1 FROM crm_parametres WHERE cle = '_automatisations_initialisees'")->fetchColumn()
        && !(int) $pdo->query('SELECT COUNT(*) FROM crm_automatisations')->fetchColumn()) {
      $ins = $pdo->prepare('INSERT INTO crm_automatisations (nom, declencheur, parametres, action, action_parametres, actif) VALUES (?, ?, ?, ?, ?, 1)');
      foreach (CRM_A_REGLES_DEFAUT as [$nom, $dec, $p, $act, $ap]) {
        $ins->execute([$nom, $dec, json_encode((object) $p, JSON_UNESCAPED_UNICODE), $act, json_encode((object) $ap, JSON_UNESCAPED_UNICODE)]);
      }
    }
    $pdo->exec("INSERT OR IGNORE INTO crm_parametres (cle, valeur) VALUES ('_automatisations_initialisees', 'oui')");
    $pdo->exec('COMMIT');
  } catch (Throwable $e) {
    try { $pdo->exec('ROLLBACK'); } catch (Throwable $_) {}
    throw $e;
  }
}

function crm_a_lire(?array $r): ?array {
  if (!$r) return null;
  $r['parametres'] = json_decode($r['parametres'] ?: '{}', true) ?: (object) [];
  $r['action_parametres'] = json_decode($r['action_parametres'] ?: '{}', true) ?: (object) [];
  return $r;
}

const CRM_A_AVEC_COMPTE = 'SELECT a.*, (SELECT COUNT(*) FROM crm_journal_automatisations j WHERE j.automatisation_id = a.id) AS nb_declenchements FROM crm_automatisations a';

function crm_a_regle($id): array {
  $r = crm_a_lire(crm_v_un(CRM_A_AVEC_COMPTE . ' WHERE a.id = ?', [(int) $id]));
  if (!$r) crm_erreur(404, 'Règle introuvable.');
  return $r;
}

// ---------- Dates ----------

/** Instant SQLite (même horloge que les colonnes datetime('now','localtime')) décalé de $jours. */
function crm_a_il_y_a(float $jours): string {
  return (string) crm_db()->query("SELECT datetime('now','localtime','" . sprintf('-%.4F days', max(0, $jours)) . "')")->fetchColumn();
}

function crm_a_nombre($v, float $defaut = 0): float { return is_numeric($v) ? (float) $v : $defaut; }

function crm_a_minutes($heure): int {
  if (!preg_match('/^(\d{1,2})(?:\s*[:hH]\s*(\d{2})?)?$/', trim((string) $heure), $m)) return 8 * 60;
  return min(23, (int) $m[1]) * 60 + min(59, (int) ($m[2] ?? 0));
}

// ---------- Déclencheurs : chacun renvoie les cibles { cible, entreprise_id, affaire_id?, libelle, entreprise?, affaire?, numero? } ----------
// Quand un état peut revenir (affaire revenue à une étape, prospect remis en « rappeler », nouvelle erreur n8n), la date
// d'entrée dans cet état fait partie de la cible : « affaire:12@2026-12-01 10:00:00 ».

/** Résumé du jour : tâches du jour, en retard, devis sans réponse, factures échues. */
function crm_a_resume(): array {
  $j = crm_v_jour();
  $n = fn(string $sql, array $p = []) => (int) (crm_v_un($sql, $p)['n'] ?? 0);
  $du_jour = $n("SELECT COUNT(*) AS n FROM crm_taches WHERE fait = 0 AND substr(echeance, 1, 10) = ?", [$j]);
  $en_retard = $n("SELECT COUNT(*) AS n FROM crm_taches WHERE fait = 0 AND echeance <> '' AND substr(echeance, 1, 10) < ?", [$j]);
  $devis = $n("SELECT COUNT(*) AS n FROM crm_devis WHERE statut = 'envoyé'");
  $factures = $n("SELECT COUNT(*) AS n FROM crm_factures WHERE statut = 'émise' AND nature <> 'avoir' AND echeance <> '' AND echeance < ?", [$j]);
  $s = fn(int $k, string $un, string $plusieurs) => "$k " . ($k > 1 ? $plusieurs : $un);
  return ['du_jour' => $du_jour, 'en_retard' => $en_retard, 'devis' => $devis, 'factures' => $factures,
    'texte' => implode(', ', [$s($du_jour, 'tâche aujourd\'hui', 'tâches aujourd\'hui'), $s($en_retard, 'en retard', 'en retard'),
      $s($devis, 'devis sans réponse', 'devis sans réponse'), $s($factures, 'facture échue', 'factures échues')])];
}

function crm_a_cibles_brutes(array $r): array {
  $p = is_array($r['parametres']) ? $r['parametres'] : [];
  switch ($r['declencheur']) {
    case 'affaire_etape_depuis':
      $etape = (string) ($p['etape'] ?? '');
      return array_map(fn($a) => ['cible' => "affaire:{$a['id']}@{$a['etape_depuis']}", 'entreprise_id' => $a['entreprise_id'], 'affaire_id' => $a['id'],
          'entreprise' => $a['nom'], 'affaire' => $a['titre'], 'libelle' => "{$a['nom']} : « {$a['titre']} » en « {$etape} » depuis le " . substr($a['etape_depuis'], 0, 10)],
        crm_v_tous('SELECT a.id, a.titre, a.entreprise_id, a.etape_depuis, e.nom FROM crm_affaires a JOIN crm_entreprises e ON e.id = a.entreprise_id
          WHERE a.etape = ? AND a.etape_depuis <= ? ORDER BY a.id', [$etape, crm_a_il_y_a(crm_a_nombre($p['jours'] ?? 0))]));

    case 'devis_sans_reponse':
      return array_map(fn($d) => ['cible' => "devis:{$d['id']}", 'entreprise_id' => $d['entreprise_id'], 'affaire_id' => $d['affaire_id'],
          'entreprise' => $d['nom'], 'affaire' => $d['titre'] ?? '', 'numero' => $d['numero'],
          'libelle' => "{$d['nom']} : devis {$d['numero']} sans réponse depuis le " . substr((string) $d['depuis'], 0, 10)],
        crm_v_tous("SELECT d.id, d.numero, d.entreprise_id, d.affaire_id, COALESCE(d.envoye_le, d.date) AS depuis, e.nom, a.titre FROM crm_devis d
          JOIN crm_entreprises e ON e.id = d.entreprise_id LEFT JOIN crm_affaires a ON a.id = d.affaire_id
          WHERE d.statut = 'envoyé' AND COALESCE(d.envoye_le, d.date) <= ? ORDER BY d.id", [crm_a_il_y_a(crm_a_nombre($p['jours'] ?? 7, 7))]));

    case 'facture_echue':
      // échue depuis au moins N jours (au moins 1 : le jour de l'échéance, elle n'est pas encore en retard)
      $limite = crm_v_jour(-max(1, (int) crm_a_nombre($p['jours_apres'] ?? 1, 1)));
      return array_map(fn($f) => ['cible' => "facture:{$f['id']}", 'entreprise_id' => $f['entreprise_id'], 'affaire_id' => $f['affaire_id'],
          'entreprise' => $f['nom'], 'numero' => $f['numero'], 'libelle' => "{$f['nom']} : facture {$f['numero']} (" . crm_v_euros((float) $f['total']) . ") échue le {$f['echeance']}"],
        crm_v_tous("SELECT f.id, f.numero, f.total, f.echeance, f.entreprise_id, d.affaire_id, e.nom FROM crm_factures f
          JOIN crm_entreprises e ON e.id = f.entreprise_id LEFT JOIN crm_devis d ON d.id = f.devis_id
          WHERE f.statut = 'émise' AND f.nature <> 'avoir' AND f.echeance <> '' AND f.echeance <= ? ORDER BY f.id", [$limite]));

    case 'prospect_statut_depuis':
      // Depuis : la dernière activité saisie par Arthur (hors notes automatiques) ou la dernière modification de la fiche
      $statut = (string) ($p['statut'] ?? '');
      return array_map(fn($e) => ['cible' => "entreprise:{$e['id']}@{$e['depuis']}", 'entreprise_id' => $e['id'], 'entreprise' => $e['nom'],
          'libelle' => "{$e['nom']} : « {$statut} » depuis le " . substr($e['depuis'], 0, 10)],
        crm_v_tous("SELECT id, nom, depuis FROM (
            SELECT e.id, e.nom, MAX(e.maj_le, COALESCE((SELECT MAX(date) FROM crm_activites WHERE entreprise_id = e.id AND type <> 'systeme'), '')) AS depuis
            FROM crm_entreprises e WHERE e.statut_prospection = ?) WHERE depuis <= ? ORDER BY id", [$statut, crm_a_il_y_a(crm_a_nombre($p['jours'] ?? 0))]));

    case 'tache_en_retard':
      $limite = crm_v_jour(-max(1, (int) crm_a_nombre($p['jours'] ?? 1, 1)));
      return array_map(fn($t) => ['cible' => "tache:{$t['id']}", 'entreprise_id' => $t['entreprise_id'], 'affaire_id' => $t['affaire_id'],
          'entreprise' => $t['nom'] ?? '', 'affaire' => $t['affaire'] ?? '',
          'libelle' => "Tâche en retard : « {$t['titre']} »" . ($t['nom'] ? " ({$t['nom']})" : '') . ', prévue le ' . substr($t['echeance'], 0, 10)],
        crm_v_tous("SELECT t.id, t.titre, t.echeance, t.entreprise_id, t.affaire_id, e.nom, a.titre AS affaire FROM crm_taches t
          LEFT JOIN crm_entreprises e ON e.id = t.entreprise_id LEFT JOIN crm_affaires a ON a.id = t.affaire_id
          WHERE t.fait = 0 AND t.echeance <> '' AND substr(t.echeance, 1, 10) <= ? ORDER BY t.id", [$limite]));

    case 'nouvelle_entreprise':
      // Seulement les entreprises créées après la règle (sinon toutes les fiches existantes se déclencheraient)
      return array_map(fn($e) => ['cible' => "entreprise:{$e['id']}", 'entreprise_id' => $e['id'], 'entreprise' => $e['nom'],
          'libelle' => "Nouvelle entreprise : {$e['nom']}" . ($e['commune'] !== '' ? " ({$e['commune']})" : '')],
        crm_v_tous('SELECT id, nom, commune FROM crm_entreprises WHERE cree_le >= ? ORDER BY id', [$r['cree_le'] ?? '9999']));

    case 'client_automatisation_en_erreur':
      // Table automations remplie par la synchronisation n8n ; une nouvelle erreur (autre date d'exécution) redéclenche
      return array_map(fn($a) => ['cible' => "automation:{$a['id']}@{$a['derniere_execution']}", 'entreprise_id' => $a['entreprise_id'],
          'entreprise' => $a['entreprise'] ?? $a['client_nom'] ?? '', 'automatisation' => $a['nom'],
          'libelle' => "Automatisation « {$a['nom']} » de " . ($a['entreprise'] ?? $a['client_nom'] ?? 'un client') . ' en erreur'
            . ($a['derniere_execution'] !== '' ? ' (dernière exécution : ' . $a['derniere_execution'] . ')' : '')],
        crm_v_tous("SELECT a.id, a.nom, a.derniere_execution, e.id AS entreprise_id, e.nom AS entreprise, c.entreprise AS client_nom
          FROM automations a LEFT JOIN clients c ON c.id = a.client_id LEFT JOIN crm_entreprises e ON e.client_id = a.client_id
          WHERE a.dernier_statut IN ('error', 'crashed') AND a.absent = 0 AND a.client_id IS NOT NULL ORDER BY a.id"));

    case 'quotidien':
      $maintenant = new DateTimeImmutable('now', new DateTimeZone('Europe/Paris'));
      if ((int) $maintenant->format('G') * 60 + (int) $maintenant->format('i') < crm_a_minutes($p['heure'] ?? '08:00')) return [];
      $j = $maintenant->format('Y-m-d');
      $resume = crm_a_resume()['texte'];
      return [['cible' => "jour:$j", 'entreprise_id' => null, 'resume' => $resume, 'libelle' => "Résumé du " . $maintenant->format('d/m/Y') . " : $resume"]];
  }
  throw new RuntimeException("Déclencheur inconnu : {$r['declencheur']}");
}

/** Cibles d'une règle avec l'indication « déjà traitée » (sert aussi au bouton « Tester », qui ne fait rien). */
function crm_a_cibles(array $r): array {
  $st = crm_db()->prepare('SELECT cible FROM crm_journal_automatisations WHERE automatisation_id = ?');
  $st->execute([$r['id']]);
  $deja = array_flip($st->fetchAll(PDO::FETCH_COLUMN));
  return array_map(fn($c) => $c + ['deja_fait' => isset($deja[$c['cible']])], crm_a_cibles_brutes($r));
}

// ---------- Actions : chacune renvoie un court compte rendu ou lève une exception ----------

/** Remplace {entreprise}, {affaire}, {numero}, {resume}, {libelle}, {automatisation} par les valeurs de la cible. */
function crm_a_remplir($modele, array $cible): string {
  $t = preg_replace_callback('/\{(entreprise|affaire|numero|resume|libelle|automatisation)\}/u', fn($m) => (string) ($cible[$m[1]] ?? ''), (string) $modele);
  return trim(preg_replace('/[ \t\r\n]+/', ' ', $t));   // garde les espaces insécables de la typographie
}

/** Appel du webhook : http(s) seulement, 10 s au plus, jamais de redirection. */
function crm_a_webhook(string $url, array $donnees): string {
  if (!crm_v_url_valide($url)) throw new RuntimeException('Le webhook doit être une adresse http:// ou https://');
  $corps = json_encode($donnees, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  $hote = (string) parse_url($url, PHP_URL_HOST);
  if (function_exists('curl_init')) {
    $ch = curl_init($url);
    $opts = [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $corps, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
      CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_MAXREDIRS => 0,
      CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 10, CURLOPT_USERAGENT => 'axion-crm'];
    if (defined('CURLOPT_PROTOCOLS_STR')) $opts[CURLOPT_PROTOCOLS_STR] = 'http,https';
    elseif (defined('CURLOPT_PROTOCOLS')) $opts[CURLOPT_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS;
    curl_setopt_array($ch, $opts);
    $ok = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $errno = curl_errno($ch);
    $err = curl_error($ch);
    if ($ok === false) {
      throw new RuntimeException($errno === CURLE_OPERATION_TIMEDOUT ? 'Le webhook n\'a pas répondu en 10 secondes' : "Webhook injoignable : $err");
    }
  } else {
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\nUser-Agent: axion-crm\r\n",
      'content' => $corps, 'timeout' => 10, 'follow_location' => 0, 'max_redirects' => 0, 'ignore_errors' => true]]);
    $ok = @file_get_contents($url, false, $ctx);
    $entetes = function_exists('http_get_last_response_headers') ? (http_get_last_response_headers() ?? []) : [];
    $code = isset($entetes[0]) && preg_match('#^HTTP/\S+\s+(\d{3})#', $entetes[0], $m) ? (int) $m[1] : 0;
    if ($ok === false && !$code) throw new RuntimeException('Webhook injoignable ou sans réponse en 10 secondes');
  }
  if ($code >= 300 && $code < 400) throw new RuntimeException("Le webhook a répondu par une redirection ($code), non suivie");
  if ($code < 200 || $code >= 300) throw new RuntimeException("Le webhook a répondu $code");
  return "Webhook appelé ($hote, réponse $code)";
}

function crm_a_executer(array $r, array $cible): string {
  $ap = is_array($r['action_parametres']) ? $r['action_parametres'] : [];
  switch ($r['action']) {
    case 'creer_tache':
      $titre = text(crm_a_remplir($ap['titre'] ?? 'Relancer {entreprise}', $cible) ?: $cible['libelle'], 300);
      $jours = max(0, (int) round(crm_a_nombre($ap['echeance_jours'] ?? 0)));
      $priorite = in_array((int) ($ap['priorite'] ?? 2), [1, 2, 3], true) ? (int) $ap['priorite'] : 2;
      $echeance = crm_v_jour($jours);
      $pdo = crm_db();
      $pdo->prepare('INSERT INTO crm_taches (titre, echeance, priorite, entreprise_id, affaire_id, origine) VALUES (?, ?, ?, ?, ?, ?)')
          ->execute([$titre, $echeance, $priorite, $cible['entreprise_id'] ?? null, $cible['affaire_id'] ?? null, "auto:{$r['id']}"]);
      return "Tâche créée : « {$titre} » pour le $echeance (n° " . $pdo->lastInsertId() . ')';

    case 'changer_etape':
      $etape = (string) ($ap['etape'] ?? '');
      if (!in_array($etape, CRM_A_ETAPES, true)) throw new RuntimeException("Étape inconnue : $etape");
      if (empty($cible['affaire_id'])) throw new RuntimeException('Cette cible n\'est pas liée à une affaire');
      $a = crm_v_un('SELECT etape FROM crm_affaires WHERE id = ?', [$cible['affaire_id']]);
      if (!$a) throw new RuntimeException('Affaire introuvable');
      if ($a['etape'] === $etape) return "Affaire déjà en « {$etape} »";
      crm_db()->prepare("UPDATE crm_affaires SET etape = ?, etape_depuis = datetime('now','localtime'), maj_le = datetime('now','localtime') WHERE id = ?")
          ->execute([$etape, $cible['affaire_id']]);
      return "Affaire passée de « {$a['etape']} » à « {$etape} »";

    case 'email':
      $p = crm_v_parametres_publics();
      $texte = crm_a_remplir($ap['message'] ?? '{libelle}', $cible) ?: $cible['libelle'];
      if ($r['declencheur'] === 'quotidien' && ($p['resume_quotidien'] ?? 'oui') !== 'oui') return "Résumé quotidien désactivé dans les Paramètres : $texte";
      $a = trim((string) ($p['email_alertes'] ?? ''));
      if (!filter_var($a, FILTER_VALIDATE_EMAIL)) throw new RuntimeException('Aucune adresse d\'alerte valide dans les Paramètres');
      $nom = function_exists('mb_substr') ? mb_substr($r['nom'], 0, 60) : substr($r['nom'], 0, 60);
      $corps = "$texte\n\n" . ($texte !== $cible['libelle'] ? $cible['libelle'] . "\n\n" : '')
        . "Ouvrir le CRM : " . crm_site_url() . "/espace-client/admin/\n\n"
        . "Règle « {$r['nom']} ». Pour ne plus recevoir ce message, désactivez-la dans l'onglet Automatisations.\n";
      if (!send_mail($a, "CRM : $nom", $corps)) throw new RuntimeException("E-mail non envoyé à $a (voir le journal des e-mails)");
      return "E-mail envoyé à {$a} : $texte";

    case 'webhook':
      $url = trim((string) ($ap['url'] ?? '')) ?: trim((string) (crm_v_parametres_publics()['webhook_n8n'] ?? ''));
      if ($url === '') throw new RuntimeException('Aucune adresse de webhook (règle ou Paramètres)');
      return crm_a_webhook($url, ['source' => 'axion-crm', 'automatisation' => ['id' => (int) $r['id'], 'nom' => $r['nom'], 'declencheur' => $r['declencheur']]]
        + array_diff_key($cible, ['deja_fait' => 1]) + ['date' => date('c')]);
  }
  throw new RuntimeException("Action inconnue : {$r['action']}");
}

// ---------- Moteur ----------

function crm_a_appliquer(array $r): int {
  $pdo = crm_db();
  $reserver = $pdo->prepare("INSERT OR IGNORE INTO crm_journal_automatisations (automatisation_id, cible, resultat) VALUES (?, ?, 'en cours')");
  $noter = $pdo->prepare('UPDATE crm_journal_automatisations SET resultat = ? WHERE automatisation_id = ? AND cible = ?');
  $nb = 0;
  foreach (crm_a_cibles($r) as $cible) {
    if ($cible['deja_fait']) continue;
    // La ligne du journal est réservée avant l'action : jamais deux fois la même cible, même si deux passes se croisent
    $reserver->execute([$r['id'], $cible['cible']]);
    if ($reserver->rowCount() !== 1) continue;
    try { $resultat = crm_a_executer($r, $cible); } catch (Throwable $e) { $resultat = 'Erreur : ' . $e->getMessage(); }
    $noter->execute([text($resultat, 1000), $r['id'], $cible['cible']]);
    if (!empty($cible['entreprise_id'])) {
      try { crm_journaliser((int) $cible['entreprise_id'], "Automatisation « {$r['nom']} »", 'systeme', $cible['affaire_id'] ?? null, text($resultat, 1000)); }
      catch (Throwable $e) {}   // entreprise supprimée entre-temps
    }
    $nb++;
  }
  return $nb;
}

/**
 * Une passe sur toutes les règles actives. Renvoie { regles, declenchements, erreurs: [{id, nom, erreur}] }.
 * $intervalle > 0 : ne fait rien (et renvoie saute: true) si une passe a eu lieu il y a moins de $intervalle secondes.
 */
function crm_moteur(int $intervalle = 0): array {
  crm_v_init();
  crm_a_init();
  $pdo = crm_db();
  $maintenant = time();
  $pdo->exec("INSERT OR IGNORE INTO crm_parametres (cle, valeur) VALUES ('_moteur_derniere_passe', '0')");
  $st = $pdo->prepare("UPDATE crm_parametres SET valeur = ? WHERE cle = '_moteur_derniere_passe' AND CAST(valeur AS INTEGER) <= ?");
  $st->execute([(string) $maintenant, $maintenant - max(0, $intervalle)]);
  if ($intervalle > 0 && $st->rowCount() !== 1) return ['regles' => 0, 'declenchements' => 0, 'erreurs' => [], 'saute' => true];
  @set_time_limit(120);

  $bilan = ['regles' => 0, 'declenchements' => 0, 'erreurs' => []];
  foreach (array_map('crm_a_lire', crm_v_tous('SELECT * FROM crm_automatisations WHERE actif = 1 ORDER BY id')) as $r) {
    $bilan['regles']++;
    try {
      $bilan['declenchements'] += crm_a_appliquer($r);
      $pdo->prepare("UPDATE crm_automatisations SET derniere_execution = datetime('now','localtime') WHERE id = ?")->execute([$r['id']]);
    } catch (Throwable $e) {
      $message = text($e->getMessage(), 300);
      $bilan['erreurs'][] = ['id' => (int) $r['id'], 'nom' => $r['nom'], 'erreur' => $message];
      // Noté au journal (une ligne par règle et par jour, mise à jour à chaque passe)
      try {
        $pdo->prepare("INSERT INTO crm_journal_automatisations (automatisation_id, cible, resultat) VALUES (?, ?, ?)
          ON CONFLICT (automatisation_id, cible) DO UPDATE SET resultat = excluded.resultat, date = datetime('now','localtime')")
            ->execute([$r['id'], 'erreur:' . crm_v_jour(), "Erreur de la règle : $message"]);
      } catch (Throwable $_) {}
    }
  }
  return $bilan;
}

// ---------- Validation des règles ----------

/** Garde seulement les champs connus, vérifie et convertit. $prefixe : nom du champ renvoyé à l'interface. */
function crm_a_valider_champs(array $def, $valeurs, string $prefixe, array &$champs): array {
  $valeurs = is_array($valeurs) ? $valeurs : [];
  $propre = [];
  foreach ($def['champs'] as $c) {
    $cle = "$prefixe.{$c['nom']}";
    $v = $valeurs[$c['nom']] ?? null;
    if ($v === null || $v === '') {
      if (!empty($c['requis'])) $champs[$cle] = 'À renseigner';
      continue;
    }
    if (!is_scalar($v)) { $champs[$cle] = 'Valeur illisible'; continue; }
    switch ($c['type']) {
      case 'nombre':
        if (!is_numeric($v) || (float) $v < ($c['min'] ?? 0) || (float) $v > 3650) { $champs[$cle] = 'Nombre à partir de ' . ($c['min'] ?? 0); continue 2; }
        $v = $v + 0;
        break;
      case 'choix':
        $trouve = null;
        foreach ($c['choix'] as $x) { $val = is_array($x) ? $x['valeur'] : $x; if ((string) $val === (string) $v) $trouve = $val; }
        if ($trouve === null) { $champs[$cle] = 'Choix inconnu'; continue 2; }
        $v = $trouve;
        break;
      case 'heure':
        if (!preg_match('/^(\d{1,2})(?:\s*[:hH]\s*(\d{2})?)?$/', trim((string) $v), $m) || (int) $m[1] > 23 || (int) ($m[2] ?? 0) > 59) { $champs[$cle] = 'Heure au format 08:00'; continue 2; }
        $v = sprintf('%02d:%02d', (int) $m[1], (int) ($m[2] ?? 0));
        break;
      case 'url':
        $v = trim((string) $v);
        if (!crm_v_url_valide($v)) { $champs[$cle] = 'Adresse http:// ou https:// attendue'; continue 2; }
        $v = text($v, 500);
        break;
      default:
        $v = text($v, 300);
    }
    $propre[$c['nom']] = $v;
  }
  return $propre;
}

function crm_a_valider(array $corps, array $avant = []): array {
  $m = crm_a_modeles();
  $decs = array_column($m['declencheurs'], null, 'code');
  $acts = array_column($m['actions'], null, 'code');
  $champs = [];
  $nom = text($corps['nom'] ?? $avant['nom'] ?? '', 160);
  $declencheur = (string) ($corps['declencheur'] ?? $avant['declencheur'] ?? '');
  $action = (string) ($corps['action'] ?? $avant['action'] ?? '');
  if ($nom === '') $champs['nom'] = 'Donnez un nom à la règle';
  if (!isset($decs[$declencheur])) $champs['declencheur'] = 'Déclencheur inconnu';
  if (!isset($acts[$action])) $champs['action'] = 'Action inconnue';
  $p = isset($decs[$declencheur]) ? crm_a_valider_champs($decs[$declencheur], $corps['parametres'] ?? $avant['parametres'] ?? [], 'parametres', $champs) : [];
  $ap = isset($acts[$action]) ? crm_a_valider_champs($acts[$action], $corps['action_parametres'] ?? $avant['action_parametres'] ?? [], 'action_parametres', $champs) : [];
  if ($champs) crm_erreur(422, 'La règle est incomplète.', $champs);
  $actif = array_key_exists('actif', $corps) ? (in_array($corps['actif'], [true, 1, '1', 'oui'], true) ? 1 : 0) : (int) ($avant['actif'] ?? 1);
  return [$nom, $declencheur, json_encode((object) $p, JSON_UNESCAPED_UNICODE), $action, json_encode((object) $ap, JSON_UNESCAPED_UNICODE), $actif];
}

/** Tous les workflows n8n connus (lecture seule) : erreurs d'abord, puis par nom ; retirés en fin de liste. */
function crm_a_workflows_n8n(): array {
  $rows = crm_v_tous('SELECT a.*, c.entreprise AS client_entreprise, e.id AS crm_entreprise_id FROM automations a
    LEFT JOIN clients c ON c.id = a.client_id LEFT JOIN crm_entreprises e ON e.client_id = a.client_id AND a.client_id IS NOT NULL');
  $workflows = array_map(fn($a) => [
    'id' => (int) $a['id'], 'instance' => $a['instance'], 'workflow_id' => $a['workflow_id'], 'nom' => $a['nom'],
    'client_id' => $a['client_id'] !== null ? (int) $a['client_id'] : null,
    'client_entreprise' => $a['client_entreprise'], 'crm_entreprise_id' => $a['crm_entreprise_id'] !== null ? (int) $a['crm_entreprise_id'] : null,
    'etat' => automation_state($a), 'active' => (bool) $a['active'], 'dernier_statut' => $a['dernier_statut'],
    'derniere_execution' => $a['derniere_execution'], 'executions_7j' => (int) $a['executions_7j'], 'erreurs_7j' => (int) $a['erreurs_7j'],
    'description' => $a['description'], 'visible' => (bool) $a['visible'], 'absent' => (bool) $a['absent'],
  ], $rows);
  usort($workflows, fn($x, $y) => [$x['absent'], $x['etat'] !== 'erreur', mb_strtolower($x['nom'])]
                              <=> [$y['absent'], $y['etat'] !== 'erreur', mb_strtolower($y['nom'])]);
  $synchros = array_map(fn($s) => ['instance' => $s['instance'], 'recu_le' => (int) $s['recu_le'], 'nb' => (int) $s['nb']],
    crm_v_tous('SELECT instance, recu_le, nb FROM synchros ORDER BY recu_le DESC'));
  return ['workflows' => $workflows, 'synchros' => $synchros];
}

// ---------- Routes ----------

function crm_auto_routes(): void {
  crm_a_init();

  crm_route('GET', '/automatisations/modeles', fn() => crm_a_modeles());

  crm_route('GET', '/automatisations/journal', function ($params, $query) {
    $limite = min(500, max(1, (int) ($query['limite'] ?? 50) ?: 50));
    return crm_v_tous('SELECT j.*, a.nom AS automatisation_nom FROM crm_journal_automatisations j
      JOIN crm_automatisations a ON a.id = j.automatisation_id ORDER BY j.date DESC, j.id DESC LIMIT ?', [$limite]);
  });

  crm_route('GET', '/automatisations/n8n', fn() => crm_a_workflows_n8n());

  crm_route('GET', '/automatisations', fn() => array_map('crm_a_lire', crm_v_tous(CRM_A_AVEC_COMPTE . ' ORDER BY a.id')));

  crm_route('POST', '/automatisations', function ($params, $query, $corps) {
    $pdo = crm_db();
    $pdo->prepare('INSERT INTO crm_automatisations (nom, declencheur, parametres, action, action_parametres, actif) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute(crm_a_valider($corps));
    return crm_a_regle($pdo->lastInsertId());
  });

  crm_route('PUT', '/automatisations/:id', function ($params, $query, $corps) {
    $avant = crm_a_regle($params['id']);
    $v = crm_a_valider($corps, $avant);
    crm_db()->prepare('UPDATE crm_automatisations SET nom = ?, declencheur = ?, parametres = ?, action = ?, action_parametres = ?, actif = ? WHERE id = ?')
        ->execute([...$v, $avant['id']]);
    return crm_a_regle($avant['id']);
  });

  crm_route('DELETE', '/automatisations/:id', function ($params) {
    $r = crm_a_regle($params['id']);
    crm_db()->prepare('DELETE FROM crm_journal_automatisations WHERE automatisation_id = ?')->execute([$r['id']]);
    crm_db()->prepare('DELETE FROM crm_automatisations WHERE id = ?')->execute([$r['id']]);
    return ['ok' => true];
  });

  crm_route('POST', '/automatisations/:id/tester', function ($params) {
    $r = crm_a_regle($params['id']);
    try { return ['cibles' => crm_a_cibles($r)]; }
    catch (Throwable $e) { crm_erreur(422, 'Test impossible : ' . $e->getMessage()); }
  });
}

if (function_exists('crm_route')) crm_auto_routes();

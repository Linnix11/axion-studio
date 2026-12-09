<?php
// Maquettes personnalisées : une par prospect, ouverte par https://axionstudio.fr/maquette/<jeton>/ (api/maquette-page.php,
// adresse sans le nom de la démo d'origine ; l'ancienne forme /demos/<dossier>/?pour=<jeton> marche aussi).
// Le contenu (nom, métier, commune, prestations…) vient de l'import de la prospection (_crm_relation.php, champ « maquettes »),
// est vérifié ici strictement, et n'est servi que par l'API publique public/api/maquette.php. Contrat : docs/crm-admin.md.
// Requiert _crm.php et _crm_schema.php (crm_db, crm_journaliser, crm_parametres).

const CRM_MAQ_LIMITE = 60;   // appels de l'API publique par adresse IP et par heure

function crm_maq_un(string $sql, array $p = []): ?array {
  $st = crm_db()->prepare($sql);
  $st->execute($p);
  $r = $st->fetch();
  return $r === false ? null : $r;
}

/** Démos publiées sur le site : dossiers de public/demos (hors _lib) qui ont une page index.html. */
function crm_maq_demos(): array {
  static $demos = null;
  if ($demos !== null) return $demos;
  $demos = [];
  foreach (glob(dirname(__DIR__, 2) . '/demos/*', GLOB_ONLYDIR) ?: [] as $dossier) {
    $nom = basename($dossier);
    if ($nom[0] !== '_' && $nom[0] !== '.' && is_file("$dossier/index.html")) $demos[$nom] = true;
  }
  return $demos;
}

function crm_maq_url(string $dossier, string $jeton): string {
  return "/maquette/$jeton/";
}

// ───────────── Vérification du fichier <siren>.json ─────────────

function crm_maq_refus(string $raison): void { throw new InvalidArgumentException($raison); }

/** Texte brut d'une ligne : non vide, longueur maximale, ni HTML, ni lien, ni caractère de contrôle. */
function crm_maq_texte($v, int $max, string $chemin): string {
  if (!is_string($v)) crm_maq_refus("$chemin : texte attendu");
  if (!mb_check_encoding($v, 'UTF-8')) crm_maq_refus("$chemin : texte non UTF-8");
  $v = trim($v);
  if ($v === '') crm_maq_refus("$chemin : vide (retirez le champ s’il est facultatif)");
  if (($n = mb_strlen($v)) > $max) crm_maq_refus("$chemin : $n caractères, $max au plus");
  if (preg_match('/[\p{Cc}\p{Cf}]/u', $v)) crm_maq_refus("$chemin : caractère invisible ou retour à la ligne");
  if (preg_match('/[<>]|&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i', $v)) crm_maq_refus("$chemin : HTML interdit (texte brut seulement)");
  if (preg_match('~(?:https?|ftp)://|www\.|mailto:|javascript:|[^\s@]+@[^\s@]+\.[a-z]{2,}~i', $v)) crm_maq_refus("$chemin : lien ou adresse e-mail interdits");
  return $v;
}

/** Objet JSON avec exactement ces champs (les facultatifs peuvent manquer). */
function crm_maq_objet($v, array $requis, array $facultatifs, string $chemin): array {
  if (!is_array($v) || ($v !== [] && array_is_list($v))) crm_maq_refus("$chemin : objet attendu");
  foreach (array_keys($v) as $k) if (!in_array((string) $k, [...$requis, ...$facultatifs], true)) crm_maq_refus(($chemin === '' ? '' : "$chemin.") . "$k : champ inconnu");
  foreach ($requis as $k) if (!array_key_exists($k, $v)) crm_maq_refus(($chemin === '' ? '' : "$chemin.") . "$k : champ manquant");
  return $v;
}

function crm_maq_liste($v, int $min, int $max, string $chemin): array {
  if (!is_array($v) || !array_is_list($v)) crm_maq_refus("$chemin : liste attendue");
  $n = count($v);
  if ($n < $min || $n > $max) crm_maq_refus("$chemin : $n élément(s), de $min à $max attendus");
  return $v;
}

/** Liste d'objets { a, b } aux longueurs maximales données. */
function crm_maq_paires($v, int $min, int $max, array $longueurs, string $chemin): array {
  $out = [];
  foreach (crm_maq_liste($v, $min, $max, $chemin) as $i => $o) {
    crm_maq_objet($o, array_keys($longueurs), [], "{$chemin}[$i]");
    $out[] = array_map(fn($k) => crm_maq_texte($o[$k], $longueurs[$k], "{$chemin}[$i].$k"), array_combine(array_keys($longueurs), array_keys($longueurs)));
  }
  return $out;
}

/**
 * Vérifie le contenu d'une maquette (contrat : docs/crm-admin.md, « Maquettes personnalisées »).
 * Renvoie [jeton, dossier, contenu normalisé sans le jeton] ; lève InvalidArgumentException avec la raison sinon.
 */
function crm_maq_verifier($m): array {
  $m = crm_maq_objet($m, ['version', 'jeton', 'dossier', 'entreprise', 'titre_page', 'hero', 'prestations', 'atouts', 'etapes', 'faq', 'cta'], [], '');
  if ($m['version'] !== 1) crm_maq_refus('version : 1 attendu');
  if (!is_string($m['jeton']) || !preg_match('/^[0-9a-f]{24}$/', $m['jeton'])) crm_maq_refus('jeton : 24 caractères hexadécimaux minuscules attendus');
  if (!is_string($m['dossier']) || !isset(crm_maq_demos()[$m['dossier']])) crm_maq_refus('dossier : démo inconnue (' . (is_string($m['dossier']) ? mb_substr($m['dossier'], 0, 60) : '?') . ')');

  $e = crm_maq_objet($m['entreprise'], ['nom', 'metier', 'commune', 'zone'], ['departement', 'telephone'], 'entreprise');
  $entreprise = ['nom' => crm_maq_texte($e['nom'], 80, 'entreprise.nom'), 'metier' => crm_maq_texte($e['metier'], 60, 'entreprise.metier')];
  $mots = count(preg_split('/\s+/u', $entreprise['metier']));
  if ($mots < 2 || $mots > 6) crm_maq_refus("entreprise.metier : $mots mot(s), de 2 à 6 attendus");
  $entreprise['commune'] = crm_maq_texte($e['commune'], 80, 'entreprise.commune');
  if (array_key_exists('departement', $e)) $entreprise['departement'] = crm_maq_texte($e['departement'], 60, 'entreprise.departement');
  if (array_key_exists('telephone', $e)) {
    if ($e['telephone'] === '') $entreprise['telephone'] = '';
    else {
      $tel = crm_maq_texte($e['telephone'], 20, 'entreprise.telephone');
      if (!preg_match('/^(?:\+33 ?|0)[1-9](?:[ .]?\d{2}){4}$/', $tel)) crm_maq_refus('entreprise.telephone : numéro français attendu (01 23 45 67 89)');
      $entreprise['telephone'] = $tel;
    }
  }
  $entreprise['zone'] = array_map(fn($c, $i) => crm_maq_texte($c, 60, "entreprise.zone[$i]"), $z = crm_maq_liste($e['zone'], 4, 10, 'entreprise.zone'), array_keys($z));

  $h = crm_maq_objet($m['hero'], ['surtitre', 'titre', 'texte'], [], 'hero');
  return [$m['jeton'], $m['dossier'], [
    'version' => 1,
    'dossier' => $m['dossier'],
    'entreprise' => $entreprise,
    'titre_page' => crm_maq_texte($m['titre_page'], 120, 'titre_page'),
    'hero' => ['surtitre' => crm_maq_texte($h['surtitre'], 60, 'hero.surtitre'), 'titre' => crm_maq_texte($h['titre'], 70, 'hero.titre'),
               'texte' => crm_maq_texte($h['texte'], 260, 'hero.texte')],
    'prestations' => crm_maq_paires($m['prestations'], 3, 6, ['titre' => 50, 'texte' => 200], 'prestations'),
    'atouts' => array_map(fn($a, $i) => crm_maq_texte($a, 90, "atouts[$i]"), $l = crm_maq_liste($m['atouts'], 2, 4, 'atouts'), array_keys($l)),
    'etapes' => crm_maq_paires($m['etapes'], 3, 4, ['titre' => 50, 'texte' => 160], 'etapes'),
    'faq' => crm_maq_paires($m['faq'], 3, 4, ['q' => 90, 'r' => 260], 'faq'),
    'cta' => crm_maq_texte($m['cta'], 40, 'cta'),
  ]];
}

// ───────────── Import (appelé par crm_rel_importer_prospects, dans sa transaction) ─────────────

/** Un e-mail de prospection est-il parti (ou en train de partir) vers cette entreprise ? */
function crm_maq_envoyee(int $entrepriseId): bool {
  return (bool) crm_maq_un("SELECT 1 AS x FROM crm_activites WHERE entreprise_id = ? AND type = 'email' AND resume = 'E-mail de prospection envoyé'
    UNION ALL SELECT 1 FROM crm_envois_file WHERE entreprise_id = ? AND statut IN ('envoi', 'envoyé') LIMIT 1", [$entrepriseId, $entrepriseId]);
}

/** Format de { siren: maquette } vérifié avant la transaction (erreur 422 pour toute la demande). */
function crm_maq_format($d): void {
  if ($d === null) return;
  if (!is_array($d) || ($d !== [] && array_is_list($d))) crm_erreur(422, 'Format inattendu pour les maquettes.', ['maquettes' => 'Objet { siren: maquette } attendu.']);
  if (count($d) > CRM_REL_FICHIERS_MAX) crm_erreur(422, 'Trop de maquettes' . "\u{a0}: " . CRM_REL_FICHIERS_MAX . ' au plus.', ['maquettes' => 'Trop de maquettes.']);
}

/**
 * Enregistre les maquettes valides. Une maquette existante est mise à jour tant qu'aucun e-mail de prospection n'est parti ;
 * ensuite elle reste telle quelle (« figée »), jeton compris. Tant qu'un e-mail en file porte son lien, jeton et dossier ne changent pas.
 * Renvoie { enregistrees, inchangees, figees, refusees: [{ siren, raison }] }.
 */
function crm_maq_importer(array $maquettes): array {
  $bilan = ['enregistrees' => 0, 'inchangees' => 0, 'figees' => 0, 'refusees' => []];
  $pdo = crm_db();
  foreach ($maquettes as $siren => $m) {
    $siren = preg_replace('/\.json$/i', '', trim((string) $siren));
    $refus = function (string $raison) use (&$bilan, $siren) { $bilan['refusees'][] = ['siren' => mb_substr($siren, 0, 20), 'raison' => $raison]; };
    if (!preg_match('/^\d{9}$/', $siren)) { $refus('nom de fichier invalide (SIREN à 9 chiffres attendu)'); continue; }
    $e = crm_maq_un('SELECT id, statut_prospection FROM crm_entreprises WHERE siren = ?', [$siren]);
    if (!$e) { $refus('entreprise inconnue (absente de prospects.csv et du CRM)'); continue; }
    if ($e['statut_prospection'] === 'désinscrit') { $refus('entreprise désinscrite'); continue; }
    try { [$jeton, $dossier, $contenu] = crm_maq_verifier($m); }
    catch (InvalidArgumentException $x) { $refus($x->getMessage()); continue; }
    $id = (int) $e['id'];
    $json = json_encode($contenu, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $avant = crm_maq_un('SELECT jeton, dossier, contenu FROM crm_maquettes WHERE entreprise_id = ?', [$id]);
    if ($avant && $avant['jeton'] === $jeton && $avant['dossier'] === $dossier && $avant['contenu'] === $json) { $bilan['inchangees']++; continue; }
    if ($avant && crm_maq_envoyee($id)) { $bilan['figees']++; continue; }
    if (crm_maq_un('SELECT 1 AS x FROM crm_maquettes WHERE jeton = ? AND entreprise_id <> ?', [$jeton, $id])) { $refus('jeton déjà utilisé par une autre entreprise'); continue; }
    if ($avant && ($avant['jeton'] !== $jeton || $avant['dossier'] !== $dossier)
        && crm_maq_un("SELECT 1 AS x FROM crm_envois_file WHERE entreprise_id = ? AND statut = 'en_attente'", [$id])) {
      $refus('un e-mail en file d’envoi porte l’ancien lien : jeton et dossier inchangés tant qu’il n’est pas parti ou annulé');
      continue;
    }
    if ($avant) {
      $pdo->prepare("UPDATE crm_maquettes SET jeton = ?, dossier = ?, contenu = ?, maj_le = datetime('now','localtime') WHERE entreprise_id = ?")
          ->execute([$jeton, $dossier, $json, $id]);
    } else {
      $pdo->prepare('INSERT INTO crm_maquettes (entreprise_id, jeton, dossier, contenu) VALUES (?, ?, ?, ?)')->execute([$id, $jeton, $dossier, $json]);
    }
    // Un refus de l'envoi automatique (« Maquette personnalisée manquante ») est réexaminé maintenant que la maquette est là
    $pdo->prepare('DELETE FROM crm_envois_auto_refus WHERE entreprise_id = ?')->execute([$id]);
    crm_journaliser($id, $avant ? 'Maquette personnalisée mise à jour (import)' : 'Maquette personnalisée enregistrée (import)', 'systeme', null, crm_maq_url($dossier, $jeton));
    $bilan['enregistrees']++;
  }
  return $bilan;
}

// ───────────── Administration ─────────────

/** Ce que la fiche montre : adresse, nombre d'ouvertures, première et dernière (null s'il n'y a pas de maquette). */
function crm_maq_resume(int $entrepriseId): ?array {
  $m = crm_maq_un('SELECT jeton, dossier, vues, premiere_vue, derniere_vue, maj_le FROM crm_maquettes WHERE entreprise_id = ?', [$entrepriseId]);
  if (!$m) return null;
  return ['url' => crm_maq_url($m['dossier'], $m['jeton']), 'dossier' => $m['dossier'], 'vues' => (int) $m['vues'],
          'premiere_vue' => $m['premiere_vue'], 'derniere_vue' => $m['derniere_vue'], 'maj_le' => $m['maj_le']];
}

/** [entreprise_id => adresse de la maquette] pour l'onglet E-mails. */
function crm_maq_urls(array $ids): array {
  $ids = array_values(array_unique(array_map('intval', $ids)));
  if (!$ids) return [];
  $st = crm_db()->prepare('SELECT entreprise_id, dossier, jeton FROM crm_maquettes WHERE entreprise_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')');
  $st->execute($ids);
  $out = [];
  foreach ($st->fetchAll() as $m) $out[(int) $m['entreprise_id']] = crm_maq_url($m['dossier'], $m['jeton']);
  return $out;
}

/**
 * Envoi automatique : chaque lien de démo du message doit être la maquette de CETTE entreprise (même jeton, même dossier).
 * '' si c'est le cas, sinon la raison (qui commence par « Maquette personnalisée manquante »).
 */
function crm_maq_controle_auto(int $entrepriseId, string $objet, string $message): string {
  $raison = 'Maquette personnalisée manquante';
  $m = crm_maq_un('SELECT jeton, dossier FROM crm_maquettes WHERE entreprise_id = ?', [$entrepriseId]);
  if (!$m) return "$raison : aucune maquette importée pour cette entreprise. Relisez l’e-mail et envoyez-le vous-même.";
  preg_match_all('~(?:https?://)?(?:www\.)?axionstudio\.fr/(?:demos|maquette)\b[^\s<>"\'»]*~iu', $objet . "\n" . $message, $liens);
  if (!$liens[0]) return "$raison : le message ne contient pas le lien de la maquette.";
  foreach ($liens[0] as $lien) {
    $u = parse_url('https://' . preg_replace('~^https?://~i', '', rtrim($lien, '.,;:!)')));
    parse_str((string) ($u['query'] ?? ''), $q);
    $chemin = (string) ($u['path'] ?? '');
    if (preg_match('~^/maquette/([0-9a-f]{24})/?$~', $chemin, $x)) { if ($x[1] === $m['jeton']) continue; }   // adresse propre
    $dossier = preg_match('~^/demos/([^/]+)/?$~', $chemin, $x) ? $x[1] : '';
    if (($q['pour'] ?? '') !== $m['jeton'] || $dossier !== $m['dossier'])
      return "$raison : le lien $lien n’est pas celui de la maquette de cette entreprise (" . crm_maq_url($m['dossier'], $m['jeton']) . ').';
  }
  return '';
}

// ───────────── API publique (public/api/maquette.php) ─────────────

/**
 * Maquette du jeton, ou null. $compter : la vue est comptée ; la première crée l'activité « A ouvert sa maquette » et la tâche
 * du jour « Appeler <Entreprise> : il a ouvert sa maquette » (une seule fois, à l'abri de deux ouvertures simultanées).
 * Renvoie ['maquette' => ligne + nom, commune, telephone de l'entreprise, 'premiere' => bool].
 */
function crm_maq_ouvrir(string $jeton, bool $compter): ?array {
  if (!preg_match('/^[0-9a-f]{24}$/', $jeton)) return null;
  $sql = 'SELECT m.*, e.nom, e.commune, e.telephone, e.statut_prospection FROM crm_maquettes m JOIN crm_entreprises e ON e.id = m.entreprise_id WHERE m.jeton = ?';
  $m = crm_maq_un($sql, [$jeton]);
  if (!$m) return null;
  $premiere = false;
  if ($compter) {
    $pdo = crm_db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
      $st = $pdo->prepare("UPDATE crm_maquettes SET premiere_vue = datetime('now','localtime') WHERE id = ? AND premiere_vue IS NULL");
      $st->execute([$m['id']]);
      $premiere = $st->rowCount() === 1;
      $pdo->prepare("UPDATE crm_maquettes SET vues = vues + 1, derniere_vue = datetime('now','localtime') WHERE id = ?")->execute([$m['id']]);
      if ($premiere) {
        crm_journaliser((int) $m['entreprise_id'], 'A ouvert sa maquette', 'systeme', null, 'Première ouverture de sa maquette personnalisée' . "\u{a0}: " . crm_maq_url($m['dossier'], $m['jeton']));
        if ($m['statut_prospection'] !== 'désinscrit')   // il a demandé à ne plus être contacté : pas d'appel
          $pdo->prepare("INSERT INTO crm_taches (titre, echeance, priorite, entreprise_id) VALUES (?, date('now','localtime'), 1, ?)")
              ->execute(['Appeler ' . $m['nom'] . "\u{a0}: il a ouvert sa maquette", $m['entreprise_id']]);
      }
      $pdo->exec('COMMIT');
    } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
  }
  return ['maquette' => $m, 'premiere' => $premiere];
}

/** E-mail d'alerte à « email_alertes » (Paramètres) à la première ouverture. */
function crm_maq_alerte(array $m): void {
  $a = trim((string) (crm_parametres()['email_alertes'] ?? CRM_CONTACT));   // valeur par défaut des Paramètres tant qu'ils n'ont pas été ouverts
  if (!function_exists('send_mail') || !filter_var($a, FILTER_VALIDATE_EMAIL) || $m['statut_prospection'] === 'désinscrit') return;
  $fiche = crm_site_url() . '/espace-client/admin/?vue=entreprises&id=' . (int) $m['entreprise_id'];
  send_mail($a, "Maquette ouverte\u{a0}: {$m['nom']}",
    "{$m['nom']}" . ($m['commune'] !== '' ? " ({$m['commune']})" : '') . " vient d'ouvrir sa maquette personnalisée.\n\n"
    . "À faire aujourd'hui\u{a0}: l'appeler" . ($m['telephone'] !== '' ? " au {$m['telephone']}" : '') . ".\n"
    . "Fiche\u{a0}: $fiche\n\nMessage automatique du CRM d'Axion Studio.\n");
}

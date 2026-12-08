<?php
// Brouillons d'e-mails de prospection, préparés par n8n à partir du CRM (n8n.php, actions « brouillons-a-faire » et « brouillon-cree »).
// Le texte vient du script de contact rédigé par les agents (note « Script d'appel », section « E-mail »). Rien n'est envoyé :
// n8n dépose le brouillon dans la boîte mail d'Arthur, qui le relit et l'envoie lui-même.
// Requiert _crm_schema.php (crm_db, crm_journaliser).

const CRM_BR_NOTE = "Script d'appel";
const CRM_BR_FAIT = 'Brouillon e-mail créé dans la boîte mail';

/**
 * Extrait l'e-mail prêt à l'emploi d'un script de contact : section « ## … E-mail », ligne « À : adresse », ligne « Objet : … »,
 * puis le corps jusqu'au titre suivant. null si la section manque, si l'objet ou le corps est vide, ou sans mention « STOP ».
 */
function crm_br_extraire(string $script): ?array {
  $texte = str_replace(["\r\n", "\r"], "\n", $script);
  if (!preg_match('/^##[^\n]*\bE-?mail\b[^\n]*\n(.*?)(?=^##\s|\z)/imsu', $texte, $m)) return null;
  $lignes = explode("\n", $m[1]);
  $a = ''; $objet = ''; $corps = [];
  foreach ($lignes as $l) {
    if ($objet === '') {
      if ($a === '' && preg_match('/^\s*À\s*\x{a0}?:\s*([^\s(]+@[^\s(]+)/u', $l, $x)) $a = strtolower(rtrim($x[1], '.,;'));
      elseif (preg_match('/^\s*Objet\s*\x{a0}?:\s*(.+)$/u', $l, $x)) $objet = trim($x[1]);
      continue;
    }
    $corps[] = rtrim($l);
  }
  $message = trim(implode("\n", $corps));
  if ($objet === '' || $message === '' || stripos($message, 'STOP') === false) return null;
  return ['a' => $a, 'objet' => mb_substr($objet, 0, 200), 'message' => mb_substr($message, 0, 8000)];
}

/** Prospects « à contacter » avec une adresse e-mail et un e-mail rédigé, sans brouillon déjà créé. Les mieux notés d'abord. */
function crm_br_a_faire(int $limite): array {
  $limite = max(1, min(50, $limite));
  $st = crm_db()->prepare("SELECT e.id, e.nom, e.email, e.metier, e.commune, e.score,
      (SELECT a.resultat FROM crm_activites a WHERE a.entreprise_id = e.id AND a.type = 'note' AND a.resume = ? ORDER BY a.id LIMIT 1) AS script
    FROM crm_entreprises e
    WHERE e.type = 'prospect' AND e.statut_prospection = 'à contacter' AND e.email <> ''
      AND NOT EXISTS (SELECT 1 FROM crm_activites b WHERE b.entreprise_id = e.id AND b.type = 'email' AND b.resume = ?)
    ORDER BY COALESCE(e.score, 0) DESC, e.id");
  $st->execute([CRM_BR_NOTE, CRM_BR_FAIT]);
  $prets = []; $sansTexte = 0; $adresseDifferente = 0;
  foreach ($st->fetchAll() as $e) {
    $br = crm_br_extraire((string) $e['script']);
    if (!$br) { $sansTexte++; continue; }
    // Le brouillon doit viser l'adresse du CRM (publiée par l'entreprise) : sinon on ne devine pas, on laisse Arthur trancher
    if ($br['a'] !== '' && $br['a'] !== strtolower($e['email'])) { $adresseDifferente++; continue; }
    if (count($prets) < $limite)
      $prets[] = ['id' => (int) $e['id'], 'nom' => $e['nom'], 'email' => $e['email'], 'metier' => $e['metier'], 'commune' => $e['commune'],
                  'objet' => $br['objet'], 'message' => $br['message']];
  }
  return ['prospects' => $prets, 'sans_texte' => $sansTexte, 'adresse_differente' => $adresseDifferente];
}

/** n8n confirme qu'un brouillon est dans la boîte mail : historique + tâche « Relire et envoyer ». Sans effet s'il est déjà noté. */
function crm_br_cree(int $id, string $objet): array {
  $pdo = crm_db();
  $st = $pdo->prepare("SELECT id, nom FROM crm_entreprises WHERE id = ? AND type = 'prospect'");
  $st->execute([$id]);
  $e = $st->fetch();
  if (!$e) return ['ok' => false, 'error' => 'introuvable'];
  $deja = $pdo->prepare("SELECT 1 FROM crm_activites WHERE entreprise_id = ? AND type = 'email' AND resume = ?");
  $deja->execute([$id, CRM_BR_FAIT]);
  if ($deja->fetchColumn()) return ['ok' => true, 'deja' => true];
  $objet = text($objet, 200);
  crm_journaliser($id, CRM_BR_FAIT, 'email', null,
    ($objet !== '' ? "Objet\u{a0}: $objet\n\n" : '') . "Rien n'est envoyé. À relire puis envoyer depuis le dossier Brouillons de Mail.");
  $pdo->prepare("INSERT INTO crm_taches (titre, echeance, priorite, entreprise_id) VALUES (?, date('now','localtime'), 2, ?)")
      ->execute(['Relire et envoyer le brouillon e-mail', $id]);
  return ['ok' => true, 'deja' => false];
}

// ───────────── Dépôt des brouillons par le site lui-même (IMAP, sans module n8n) ─────────────
// n8n.php, action « brouillons » : le site se connecte à la boîte d'Arthur (imap.hostinger.com:993, TLS) et range chaque e-mail
// dans son dossier Brouillons (commande IMAP APPEND, drapeau \Draft). Rien n'est envoyé.
// Réglages dans axion-config.php : 'crm_imap_password' => mot de passe de la boîte (hPanel → E-mails),
// et, seulement si la boîte change, 'crm_imap_user' => adresse complète (par défaut arthur.champagne@axionstudio.fr).
const CRM_BR_BOITE = 'arthur.champagne@axionstudio.fr';

/** Adresse de la boîte où ranger les brouillons (et expéditeur des e-mails). */
function crm_br_boite(): string {
  $u = trim((string) (crm_config()['crm_imap_user'] ?? getenv('CRM_IMAP_USER') ?: ''));
  return filter_var($u, FILTER_VALIDATE_EMAIL) ? $u : CRM_BR_BOITE;
}

/** Message au format e-mail (texte simple, UTF-8), prêt à être rangé dans les brouillons. */
function crm_br_message(string $a, string $objet, string $texte): string {
  $entetes = [
    'Date: ' . date('r'),
    'From: =?UTF-8?B?' . base64_encode('Arthur Champagne-Forterre') . '?= <' . crm_br_boite() . '>',
    "To: <$a>",
    'Subject: =?UTF-8?B?' . base64_encode($objet) . '?=',
    'Message-ID: <' . bin2hex(random_bytes(12)) . '@axionstudio.fr>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
  ];
  $corps = str_replace("\n", "\r\n", str_replace(["\r\n", "\r"], "\n", quoted_printable_encode(str_replace(["\r\n", "\r"], "\n", $texte))));
  return implode("\r\n", $entetes) . "\r\n\r\n" . $corps . "\r\n";
}

/**
 * Ouvre la boîte mail et renvoie une fonction de dépôt : fn(string $message): string ('' si rangé, sinon l'erreur), et la fonction de fermeture.
 * Les erreurs ne recopient jamais les commandes envoyées (l'identifiant et le mot de passe y passent).
 */
function crm_br_imap_ouvrir(): array {
  $boite = crm_br_boite();
  $pass = (string) (crm_config()['crm_imap_password'] ?? getenv('CRM_IMAP_PASSWORD') ?: '');
  if ($pass === '') {
    // Aide au diagnostic : le fichier lu et les NOMS des réglages qu'il contient (jamais leurs valeurs)
    $conf = crm_config();
    $cles = array_values(array_filter(array_keys($conf), fn($k) => is_string($k) && $k !== '_dir'));
    $vide = array_key_exists('crm_imap_password', $conf) ? ' (la ligne existe mais sa valeur est vide)' : '';
    return ['erreur' => "mot de passe de la boîte $boite absent$vide : ajoutez la ligne 'crm_imap_password' dans axion-config.php",
            'fichier_lu' => isset($conf['_dir']) ? $conf['_dir'] . '/axion-config.php' : 'aucun', 'reglages_trouves' => $cles];
  }
  $hote = getenv('CRM_IMAP_HOST') ?: 'imap.hostinger.com';
  $port = (int) (getenv('CRM_IMAP_PORT') ?: 993);
  $schema = getenv('CRM_IMAP_SANS_TLS') ? 'tcp' : 'ssl';   // CRM_IMAP_SANS_TLS : uniquement pour les tests locaux
  $fp = @stream_socket_client("$schema://$hote:$port", $errno, $errstr, 15);
  if (!$fp) return ['erreur' => "connexion à $hote:$port impossible ($errstr)"];
  stream_set_timeout($fp, 30);
  $n = 0;
  // Lit jusqu'à la ligne étiquetée ; renvoie [ok, lignes non étiquetées, dernière ligne]
  $lire = function (string $tag) use ($fp): array {
    $lignes = [];
    while (($l = fgets($fp, 8192)) !== false) {
      while (preg_match('/\{(\d+)\}\r\n$/', $l, $m)) {   // littéral dans une réponse (nom de dossier) : on le lit à la suite
        $l = substr($l, 0, -strlen($m[0])) . '"' . fread($fp, (int) $m[1]) . '"' . (fgets($fp, 8192) ?: '');
      }
      if (str_starts_with($l, "$tag ")) return [(bool) preg_match('/^\S+ OK/i', $l), $lignes, trim($l)];
      $lignes[] = rtrim($l, "\r\n");
    }
    return [false, $lignes, 'le serveur ne répond plus'];
  };
  // Commande avec, si besoin, un littéral envoyé après l'invitation « + »
  $cmd = function (string $ligne, ?string $litteral = null) use ($fp, $lire, &$n): array {
    $tag = 'A' . (++$n);
    if ($litteral === null) { fwrite($fp, "$tag $ligne\r\n"); return $lire($tag); }
    fwrite($fp, "$tag $ligne {" . strlen($litteral) . "}\r\n");
    $suite = fgets($fp, 8192);
    if ($suite === false || $suite[0] !== '+') return [false, [], trim((string) $suite)];
    fwrite($fp, $litteral . "\r\n");
    return $lire($tag);
  };
  $fermer = function () use ($fp, $cmd): void { @$cmd('LOGOUT'); @fclose($fp); };
  $accueil = fgets($fp, 8192);
  if ($accueil === false || !preg_match('/^\* OK/i', $accueil)) { @fclose($fp); return ['erreur' => 'accueil inattendu du serveur mail']; }
  $guillemets = fn(string $s) => '"' . addcslashes($s, '"\\') . '"';
  [$ok, , $fin] = $cmd('LOGIN ' . $guillemets($boite), $pass);
  if (!$ok) { $fermer(); return ['erreur' => "connexion refusée (vérifiez crm_imap_password, le mot de passe de $boite) : " . substr(preg_replace('/^\S+\s*/', '', $fin), 0, 160)]; }
  // Dossier des brouillons : celui marqué \Drafts par le serveur, sinon un nom évident, sinon « Drafts »
  [, $liste] = $cmd('LIST "" "*"');
  $dossiers = [];
  foreach ($liste as $l) if (preg_match('/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+)$/i', $l, $m)) $dossiers[] = [$m[1], trim($m[2], '"')];
  $dossier = null;
  foreach ($dossiers as [$attr, $nom]) if (stripos($attr, '\\Drafts') !== false) { $dossier = $nom; break; }
  if ($dossier === null) foreach ($dossiers as [, $nom]) if (preg_match('/(^|[.\/])(drafts|brouillons)$/i', $nom)) { $dossier = $nom; break; }
  $dossier ??= 'Drafts';
  $deposer = function (string $message) use ($cmd, $guillemets, $dossier): string {
    [$ok, , $fin] = $cmd('APPEND ' . $guillemets($dossier) . ' (\\Draft \\Seen)', $message);
    return $ok ? '' : 'dépôt refusé : ' . substr(preg_replace('/^\S+\s*/', '', $fin), 0, 160);
  };
  return ['deposer' => $deposer, 'fermer' => $fermer, 'dossier' => $dossier];
}

/** Crée les brouillons des prospects prêts (20 au plus par défaut) et les note dans le CRM. */
function crm_br_faire(int $limite): array {
  $a = crm_br_a_faire($limite);
  $bilan = ['crees' => 0, 'erreurs' => [], 'sans_texte' => $a['sans_texte'], 'adresse_differente' => $a['adresse_differente'], 'dossier' => ''];
  if (!$a['prospects']) return $bilan;
  $imap = crm_br_imap_ouvrir();
  if (isset($imap['erreur'])) return $bilan + $imap;   // erreur (+ aide au diagnostic, sans aucune valeur secrète)
  $bilan['dossier'] = $imap['dossier'];
  foreach ($a['prospects'] as $p) {
    $e = ($imap['deposer'])(crm_br_message($p['email'], $p['objet'], $p['message']));
    if ($e !== '') { $bilan['erreurs'][] = ['id' => $p['id'], 'nom' => $p['nom'], 'erreur' => $e]; continue; }
    crm_br_cree($p['id'], $p['objet']);
    $bilan['crees']++;
  }
  ($imap['fermer'])();
  return $bilan;
}

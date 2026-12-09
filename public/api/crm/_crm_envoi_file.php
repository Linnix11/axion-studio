<?php
// File d'envoi espacé des e-mails de prospection (onglet « E-mails » : « Envoyer les e-mails sélectionnés »).
// Jamais de rafale : chaque passage envoie UN e-mail au plus, et seulement si
//   - on est un jour ouvré (lundi à vendredi, hors jours fériés français) entre 8 h et 20 h, heure de Paris ;
//   - l'écart tiré au hasard depuis le dernier envoi est écoulé (Paramètres, « ecart_minutes », 2 par défaut, de 70 % à 130 %,
//     1 minute au moins ; n8n passant toutes les 2 minutes, l'écart réel n'est jamais plus court que 2 minutes onglet fermé) ;
//   - le plafond du jour (Paramètres du CRM, « emails_par_jour », 30 par défaut, 60 au plus) n'est pas atteint ;
//   - l'heure prévue de l'élément est passée.
// Juste avant l'envoi, crm_br_envoyer() refait tous ses contrôles (désinscrit, pas intéressé, déjà contacté, « STOP » présent,
// adresse déjà contactée) : un refus met l'élément en erreur, avec la raison, et le suivant part au passage d'après.
// Hostinger refuse 3 fois de suite (clé refusée, accès refusé, trop d'envois, panne) : la file se met en pause.
// Passages : n8n.php, action « envoi-file » (workflow n8n 4, toutes les 2 minutes), et l'onglet E-mails tant qu'il est ouvert (secours).
// Envoi automatique (Paramètres, « envoi_auto », non par défaut) : chaque passage met d'abord en file les e-mails prêts, avec les mêmes
// contrôles que la mise en file à la main, sans dépasser ce que le plafond permet d'envoyer dans les 2 jours ouvrés à venir (crm_ef_auto),
// et seulement avec le lien de la maquette personnalisée de l'entreprise (crm_maq_controle_auto, _crm_maquettes.php).
// Contrat : docs/crm-admin.md. Tests : scripts/test-crm-envoi-file.py.
require_once __DIR__ . '/_crm_brouillons.php';
require_once __DIR__ . '/_crm_maquettes.php';

const CRM_EF_PAR_JOUR = 30;            // plafond par défaut
const CRM_EF_PAR_JOUR_MAX = 60;
const CRM_EF_ECART_MIN = 60;           // secondes entre deux envois : jamais moins d'une minute (voir crm_ef_ecart_moyen)
const CRM_EF_ECART_DEFAUT = 2;         // écart moyen réglé par défaut, en minutes (Paramètres, « ecart_minutes », 1 à 60)
const CRM_EF_ECART_MAX = 60;
const CRM_EF_N8N_MINUTES = 2;          // n8n passe toutes les 2 minutes : onglet fermé, jamais plus d'un e-mail toutes les 2 minutes
const CRM_EF_AUTO_JOURS = 2;           // envoi automatique : pas plus en file que ce que le plafond permet d'envoyer en 2 jours ouvrés
const CRM_EF_AUTO_MAX = 2000;          // prospects examinés au plus par passage de l'envoi automatique
const CRM_EF_AUTO_COUPE = 'Envoi automatique coupé : pas parti.';
const CRM_EF_HEURE_DEBUT = 8;
const CRM_EF_HEURE_FIN = 20;
const CRM_EF_ECHECS_PAUSE = 3;         // refus de Hostinger d'affilée avant la pause
const CRM_EF_N8N_RETARD = 1800;        // n8n silencieux depuis 30 minutes : signalé dans l'onglet
const CRM_EF_MAX_SELECTION = 200;
const CRM_EF_INTERROMPU = 600;         // un envoi resté « en cours » 10 minutes a été interrompu

// ───────────── Horloge et heures d'envoi (heure de Paris) ─────────────

/** Maintenant (horodatage Unix). CRM_HORLOGE_FICHIER : uniquement pour les tests locaux, l'heure simulée est lue dans ce fichier. */
function crm_ef_maintenant(): int {
  $f = getenv('CRM_HORLOGE_FICHIER');
  if ($f && is_file($f)) { $t = trim((string) file_get_contents($f)); if (ctype_digit($t)) return (int) $t; }
  return time();
}

function crm_ef_date(int $t): DateTimeImmutable {
  static $paris = null;
  $paris ??= new DateTimeZone('Europe/Paris');
  return (new DateTimeImmutable('@' . $t))->setTimezone($paris);
}

/** Jours fériés français : fixes, plus lundi de Pâques, Ascension et lundi de Pentecôte. */
function crm_ef_ferie(DateTimeImmutable $d): bool {
  $md = $d->format('m-d');
  if (in_array($md, ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'], true)) return true;
  // Dimanche de Pâques (calendrier grégorien, méthode de Meeus)
  $y = (int) $d->format('Y');
  $a = $y % 19; $b = intdiv($y, 100); $c = $y % 100; $e = $b % 4; $f = intdiv($b + 8, 25); $g = intdiv($b - $f + 1, 3);
  $h = (19 * $a + $b - intdiv($b, 4) - $g + 15) % 30; $i = intdiv($c, 4); $k = $c % 4;
  $l = (32 + 2 * $e + 2 * $i - $h - $k) % 7; $m = intdiv($a + 11 * $h + 22 * $l, 451);
  $mois = intdiv($h + $l - 7 * $m + 114, 31); $jour = (($h + $l - 7 * $m + 114) % 31) + 1;
  $paques = $d->setDate($y, $mois, $jour);
  foreach ([1, 39, 50] as $n) if ($paques->modify("+$n days")->format('m-d') === $md) return true;
  return false;
}

function crm_ef_jour_ouvre(DateTimeImmutable $d): bool { return (int) $d->format('N') <= 5 && !crm_ef_ferie($d); }

/** Premier instant où un envoi est permis à partir de $t : $t lui-même s'il tombe un jour ouvré entre 8 h et 20 h. */
function crm_ef_creneau(int $t): int {
  $d = crm_ef_date($t);
  for ($n = 0; $n < 30; $n++) {
    if (crm_ef_jour_ouvre($d)) {
      $debut = $d->setTime(CRM_EF_HEURE_DEBUT, 0);
      if ($d < $debut) return $debut->getTimestamp();
      if ($d < $d->setTime(CRM_EF_HEURE_FIN, 0)) return $d->getTimestamp();
    }
    $d = $d->modify('+1 day')->setTime(CRM_EF_HEURE_DEBUT, 0);
  }
  return $t;
}

function crm_ef_dans_horaires(int $t): bool { return crm_ef_creneau($t) === $t; }

/** Bornes [début, fin[ du jour (heure de Paris) qui contient $t. */
function crm_ef_jour(int $t): array {
  $d = crm_ef_date($t)->setTime(0, 0);
  return [$d->getTimestamp(), $d->modify('+1 day')->getTimestamp()];
}

const CRM_EF_JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const CRM_EF_MOIS = ['', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « aujourd’hui », « demain », « jeudi » ou « le 18 décembre » : jour de $t vu depuis $maintenant. */
function crm_ef_jour_texte(int $t, int $maintenant): string {
  $d = crm_ef_date($t); $auj = crm_ef_date($maintenant)->setTime(0, 0);
  $ecart = (int) round(($d->setTime(0, 0)->getTimestamp() - $auj->getTimestamp()) / 86400);
  if ($ecart <= 0) return 'aujourd’hui';
  if ($ecart === 1) return 'demain';
  if ($ecart < 7) return CRM_EF_JOURS[(int) $d->format('N')];
  return 'le ' . $d->format('j') . ' ' . CRM_EF_MOIS[(int) $d->format('n')];
}

/** « aujourd’hui vers 10 h 40 », « jeudi vers 9 h » (heure de Paris). */
function crm_ef_quand(int $t, int $maintenant): string {
  $d = crm_ef_date($t);
  $min = (int) $d->format('i');
  return crm_ef_jour_texte($t, $maintenant) . ' vers ' . (int) $d->format('G') . "\u{a0}h" . ($min ? "\u{a0}" . sprintf('%02d', $min) : '');
}

// ───────────── État de la file (clés internes des paramètres du CRM, jamais renvoyées par GET /parametres) ─────────────

function crm_ef_etat(string $cle): string {
  $st = crm_db()->prepare('SELECT valeur FROM crm_parametres WHERE cle = ?');
  $st->execute([$cle]);
  return (string) $st->fetchColumn();
}

function crm_ef_etat_ecrire(string $cle, string $valeur): void {
  crm_db()->prepare('INSERT INTO crm_parametres (cle, valeur) VALUES (?, ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur')->execute([$cle, $valeur]);
}

/** Plafond du jour réglé dans les Paramètres (1 à 40, 15 par défaut). */
function crm_ef_par_jour(): int {
  $v = crm_ef_etat('emails_par_jour');
  return ctype_digit($v) && (int) $v > 0 ? min(CRM_EF_PAR_JOUR_MAX, (int) $v) : CRM_EF_PAR_JOUR;
}

/** Écart moyen réglé dans les Paramètres, en minutes (3 à 60, 8 par défaut). */
function crm_ef_ecart_minutes(): int {
  $v = crm_ef_etat('ecart_minutes');
  return ctype_digit($v) ? max(intdiv(CRM_EF_ECART_MIN, 60), min(CRM_EF_ECART_MAX, (int) $v)) : CRM_EF_ECART_DEFAUT;
}

/** Écart moyen entre deux envois, en secondes : le réglage des Paramètres, jamais moins de 3 minutes. */
function crm_ef_ecart_moyen(): int {
  return max(CRM_EF_ECART_MIN, crm_ef_ecart_minutes() * 60);
}

/** Écart tiré au hasard autour de l'écart moyen (de 70 % à 130 %), pour un rythme qui ne paraît pas automatique. */
function crm_ef_ecart_tire(): int {
  $moy = crm_ef_ecart_moyen();
  return random_int(max(CRM_EF_ECART_MIN, intdiv($moy * 7, 10)), max(CRM_EF_ECART_MIN, intdiv($moy * 13, 10)));
}

/** E-mails de prospection partis (ou en cours d'envoi) le jour de $t, file et envois à la main compris. */
function crm_ef_envoyes_jour(int $t): int {
  [$debut, $fin] = crm_ef_jour($t);
  $st = crm_db()->prepare("SELECT COUNT(*) FROM crm_envois_file WHERE (statut = 'envoyé' AND envoye_le >= ? AND envoye_le < ?) OR statut = 'envoi'");
  $st->execute([$debut, $fin]);
  return (int) $st->fetchColumn();
}

/** Premier instant permis pour le prochain envoi : écart tiré au dernier envoi, et jamais moins de 3 minutes après le dernier parti. */
function crm_ef_prochain_permis(): int {
  $dernier = (int) crm_db()->query("SELECT COALESCE(MAX(envoye_le), 0) FROM crm_envois_file WHERE statut = 'envoyé'")->fetchColumn();
  return max((int) crm_ef_etat('_envoi_prochain'), $dernier ? $dernier + CRM_EF_ECART_MIN : 0);
}

/** Pause en cours : ['raison' => …, 'depuis' => horodatage] ou null. */
function crm_ef_pause(): ?array {
  $p = json_decode(crm_ef_etat('_envoi_pause'), true);
  return is_array($p) && ($p['raison'] ?? '') !== '' ? $p : null;
}

/** Ids des entreprises qui ont un e-mail en attente ou en cours d'envoi. */
function crm_ef_entreprises_en_file(): array {
  $ids = crm_db()->query("SELECT DISTINCT entreprise_id FROM crm_envois_file WHERE statut IN ('en_attente', 'envoi')")->fetchAll(PDO::FETCH_COLUMN);
  return array_fill_keys(array_map('intval', $ids), true);
}

// ───────────── Contrôles ─────────────

/** Bonnes pratiques anti-spam : '' si l'e-mail peut partir, sinon la raison en français simple. */
function crm_ef_controle_contenu(string $objet, string $message): string {
  $lettres = preg_replace('/[^\p{L}]+/u', '', $objet);
  if (mb_strlen($lettres) >= 4 && mb_strtoupper($lettres) === $lettres)
    return 'Objet écrit en majuscules : les filtres anti-spam s’en méfient. Écrivez-le normalement sur la fiche.';
  if (preg_match('/\bgratuit|\burgent|!!!|€|\bpromos?\b/iu', $objet, $m))
    return "L’objet contient « {$m[0]} », que les filtres anti-spam repèrent. Changez l’objet avant de l’envoyer.";
  $liens = preg_match_all('~(?:https?://|www\.)[^\s<>]+~iu', $message);
  if ($liens > 2) return "Le message contient $liens liens : 2 au plus, sinon il risque d’être classé comme spam.";
  return '';
}

/** Démos publiées sur le site : dossiers de public/demos (hors _lib) qui ont une page index.html. */
function crm_ef_demos(): array { return crm_maq_demos(); }

/**
 * Liens de démo (https://axionstudio.fr/demos/<dossier>/, avec ou sans « ?pour=<jeton> ») : chacun doit viser une démo qui existe sur le site.
 * $exiger (envoi automatique) : sans aucun lien de démo, l'e-mail ne part pas tout seul. '' si tout va bien, sinon la raison.
 */
function crm_ef_controle_demo(string $objet, string $message, bool $exiger): string {
  preg_match_all('~(?:https?://)?(?:www\.)?axionstudio\.fr/demos(?:/([^\s/?#<>"\'»),;]*)|(?![\w-]))~iu', $objet . "\n" . $message, $m);
  // Adresse propre d'une maquette personnalisée (/maquette/<jeton>/) : le jeton doit exister (le contrôle de l'envoi automatique
  // vérifie en plus que c'est celui de cette entreprise)
  preg_match_all('~(?:https?://)?(?:www\.)?axionstudio\.fr/maquette/([0-9a-f]{24})\b~iu', $objet . "\n" . $message, $maq);
  foreach ($maq[1] as $i => $jeton)
    if (!crm_maq_un('SELECT 1 AS ok FROM crm_maquettes WHERE jeton = ?', [$jeton]))
      return "Lien de maquette inconnu ({$maq[0][$i]}) : importez la maquette de ce prospect ou corrigez le lien sur la fiche.";
  if (!$m[0] && !$maq[0]) return $exiger ? 'Aucun lien de démo dans le message : l’envoi automatique ne part qu’avec une démo vérifiée. Relisez-le et envoyez-le vous-même.' : '';
  foreach ($m[1] as $i => $dossier) {
    $dossier = rtrim($dossier, '.');
    if ($dossier === '' || !isset(crm_ef_demos()[$dossier]))
      return "Lien de démo inconnu ({$m[0][$i]}) : cette démo n’existe pas sur le site. Corrigez le lien sur la fiche.";
  }
  return '';
}

/**
 * Contrôles d'un e-mail prêt (crm_br_a_faire) avant sa mise en file, à la main comme en automatique : '' s'il peut entrer, sinon la raison.
 * $adresses : adresses déjà retenues dans ce lot (adresse => nom), jamais deux e-mails à la même adresse.
 */
function crm_ef_refus(array $p, array $enFile, array $adresses, bool $auto): string {
  $email = strtolower(trim($p['email']));
  if (isset($enFile[$p['id']])) return 'Déjà dans la file d’envoi.';
  if (($raison = crm_ef_controle_contenu($p['objet'], $p['message'])) !== '') return $raison;
  if (($raison = crm_ef_controle_demo($p['objet'], $p['message'], $auto)) !== '') return $raison;
  // Envoi automatique : le lien doit être la maquette personnalisée de CETTE entreprise (jeton et dossier), sinon « Maquette personnalisée manquante »
  if ($auto && ($raison = crm_maq_controle_auto((int) $p['id'], $p['objet'], $p['message'])) !== '') return $raison;
  $st = crm_db()->prepare("SELECT COALESCE(e.nom, '?') FROM crm_envois_file f LEFT JOIN crm_entreprises e ON e.id = f.entreprise_id
    WHERE f.email = ? AND f.statut IN ('en_attente', 'envoi') LIMIT 1");
  $st->execute([$email]);
  if (($autre = $st->fetchColumn()) !== false) return "Même adresse qu’un e-mail déjà dans la file ($autre) : un seul e-mail par adresse.";
  if (isset($adresses[$email])) return "Même adresse que {$adresses[$email]} : un seul e-mail par adresse.";
  if (crm_ef_adresse_deja_contactee($email, $p['id'])) return 'Cette adresse a déjà reçu un e-mail (elle figure aussi sur une autre fiche).';
  return '';
}

/**
 * Cette adresse a-t-elle déjà reçu (ou est-elle en train de recevoir) un e-mail de prospection, depuis une autre fiche ou un autre
 * élément de la file ? Les adresses se comparent sans tenir compte des majuscules.
 */
function crm_ef_adresse_deja_contactee(string $email, int $entreprise_id, ?int $file = null): bool {
  $st = crm_db()->prepare("SELECT 1 FROM crm_envois_file WHERE email = lower(?) AND statut IN ('envoyé', 'envoi') AND id <> ?
    UNION ALL SELECT 1 FROM crm_activites a JOIN crm_entreprises x ON x.id = a.entreprise_id
      WHERE a.type = 'email' AND a.resume = ? AND x.id <> ? AND lower(x.email) = lower(?) LIMIT 1");
  $st->execute([trim($email), $file ?? 0, CRM_BR_ENVOYE, $entreprise_id, trim($email)]);
  return (bool) $st->fetchColumn();
}

/** Appelé par crm_br_envoyer() après un envoi réussi : élément de la file « envoyé », ou envoi à la main noté (plafond du jour). */
function crm_ef_noter_envoi(int $entreprise_id, string $email, string $objet, string $message, ?int $file): void {
  $pdo = crm_db(); $t = crm_ef_maintenant();
  if ($file) {
    $pdo->prepare("UPDATE crm_envois_file SET statut = 'envoyé', envoye_le = ?, maj_le = ?, erreur = '' WHERE id = ?")->execute([$t, $t, $file]);
    return;
  }
  $pdo->prepare("UPDATE crm_envois_file SET statut = 'annulé', erreur = 'Envoyé à la main depuis l’onglet E-mails.', maj_le = ? WHERE entreprise_id = ? AND statut = 'en_attente'")
      ->execute([$t, $entreprise_id]);
  $pdo->prepare("INSERT INTO crm_envois_file (entreprise_id, email, objet, message, statut, origine, envoye_le, cree_le, maj_le) VALUES (?, lower(?), ?, ?, 'envoyé', 'manuel', ?, ?, ?)")
      ->execute([$entreprise_id, trim($email), $objet, $message, $t, $t, $t]);
}

// ───────────── Heures prévues ─────────────

/**
 * Heures prévues des e-mails en attente (dans l'ordre de mise en file), puis de $en_plus e-mails ajoutés à la suite :
 * [id ou null => horodatage]. Premier envoi au plus tôt maintenant (ou à l'écart permis), puis à l'écart moyen (2 minutes au moins),
 * dans les heures d'envoi, sans dépasser le plafond de chaque jour.
 */
function crm_ef_plan(int $en_plus = 0): array {
  $maintenant = crm_ef_maintenant();
  $plafond = crm_ef_par_jour();
  $ids = crm_db()->query("SELECT id FROM crm_envois_file WHERE statut = 'en_attente' ORDER BY id")->fetchAll(PDO::FETCH_COLUMN);
  $ids = array_merge(array_map('intval', $ids), array_fill(0, max(0, $en_plus), null));
  $t = max($maintenant, crm_ef_prochain_permis());
  $parJour = []; $plan = []; $ecart = max(crm_ef_ecart_moyen(), CRM_EF_N8N_MINUTES * 60);   // onglet fermé, n8n passe toutes les 2 minutes
  foreach ($ids as $id) {
    for ($n = 0; $n < 400; $n++) {
      $t = crm_ef_creneau($t);
      $jour = crm_ef_jour($t)[0];
      $parJour[$jour] ??= crm_ef_envoyes_jour($t);
      if ($parJour[$jour] < $plafond) break;
      $t = crm_ef_jour($t)[1];   // plafond atteint : le lendemain, à l'ouverture
    }
    $parJour[$jour]++;
    $plan[] = [$id, $t];
    $t += $ecart;
  }
  return $plan;
}

/** Recalcule l'heure prévue de chaque e-mail en attente. */
function crm_ef_planifier(): void {
  $maj = crm_db()->prepare("UPDATE crm_envois_file SET prevu_le = ? WHERE id = ? AND statut = 'en_attente'");
  foreach (crm_ef_plan() as [$id, $t]) if ($id !== null) $maj->execute([$t, $id]);
}

// ───────────── Mise en file et annulation (routes de l'administration) ─────────────

/**
 * Met en file les e-mails cochés (texte figé tel qu'il est maintenant). $simuler : ne rien enregistrer, seulement dire ce qui partirait
 * et quand (fenêtre de confirmation). Les e-mails refusés sont listés avec leur raison ; les autres sont mis en file.
 */
function crm_ef_mettre_en_file(array $corps): array {
  $ids = array_values(array_unique(array_filter(array_map('intval', is_array($corps['ids'] ?? null) ? $corps['ids'] : []), fn($x) => $x > 0)));
  if (!$ids) crm_erreur(422, 'Cochez au moins un e-mail.');
  if (count($ids) > CRM_EF_MAX_SELECTION) crm_erreur(422, 'Pas plus de ' . CRM_EF_MAX_SELECTION . ' e-mails à la fois.');
  $simuler = !empty($corps['simuler']);
  $pdo = crm_db();
  $prets = [];
  foreach (crm_br_a_faire(0, $ids)['prospects'] as $p) $prets[$p['id']] = $p;
  $noms = $pdo->prepare('SELECT nom FROM crm_entreprises WHERE id = ?');
  $enFile = crm_ef_entreprises_en_file();
  $acceptes = []; $refuses = []; $adresses = [];
  foreach ($ids as $id) {
    $p = $prets[$id] ?? null;
    if (!$p) {
      $noms->execute([$id]);
      $refuses[] = ['id' => $id, 'nom' => (string) ($noms->fetchColumn() ?: "Fiche n° $id"),
                    'raison' => 'N’est plus prêt : déjà contacté, désinscrit, sans adresse ou sans e-mail rédigé.'];
      continue;
    }
    $email = strtolower(trim($p['email']));
    $raison = crm_ef_refus($p, $enFile, $adresses, false);
    if ($raison !== '') { $refuses[] = ['id' => $id, 'nom' => $p['nom'], 'raison' => $raison]; continue; }
    $adresses[$email] = $p['nom'];
    $acceptes[] = $p + ['email_min' => $email];
  }
  $maintenant = crm_ef_maintenant();
  if (!$simuler && $acceptes) {
    $pdo->exec('BEGIN IMMEDIATE');
    try {
      $ins = $pdo->prepare('INSERT INTO crm_envois_file (entreprise_id, email, objet, message, cree_le, maj_le) VALUES (?, ?, ?, ?, ?, ?)');
      foreach ($acceptes as $p) $ins->execute([$p['id'], $p['email_min'], $p['objet'], $p['message'], $maintenant, $maintenant]);
      $pdo->exec('COMMIT');
    } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
    foreach ($acceptes as $p) crm_journaliser($p['id'], 'E-mail de prospection mis en file d’envoi', 'systeme', null, "Objet\u{a0}: {$p['objet']}");
    crm_ef_planifier();
  }
  $plan = $simuler ? crm_ef_plan(count($acceptes)) : crm_ef_plan();
  $fin = $acceptes && $plan ? end($plan)[1] : null;
  $debut = $acceptes && $plan ? $plan[count($plan) - count($acceptes)][1] : null;
  $parJour = crm_ef_par_jour();
  $n = count($acceptes);
  $resume = $n === 0 ? 'Aucun e-mail ne peut être mis en file.'
    : ($n === 1 ? '1 e-mail, qui partira ' . crm_ef_quand($debut, $maintenant) . '.'
    : "$n e-mails, un " . (crm_ef_ecart_minutes() === 1 ? "par minute" : "toutes les " . crm_ef_ecart_minutes() . " minutes") . " environ, $parJour par jour au plus, du lundi au vendredi de 8 h à 20 h : "
      . 'le premier partira ' . crm_ef_quand($debut, $maintenant) . ', les derniers '
      . (crm_ef_jour($fin)[0] === crm_ef_jour($maintenant)[0] ? crm_ef_quand($fin, $maintenant) : crm_ef_jour_texte($fin, $maintenant)) . '.'
      . crm_ef_note_n8n());
  return ['simulation' => $simuler, 'acceptes' => array_map(fn($p) => ['id' => $p['id'], 'nom' => $p['nom'], 'email' => $p['email']], $acceptes),
          'refuses' => $refuses, 'debut_prevu' => $debut, 'fin_prevue' => $fin, 'par_jour' => $parJour, 'resume' => $resume];
}

function crm_ef_annuler(int $id): array {
  $t = crm_ef_maintenant();
  $st = crm_db()->prepare("UPDATE crm_envois_file SET statut = 'annulé', erreur = 'Annulé par vous.', maj_le = ? WHERE id = ? AND statut = 'en_attente'");
  $st->execute([$t, $id]);
  if (!$st->rowCount()) crm_erreur(409, 'Cet e-mail n’est plus en attente : il est peut-être déjà parti.');
  crm_ef_planifier();
  return ['annules' => 1];
}

function crm_ef_annuler_tout(): array {
  $t = crm_ef_maintenant();
  $st = crm_db()->prepare("UPDATE crm_envois_file SET statut = 'annulé', erreur = 'Annulé par vous.', maj_le = ? WHERE statut = 'en_attente'");
  $st->execute([$t]);
  return ['annules' => $st->rowCount()];
}

function crm_ef_reprendre(): array {
  crm_ef_etat_ecrire('_envoi_pause', '');
  crm_ef_etat_ecrire('_envoi_echecs', '0');
  crm_ef_planifier();
  return ['ok' => true];
}

/** Phrase ajoutée quand l'écart réglé est plus court que le passage de n8n (2 minutes). */
function crm_ef_note_n8n(): string {
  return crm_ef_ecart_minutes() < CRM_EF_N8N_MINUTES ? ' Avec n8n, un e-mail toutes les ' . CRM_EF_N8N_MINUTES . ' minutes au plus vite.' : '';
}

// ───────────── Envoi automatique (Paramètres, « envoi_auto ») ─────────────

function crm_ef_auto_actif(): bool { return crm_ef_etat('envoi_auto') === 'oui'; }

/** Empreinte d'un e-mail (adresse, objet, message) : un refus n'est réexaminé que si le texte de la fiche change. */
function crm_ef_empreinte(string $email, string $objet, string $message): string {
  return sha1(strtolower(trim($email)) . "\n" . $objet . "\n" . $message);
}

/**
 * E-mails prêts qui entreraient en file automatiquement, les mieux notés d'abord (crm_br_a_faire), avec les contrôles de la mise
 * en file à la main, plus l'exigence d'une démo vérifiée. Jamais repris : ceux déjà en file, ceux déjà passés par la file sans partir
 * au même texte (annulés par Arthur, en erreur), ceux refusés au même texte (crm_envois_auto_refus).
 * $enregistrer : note les nouveaux refus. $places : s'arrête une fois ce nombre d'e-mails retenus.
 * Renvoie ['acceptes' => [prospect + email_min], 'refuses' => [{ id, nom, raison }]].
 */
function crm_ef_auto_candidats(bool $enregistrer, int $places = PHP_INT_MAX): array {
  $pdo = crm_db();
  $prets = crm_br_a_faire(CRM_EF_AUTO_MAX, [], CRM_EF_AUTO_MAX)['prospects'];
  $enFile = crm_ef_entreprises_en_file();
  $memo = [];
  foreach ($pdo->query('SELECT entreprise_id, empreinte, raison FROM crm_envois_auto_refus')->fetchAll() as $r) $memo[(int) $r['entreprise_id']] = $r;
  $vus = [];
  $st = $pdo->prepare("SELECT entreprise_id, email, objet, message FROM crm_envois_file WHERE statut = 'erreur' OR (statut = 'annulé' AND erreur <> ?)");
  $st->execute([CRM_EF_AUTO_COUPE]);
  foreach ($st->fetchAll() as $r) $vus[$r['entreprise_id'] . ':' . crm_ef_empreinte($r['email'], $r['objet'], $r['message'])] = true;
  $noter = $pdo->prepare('INSERT INTO crm_envois_auto_refus (entreprise_id, empreinte, raison, le) VALUES (?, ?, ?, ?)
    ON CONFLICT(entreprise_id) DO UPDATE SET empreinte = excluded.empreinte, raison = excluded.raison, le = excluded.le');
  $acceptes = []; $refuses = []; $adresses = []; $maintenant = crm_ef_maintenant();
  foreach ($prets as $p) {
    if (isset($enFile[$p['id']])) continue;
    $empreinte = crm_ef_empreinte($p['email'], $p['objet'], $p['message']);
    if (isset($vus[$p['id'] . ':' . $empreinte])) continue;
    $m = $memo[$p['id']] ?? null;
    if ($m && $m['empreinte'] === $empreinte) { $refuses[] = ['id' => $p['id'], 'nom' => $p['nom'], 'raison' => $m['raison']]; continue; }
    if (count($acceptes) >= $places) { if ($enregistrer) break; continue; }
    $raison = crm_ef_refus($p, $enFile, $adresses, true);
    if ($raison !== '') {
      $refuses[] = ['id' => $p['id'], 'nom' => $p['nom'], 'raison' => $raison];
      if ($enregistrer) $noter->execute([$p['id'], $empreinte, $raison, $maintenant]);
      continue;
    }
    $email = strtolower(trim($p['email']));
    $adresses[$email] = $p['nom'];
    $acceptes[] = $p + ['email_min' => $email];
  }
  return ['acceptes' => $acceptes, 'refuses' => $refuses];
}

/** Places pour l'envoi automatique : e-mails qui partiraient encore dans les 2 jours ouvrés à venir, la file actuelle comprise. */
function crm_ef_auto_places(): int {
  $jour1 = crm_ef_creneau(crm_ef_maintenant());
  $fin = $jour1;
  for ($j = 0; $j < CRM_EF_AUTO_JOURS; $j++) $fin = crm_ef_jour(crm_ef_creneau($fin))[1];
  $n = 0;
  foreach (crm_ef_plan(CRM_EF_AUTO_JOURS * crm_ef_par_jour()) as [$id, $t]) if ($id === null && $t < $fin) $n++;
  return $n;
}

/** Envoi automatique coupé : les e-mails qu'il avait mis en file et qui ne sont pas partis sont annulés (repris s'il est rallumé). */
function crm_ef_auto_vider(): int {
  $st = crm_db()->prepare("UPDATE crm_envois_file SET statut = 'annulé', erreur = ?, maj_le = ? WHERE statut = 'en_attente' AND origine = 'auto'");
  $st->execute([CRM_EF_AUTO_COUPE, crm_ef_maintenant()]);
  return $st->rowCount();
}

/** Début de chaque passage : met en file les e-mails prêts si l'envoi automatique est activé (sinon retire ceux qu'il avait mis). */
function crm_ef_auto(): array {
  $bilan = ['mis_en_file' => 0, 'annules' => 0];
  if (!crm_ef_auto_actif()) { $bilan['annules'] = crm_ef_auto_vider(); return $bilan; }
  if (crm_ef_pause()) return $bilan;
  $pdo = crm_db();
  $maintenant = crm_ef_maintenant();
  // À l'abri d'un passage simultané (n8n et l'onglet) : jamais deux fois la même fiche en file
  $pdo->exec('BEGIN IMMEDIATE');
  try {
    $places = crm_ef_auto_places();
    $acceptes = $places > 0 ? crm_ef_auto_candidats(true, $places)['acceptes'] : [];
    $ins = $pdo->prepare("INSERT INTO crm_envois_file (entreprise_id, email, objet, message, origine, cree_le, maj_le) VALUES (?, ?, ?, ?, 'auto', ?, ?)");
    foreach ($acceptes as $p) $ins->execute([$p['id'], $p['email_min'], $p['objet'], $p['message'], $maintenant, $maintenant]);
    $pdo->exec('COMMIT');
  } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
  foreach ($acceptes as $p) crm_journaliser($p['id'], 'E-mail de prospection mis en file automatiquement', 'systeme', null, "Objet\u{a0}: {$p['objet']}");
  if ($acceptes) crm_ef_planifier();
  $bilan['mis_en_file'] = count($acceptes);
  return $bilan;
}

/** Bouton « Couper l'envoi automatique » de l'onglet E-mails. */
function crm_ef_auto_couper(): array {
  crm_ef_etat_ecrire('envoi_auto', 'non');
  $n = crm_ef_auto_vider();
  crm_ef_planifier();
  return ['annules' => $n];
}

/** État de l'envoi automatique pour l'onglet : combien partiront tout seuls, le prochain, les refus. */
function crm_ef_auto_vue(array $attente, int $maintenant): array {
  if (!crm_ef_auto_actif()) return ['actif' => false];
  $c = crm_ef_auto_candidats(false);
  $prochains = array_values(array_filter($attente, fn($a) => $a['statut'] === 'en_attente'));
  $prochain = $prochains ? (int) $prochains[0]['prevu_le'] : ($c['acceptes'] ? crm_ef_plan(1)[0][1] : null);
  return ['actif' => true, 'a_venir' => count($prochains) + count($c['acceptes']), 'a_mettre' => count($c['acceptes']),
          'prochain_texte' => $prochain === null ? null : ($prochain <= $maintenant ? 'dans quelques minutes' : crm_ef_quand($prochain, $maintenant)),
          'refuses' => array_slice($c['refuses'], 0, 50), 'nb_refuses' => count($c['refuses'])];
}

/** Les envois restés « en cours » plus de 10 minutes (requête coupée) : en erreur, jamais renvoyés d'office (ils sont peut-être partis). */
function crm_ef_interrompus(int $maintenant): void {
  crm_db()->prepare("UPDATE crm_envois_file SET statut = 'erreur', maj_le = ?, erreur = ? WHERE statut = 'envoi' AND maj_le < ?")
    ->execute([$maintenant, 'Envoi interrompu : vérifiez dans les e-mails envoyés de votre boîte s’il est parti avant de le renvoyer à la main.', $maintenant - CRM_EF_INTERROMPU]);
}

/** Onglet E-mails : la file, les envois du jour, les erreurs récentes, la pause et le dernier passage de n8n. */
function crm_ef_vue(): array {
  $pdo = crm_db();
  $maintenant = crm_ef_maintenant();
  crm_ef_interrompus($maintenant);
  if (!crm_ef_auto_actif()) crm_ef_auto_vider();
  crm_ef_planifier();
  $attente = $pdo->query("SELECT f.id, f.entreprise_id, e.nom, f.email, f.objet, f.prevu_le, f.statut FROM crm_envois_file f
      LEFT JOIN crm_entreprises e ON e.id = f.entreprise_id WHERE f.statut IN ('envoi', 'en_attente') ORDER BY f.statut = 'en_attente', f.prevu_le, f.id")->fetchAll();
  foreach ($attente as &$a) {
    $a['id'] = (int) $a['id']; $a['entreprise_id'] = (int) $a['entreprise_id'];
    $a['prevu_texte'] = $a['statut'] === 'envoi' ? 'en cours d’envoi'
      : ((int) $a['prevu_le'] <= $maintenant ? 'au prochain passage' : crm_ef_quand((int) $a['prevu_le'], $maintenant));
  }
  unset($a);
  [$debut] = crm_ef_jour($maintenant);
  $st = $pdo->prepare("SELECT f.id, f.entreprise_id, e.nom, f.email, f.objet, f.erreur, f.maj_le FROM crm_envois_file f
      LEFT JOIN crm_entreprises e ON e.id = f.entreprise_id WHERE f.statut = 'erreur' AND f.maj_le >= ? ORDER BY f.maj_le DESC, f.id DESC LIMIT 30");
  $st->execute([$maintenant - 14 * 86400]);
  $erreurs = $st->fetchAll();
  $st = $pdo->prepare("SELECT f.id, f.entreprise_id, e.nom, f.email, f.envoye_le, f.origine FROM crm_envois_file f
      LEFT JOIN crm_entreprises e ON e.id = f.entreprise_id WHERE f.statut = 'envoyé' AND f.envoye_le >= ? ORDER BY f.envoye_le DESC LIMIT 50");
  $st->execute([$debut]);
  $envoyes = $st->fetchAll();
  $n8n = (int) crm_ef_etat('_envoi_n8n_le');
  $horaires = crm_ef_dans_horaires($maintenant);
  return [
    'maintenant' => $maintenant, 'par_jour' => crm_ef_par_jour(), 'ecart_minutes' => crm_ef_ecart_minutes(), 'n8n_minutes' => CRM_EF_N8N_MINUTES,
    'envoyes_aujourdhui' => crm_ef_envoyes_jour($maintenant), 'auto' => crm_ef_auto_vue($attente, $maintenant),
    'en_attente' => $attente, 'envoyes' => $envoyes, 'erreurs' => $erreurs, 'pause' => crm_ef_pause(),
    'horaires' => $horaires, 'reprise' => $horaires ? null : crm_ef_quand(crm_ef_creneau($maintenant), $maintenant),
    'n8n_dernier' => $n8n ?: null, 'n8n_en_retard' => !$n8n || $maintenant - $n8n > CRM_EF_N8N_RETARD,
  ];
}

// ───────────── Passage : au plus un e-mail ─────────────

const CRM_EF_CODES = [0 => 'Hostinger injoignable', 401 => 'clé d’API refusée', 403 => 'accès à la boîte refusé', 429 => 'trop d’envois en peu de temps'];

/**
 * Un passage de la file (n8n toutes les 2 minutes, ou l'onglet E-mails ouvert). N'envoie rien si ce n'est pas l'heure.
 * Commence par l'envoi automatique (crm_ef_auto). Renvoie { etat, message, envoye, auto: { mis_en_file, annules }, … } ;
 * etat : pause | vide | hors_horaires | plafond | attente | envoye | erreur | hostinger.
 */
function crm_ef_passage(string $source = 'onglet'): array {
  $pdo = crm_db();
  $maintenant = crm_ef_maintenant();
  if ($source === 'n8n') crm_ef_etat_ecrire('_envoi_n8n_le', (string) $maintenant);
  crm_ef_interrompus($maintenant);
  $auto = crm_ef_auto();
  $r = fn(string $etat, string $message, array $plus = []) => ['etat' => $etat, 'message' => $message, 'envoye' => false, 'auto' => $auto] + $plus;
  if ($p = crm_ef_pause()) return $r('pause', 'Envoi en pause : ' . $p['raison']);
  if (!(int) $pdo->query("SELECT COUNT(*) FROM crm_envois_file WHERE statut = 'en_attente'")->fetchColumn()) return $r('vide', 'Aucun e-mail en attente.');
  crm_ef_planifier();
  if (!crm_ef_dans_horaires($maintenant))
    return $r('hors_horaires', 'Hors des heures d’envoi (du lundi au vendredi, de 8 h à 20 h) : reprise ' . crm_ef_quand(crm_ef_creneau($maintenant), $maintenant) . '.');
  if (crm_ef_envoyes_jour($maintenant) >= crm_ef_par_jour()) return $r('plafond', 'Plafond du jour atteint (' . crm_ef_par_jour() . ' e-mails) : la suite partira le prochain jour ouvré.');

  // Réservation d'un seul élément, à l'abri d'un passage simultané (n8n et l'onglet en même temps)
  $pdo->exec('BEGIN IMMEDIATE');
  try {
    $el = null;
    if ($maintenant >= crm_ef_prochain_permis() && crm_ef_envoyes_jour($maintenant) < crm_ef_par_jour()) {
      $st = $pdo->prepare("SELECT * FROM crm_envois_file WHERE statut = 'en_attente' AND prevu_le <= ? ORDER BY prevu_le, id LIMIT 1");
      $st->execute([$maintenant]);
      $el = $st->fetch() ?: null;
    }
    if ($el) {
      $pdo->prepare("UPDATE crm_envois_file SET statut = 'envoi', maj_le = ? WHERE id = ?")->execute([$maintenant, $el['id']]);
      crm_ef_etat_ecrire('_envoi_prochain', (string) ($maintenant + crm_ef_ecart_tire()));
    }
    $pdo->exec('COMMIT');
  } catch (Throwable $e) { $pdo->exec('ROLLBACK'); throw $e; }
  if (!$el) return $r('attente', 'Le prochain e-mail partira ' . crm_ef_quand(max($maintenant, crm_ef_prochain_permis()), $maintenant) . '.');

  $resultat = crm_ef_envoyer($el, $maintenant);
  crm_ef_planifier();
  return $resultat + ['auto' => $auto];
}

/** Envoie l'élément réservé par crm_br_envoyer(), qui refait tous ses contrôles juste avant. */
function crm_ef_envoyer(array $el, int $maintenant): array {
  $pdo = crm_db();
  $id = (int) $el['id']; $entreprise = (int) $el['entreprise_id'];
  $st = $pdo->prepare('SELECT nom, lower(email) AS email FROM crm_entreprises WHERE id = ?');
  $st->execute([$entreprise]);
  $fiche = $st->fetch() ?: ['nom' => '', 'email' => ''];
  $nom = (string) $fiche['nom'];
  $erreur = function (string $raison) use ($pdo, $id, $nom, $maintenant): array {
    $pdo->prepare("UPDATE crm_envois_file SET statut = 'erreur', erreur = ?, maj_le = ? WHERE id = ?")->execute([$raison, $maintenant, $id]);
    return ['etat' => 'erreur', 'message' => "Pas envoyé à $nom : $raison", 'envoye' => false, 'id' => $id];
  };
  $raison = crm_ef_controle_contenu((string) $el['objet'], (string) $el['message']);
  if ($raison !== '') return $erreur($raison);
  if ($fiche['email'] !== '' && $fiche['email'] !== $el['email'])
    return $erreur('L’adresse de la fiche a changé depuis la mise en file : relisez l’e-mail et renvoyez-le.');

  $GLOBALS['crm_br_api_code'] = null;
  $res = crm_br_essayer(fn() => crm_br_envoyer($entreprise, ['objet' => $el['objet'], 'message' => $el['message']], $id));
  if (!isset($res['erreur'])) {
    crm_ef_etat_ecrire('_envoi_echecs', '0');
    return ['etat' => 'envoye', 'message' => "E-mail envoyé à $nom ({$res['envoye_a']}).", 'envoye' => true, 'id' => $id];
  }
  if ($res['statut'] !== 502) return $erreur($res['erreur']);

  // Hostinger : rien n'est parti. Données refusées : cet e-mail seulement. Sinon (clé, accès, trop d'envois, panne) : on réessaie plus tard.
  $code = $GLOBALS['crm_br_api_code'] ?? null;
  if ($code !== null && $code >= 400 && $code < 500 && !in_array($code, [401, 403, 429], true)) return $erreur($res['erreur']);
  $pdo->prepare("UPDATE crm_envois_file SET statut = 'en_attente', erreur = ?, maj_le = ? WHERE id = ?")->execute([$res['erreur'], $maintenant, $id]);
  $echecs = (int) crm_ef_etat('_envoi_echecs') + 1;
  crm_ef_etat_ecrire('_envoi_echecs', (string) $echecs);
  // Clé absente, ou clé qui ne donne pas accès à la boîte : inutile de réessayer, pause tout de suite
  $reglage = $code === null || ($code >= 200 && $code < 300);
  $cause = $reglage ? rtrim($res['erreur'], '. ') : (CRM_EF_CODES[$code] ?? ($code >= 500 ? "Hostinger en panne, code $code" : "code $code"));
  if ($reglage || $echecs >= CRM_EF_ECHECS_PAUSE) {
    $raison = ($reglage ? $cause : "Hostinger a refusé $echecs fois de suite ($cause)") . '. Rien n’est parti pendant ces essais.';
    crm_ef_etat_ecrire('_envoi_pause', json_encode(['raison' => $raison, 'depuis' => $maintenant], JSON_UNESCAPED_UNICODE));
    return ['etat' => 'pause', 'message' => "Envoi mis en pause : $raison", 'envoye' => false, 'id' => $id];
  }
  return ['etat' => 'hostinger', 'message' => "Hostinger n’a pas accepté l’envoi ($cause) : nouvel essai au prochain passage.", 'envoye' => false, 'id' => $id];
}

if (function_exists('crm_route')) {
  crm_route('GET', '/envoi-file', fn($p, $q, $corps) => crm_ef_vue());
  crm_route('POST', '/envoi-file', fn($p, $q, $corps) => crm_ef_mettre_en_file($corps));
  crm_route('POST', '/envoi-file/annuler-tout', fn($p, $q, $corps) => crm_ef_annuler_tout());
  crm_route('POST', '/envoi-file/reprendre', fn($p, $q, $corps) => crm_ef_reprendre());
  crm_route('POST', '/envoi-file/passage', fn($p, $q, $corps) => crm_ef_passage('onglet'));
  crm_route('POST', '/envoi-file/auto/couper', fn($p, $q, $corps) => crm_ef_auto_couper());
  crm_route('POST', '/envoi-file/:id/annuler', fn($p, $q, $corps) => crm_ef_annuler((int) $p['id']));
}

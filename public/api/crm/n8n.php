<?php
// Point d'entrée réservé à n8n (en-tête « Authorization: Bearer <crm_n8n_token> »).
//
// POST {"action":"synchro","instance":"mac-arthur","workflows":[
//        {"id":"12","nom":"Relances factures","active":true,"client":"boulangerie-martin",
//         "dernier_statut":"success","derniere_execution":"2026-11-12T08:00:03.000Z","executions_7j":42,"erreurs_7j":0}, …]}
//   → enregistre l'état de chaque workflow. La liste est complète pour l'instance : un workflow absent est marqué « retiré ».
//
// POST {"action":"nouveau-client","entreprise","contact","email","telephone","formule","suivi","date_contrat","envoyer":true}
//   → crée le client et son compte, et envoie l'e-mail d'accès (par ex. depuis un workflow « contrat signé »).
//
// POST {"action":"moteur"}
//   → applique les règles d'automatisation du CRM (à appeler toutes les 15 minutes) et renvoie le bilan.
//
// POST {"action":"prospects","csv":"…","fiches":{siren:texte},"scripts":{siren:texte},"maquettes":{siren:maquette}}
//   → importe la prospection dans le CRM (envoyé par scripts/envoyer-prospects.mjs après chaque tournée des agents) ;
//     maquettes personnalisées vérifiées par _crm_maquettes.php, bilan dans « maquettes » : { enregistrees, inchangees, figees, refusees }.
//
// POST {"action":"brouillons-a-faire","limite":20}
//   → prospects « à contacter » avec e-mail et texte prêt (objet, message), sans brouillon déjà créé (workflow n8n « 2. Brouillons »).
// POST {"action":"brouillon-cree","id":12,"objet":"…"}
//   → note dans le CRM que le brouillon est dans la boîte mail, et ajoute la tâche « Relire et envoyer le brouillon e-mail ».
// POST {"action":"brouillons","limite":20}
//   → le site range lui-même ces e-mails dans les Brouillons de arthur.champagne@axionstudio.fr (IMAP Hostinger, mot de passe crm_imap_password) et les note dans le CRM.
//     Rien n'est envoyé. Réponse : { crees, erreurs: [{id, nom, erreur}], sans_texte, adresse_differente, dossier, erreur? }
//
// POST {"action":"reponses"}
//   → lit les réponses aux e-mails de prospection dans la boîte de réception (API Mail de Hostinger, lecture seule ; workflow n8n 4,
//     toutes les 15 minutes). « STOP » : fiche désinscrite ; autre réponse : onglet Réponses + tâche. Réponse : { lus, stop, reponses, ignores }
//     ou 502 { erreur } si la clé d'API manque ou ne donne pas accès à la boîte.
//
// POST {"action":"envoi-file"}
//   → un passage de la file d'envoi espacé des e-mails de prospection (_crm_envoi_file.php ; workflow n8n 4, toutes les 5 minutes) :
//     si l'envoi automatique est activé (Paramètres), met d'abord en file les e-mails prêts ; puis au plus UN e-mail, seulement un jour
//     ouvré entre 9 h et 18 h (Paris), à l'écart réglé (8 minutes par défaut, de 70 % à 130 %), sous le plafond du jour.
//     Réponse : { etat, message, envoye, auto: { mis_en_file, annules } } ; etat : pause | vide | hors_horaires | plafond | attente | envoye | erreur | hostinger.

require __DIR__ . '/_crm.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') reply(405, ['ok' => false, 'error' => 'method']);

$token = (string) (crm_config()['crm_n8n_token'] ?? getenv('CRM_N8N_TOKEN') ?: '');
// En-tête X-Axion-Token (conseillé : certains serveurs retirent Authorization) ou Authorization: Bearer
$auth = isset($_SERVER['HTTP_X_AXION_TOKEN']) ? 'Bearer ' . $_SERVER['HTTP_X_AXION_TOKEN']
      : ($_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
$d = input();
$action = $d['action'] ?? '';
// Jeton réservé à l'import de la prospection depuis le Mac (crm_import_token) : il n'ouvre QUE l'action « prospects »
$tokenImport = (string) (crm_config()['crm_import_token'] ?? getenv('CRM_IMPORT_TOKEN') ?: '');
$recu = preg_match('/^Bearer\s+(\S+)$/', $auth, $m) ? $m[1] : '';
$ok = $recu !== '' && ((strlen($token) >= 32 && hash_equals($token, $recu))
  || ($action === 'prospects' && strlen($tokenImport) >= 32 && hash_equals($tokenImport, $recu)));
if (!$ok) {
  if (hit_limit('crm_n8n_ko_' . client_ip(), 20, 3600)) reply(429, ['ok' => false, 'error' => 'rate']);
  reply(401, ['ok' => false, 'error' => 'auth']);
}
$pdo = db();

if ($action === 'synchro') {
  $instance = text($d['instance'] ?? 'n8n', 60) ?: 'n8n';
  $list = is_array($d['workflows'] ?? null) ? array_slice($d['workflows'], 0, 500) : null;
  if ($list === null) reply(422, ['ok' => false, 'error' => 'workflows']);

  $slugToId = [];
  foreach ($pdo->query('SELECT id, slug FROM clients') as $c) $slugToId[$c['slug']] = (int) $c['id'];
  $statuts = ['success', 'error', 'crashed', 'running', 'waiting', 'canceled', 'new', 'unknown', ''];

  $pdo->beginTransaction();
  $upsert = $pdo->prepare('INSERT INTO automations (instance, workflow_id, client_slug, client_id, nom, active, absent, dernier_statut, derniere_execution, executions_7j, erreurs_7j, maj_le)
    VALUES (:instance, :wid, :slug, :cid, :nom, :active, 0, :statut, :derniere, :n7, :e7, :now)
    ON CONFLICT (instance, workflow_id) DO UPDATE SET
      client_slug = excluded.client_slug,
      client_id = CASE WHEN excluded.client_slug = automations.client_slug THEN COALESCE(automations.client_id, excluded.client_id) ELSE excluded.client_id END,
      nom = excluded.nom, active = excluded.active, absent = 0, dernier_statut = excluded.dernier_statut,
      derniere_execution = excluded.derniere_execution, executions_7j = excluded.executions_7j, erreurs_7j = excluded.erreurs_7j, maj_le = excluded.maj_le');
  $seen = [];
  foreach ($list as $w) {
    if (!is_array($w)) continue;
    $wid = text($w['id'] ?? '', 64);
    if ($wid === '') continue;
    $c = text($w['client'] ?? '', 80);
    $slug = preg_match('/[\pL\pN]/u', $c) ? slugify($c) : '';   // sinon slugify renverrait « client », l'identifiant d'un vrai client possible
    $statut = $w['dernier_statut'] ?? '';   // champ absent : avant, NULL partait en base et faisait échouer toute la synchro
    if (!in_array($statut, $statuts, true)) $statut = 'unknown';
    $derniere = text($w['derniere_execution'] ?? '', 40);
    if ($derniere !== '' && strtotime($derniere) === false) $derniere = '';
    $upsert->execute([
      ':instance' => $instance, ':wid' => $wid, ':slug' => $slug, ':cid' => $slugToId[$slug] ?? null,
      ':nom' => text($w['nom'] ?? '', 160), ':active' => !empty($w['active']) ? 1 : 0, ':statut' => $statut, ':derniere' => $derniere,
      ':n7' => max(0, (int) ($w['executions_7j'] ?? 0)), ':e7' => max(0, (int) ($w['erreurs_7j'] ?? 0)), ':now' => time(),
    ]);
    $seen[] = $wid;
  }
  // Les workflows qui ne sont plus envoyés sont marqués « retirés » (jamais supprimés : l'historique reste)
  $place = $seen ? implode(',', array_fill(0, count($seen), '?')) : "''";
  $pdo->prepare("UPDATE automations SET absent = 1, maj_le = ? WHERE instance = ? AND workflow_id NOT IN ($place)")
      ->execute(array_merge([time(), $instance], $seen));
  $pdo->prepare('INSERT INTO synchros (instance, recu_le, nb) VALUES (?, ?, ?) ON CONFLICT (instance) DO UPDATE SET recu_le = excluded.recu_le, nb = excluded.nb')
      ->execute([$instance, time(), count($seen)]);
  $pdo->commit();
  reply(200, ['ok' => true, 'recues' => count($seen)]);
}

if ($action === 'nouveau-client') {
  [$client, , $sent] = create_client($d, !array_key_exists('envoyer', $d) || !empty($d['envoyer']));
  reply(200, ['ok' => true, 'client' => $client, 'mail_envoye' => $sent]);
}

if ($action === 'moteur') {
  // Automatisations du CRM (toutes les 15 minutes depuis n8n) : renvoie le bilan { regles, declenchements, erreurs }
  require_once __DIR__ . '/_crm_schema.php';
  require_once __DIR__ . '/_crm_auto.php';
  reply(200, ['ok' => true] + crm_moteur());
}

if ($action === 'prospects') {
  require_once __DIR__ . '/_crm_schema.php';
  // _crm_relation.php déclare aussi les routes de l'administration : ici on n'en veut que les fonctions
  if (!function_exists('crm_route')) { function crm_route(string $m, string $c, callable $f): void {} }
  if (!function_exists('crm_erreur')) {
    function crm_erreur(int $statut, string $message, array $champs = []): void {
      reply($statut, ['ok' => false, 'error' => $statut === 422 ? 'validation' : 'crm', 'message' => $message, 'fields' => (object) $champs]);
    }
  }
  require_once __DIR__ . '/_crm_relation.php';
  crm_db();
  reply(200, ['ok' => true] + crm_rel_importer_prospects($d));
}

if (in_array($action, ['brouillons-a-faire', 'brouillon-cree', 'brouillons'], true)) {
  require_once __DIR__ . '/_crm_schema.php';
  require_once __DIR__ . '/_crm_brouillons.php';
  crm_db();
  if ($action === 'brouillons-a-faire') reply(200, ['ok' => true] + crm_br_a_faire((int) ($d['limite'] ?? 20)));
  if ($action === 'brouillons') {
    $b = crm_br_faire((int) ($d['limite'] ?? 20));
    reply(isset($b['erreur']) ? 502 : 200, ['ok' => !isset($b['erreur'])] + $b);
  }
  $r = crm_br_cree((int) ($d['id'] ?? 0), (string) ($d['objet'] ?? ''));
  reply($r['ok'] ? 200 : 404, $r);
}

if ($action === 'envoi-file') {
  require_once __DIR__ . '/_crm_schema.php';
  require_once __DIR__ . '/_crm_envoi_file.php';   // sans crm_route ici : seules les fonctions sont chargées
  if (!function_exists('crm_erreur')) {
    // Les refus de crm_br_envoyer() sont rattrapés par la file (crm_br_essayer) : l'e-mail passe en erreur, avec la raison
    function crm_erreur(int $statut, string $message, array $champs = []): void {
      if (!empty($GLOBALS['crm_erreur_lever'])) throw new CrmRefus($statut, $message, $champs);
      reply($statut, ['ok' => false, 'error' => $statut === 422 ? 'validation' : 'crm', 'message' => $message, 'fields' => (object) $champs]);
    }
  }
  crm_db();
  reply(200, ['ok' => true] + crm_ef_passage('n8n'));
}

if ($action === 'reponses') {
  require_once __DIR__ . '/_crm_schema.php';
  require_once __DIR__ . '/_crm_reponses.php';   // sans crm_route ici : seules les fonctions sont chargées
  crm_db();
  $b = crm_rep_relever();
  reply(isset($b['erreur']) ? 502 : 200, ['ok' => !isset($b['erreur'])] + $b);
}

reply(400, ['ok' => false, 'error' => 'action']);

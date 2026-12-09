<?php
// API publique des maquettes personnalisées, appelée par public/demos/_lib/perso.js quand l'adresse contient ?pour=<jeton>.
//
// GET /api/maquette.php?t=<jeton>  (24 caractères hexadécimaux minuscules)
//   → 200 { ok: true, dossier, contenu }   contenu = la maquette importée, sans le jeton
//   → 404 { ok: false }                    jeton inconnu ou mal formé (la démo s'affiche alors normalement)
//   → 429 { ok: false }                    plus de CRM_MAQ_LIMITE appels par heure depuis la même adresse IP
// Jamais en cache (no-store), jamais indexée (noindex). Chaque appel compte une ouverture ; la première crée sur la fiche
// l'activité « A ouvert sa maquette », la tâche du jour « Appeler <Entreprise> : il a ouvert sa maquette » et envoie une alerte
// à « email_alertes » (Paramètres). Ne comptent pas : l'administrateur connecté (« Voir la maquette » depuis le CRM) et les robots.
// Logique : crm/_crm_maquettes.php. Contrat : docs/crm-admin.md. Tests : scripts/test-crm-maquettes.py.

require __DIR__ . '/crm/_crm.php';   // en-têtes JSON, noindex, no-store ; reply(), db(), current_user(), send_mail()
require __DIR__ . '/crm/_crm_schema.php';
require __DIR__ . '/crm/_crm_maquettes.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') reply(405, ['ok' => false]);
if (hit_limit('maquette_' . client_ip(), CRM_MAQ_LIMITE, 3600)) reply(429, ['ok' => false]);
$jeton = $_GET['t'] ?? '';
if (!is_string($jeton) || !preg_match('/^[0-9a-f]{24}$/', $jeton)) reply(404, ['ok' => false]);

$admin = (current_user()['role'] ?? '') === 'admin';
$robot = (bool) preg_match('/bot|crawl|spider|slurp|headless|lighthouse|preview|scanner/i', (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''));
$r = crm_maq_ouvrir($jeton, !$admin && !$robot);
if (!$r) reply(404, ['ok' => false]);

$corps = json_encode(['ok' => true, 'dossier' => $r['maquette']['dossier'], 'contenu' => json_decode($r['maquette']['contenu'], true)],
  JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
http_response_code(200);
header('Cache-Control: no-store');   // remplace l'en-tête de la session (cache_limiter) s'il y en a eu un
header('Content-Length: ' . strlen($corps));
echo $corps;
if ($r['premiere']) {
  // La page n'attend pas l'e-mail d'alerte : la réponse part d'abord
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
  elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
  crm_maq_alerte($r['maquette']);
}

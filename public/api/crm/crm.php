<?php
// CRM de l'administration (compte administrateur uniquement) : entreprises, contacts, historique, affaires, tâches,
// devis, factures, automatisations. Contrat complet : docs/crm-admin.md.
//
// Appel : /api/crm/crm.php?p=/entreprises/12   méthodes GET, POST, PUT, DELETE, corps JSON.
// Toute requête qui modifie (POST, PUT, DELETE) doit porter l'en-tête X-Requested-With: axion.

require __DIR__ . '/_crm.php';
require __DIR__ . '/_crm_schema.php';

$admin = require_admin();
$methode = $_SERVER['REQUEST_METHOD'];
if (!in_array($methode, ['GET', 'POST', 'PUT', 'DELETE'], true)) reply(405, ['ok' => false, 'error' => 'method']);
if ($methode !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'axion') reply(403, ['ok' => false, 'error' => 'origin']);

/** Erreur lisible par l'interface : message en français et champs à corriger. */
function crm_erreur(int $statut, string $message, array $champs = []): void {
  // File d'envoi (_crm_envoi_file.php) : le refus est rattrapé par crm_br_essayer() au lieu de terminer la requête
  if (!empty($GLOBALS['crm_erreur_lever'])) throw new CrmRefus($statut, $message, $champs);
  reply($statut, ['ok' => false, 'error' => $statut === 422 ? 'validation' : 'crm', 'message' => $message, 'fields' => (object) $champs]);
}

$CRM_ROUTES = [];
/** Déclare une route : crm_route('GET', '/entreprises/:id', fn(array $params, array $query, array $corps) => [...]). */
function crm_route(string $methode, string $chemin, callable $fn): void {
  global $CRM_ROUTES;
  $noms = [];
  $motif = '#^' . preg_replace_callback('#:(\w+)#', function ($m) use (&$noms) { $noms[] = $m[1]; return '([^/]+)'; }, $chemin) . '$#';
  $CRM_ROUTES[] = [$methode, $motif, $noms, $fn];
}

require __DIR__ . '/_crm_relation.php';
require __DIR__ . '/_crm_ventes.php';
require __DIR__ . '/_crm_auto.php';
require __DIR__ . '/_crm_emails.php';
require __DIR__ . '/_crm_reponses.php';

$chemin = '/' . trim((string) ($_GET['p'] ?? ''), '/');
$query = $_GET; unset($query['p']);
$corps = $methode === 'GET' ? [] : input();
foreach ($CRM_ROUTES as [$m, $motif, $noms, $fn]) {
  if ($m !== $methode || !preg_match($motif, $chemin, $res)) continue;
  $params = [];
  foreach ($noms as $i => $nom) $params[$nom] = rawurldecode($res[$i + 1]);
  $resultat = $fn($params, $query, $corps);
  reply(200, $resultat ?? ['ok' => true]);
}
reply(404, ['ok' => false, 'error' => 'introuvable']);

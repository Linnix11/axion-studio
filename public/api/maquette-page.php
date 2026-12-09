<?php
// Page d'une maquette personnalisée, à une adresse propre : https://axionstudio.fr/maquette/<jeton>/
// (règle de réécriture dans public/.htaccess). Le prospect ne voit jamais le nom de la démo d'origine (ni dans l'adresse, ni dans
// l'onglet) : on sert ici la page index.html de la démo de sa maquette, avec des adresses de fichiers absolues, son titre de page
// déjà en place, et le jeton dans une balise <meta> que lit _lib/perso.js. Le contenu (nom, prestations…) est rempli ensuite par
// perso.js via /api/maquette.php, qui compte les ouvertures. Rien n'est compté ici.
// Jeton inconnu ou mal formé : page 404 du site.

require __DIR__ . '/crm/_crm.php';
require __DIR__ . '/crm/_crm_schema.php';
require __DIR__ . '/crm/_crm_maquettes.php';

function maq_page_404(): void {
  http_response_code(404);
  header('Content-Type: text/html; charset=utf-8');
  $p = dirname(__DIR__) . '/404.html';
  echo is_file($p) ? file_get_contents($p) : 'Page introuvable';
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'HEAD') maq_page_404();
if (hit_limit('maquette_page_' . client_ip(), CRM_MAQ_LIMITE, 3600)) { http_response_code(429); header('Content-Type: text/plain; charset=utf-8'); echo 'Trop de demandes, réessayez dans un moment.'; exit; }
$jeton = $_GET['t'] ?? '';
if (!is_string($jeton) || !preg_match('/^[0-9a-f]{24}$/', $jeton)) maq_page_404();
$m = crm_maq_un('SELECT dossier, contenu FROM crm_maquettes WHERE jeton = ?', [$jeton]);
if (!$m || !isset(crm_maq_demos()[$m['dossier']])) maq_page_404();

$dossier = $m['dossier'];
$html = (string) file_get_contents(dirname(__DIR__) . "/demos/$dossier/index.html");
$base = "/demos/$dossier/";

// Adresses relatives des fichiers (style.css, main.js, img-1.webp, ../_lib/…) → absolues ; les ancres (#devis), les adresses
// absolues, tel:, mailto: et data: ne bougent pas.
$html = preg_replace_callback('~\b(src|href|srcset|poster)="([^"]*)"~i', function ($x) use ($base) {
  $attr = $x[1]; $val = $x[2];
  $abs = function (string $u) use ($base): string {
    $u = trim($u);
    if ($u === '' || preg_match('~^(#|/|[a-z][a-z0-9+.-]*:)~i', $u)) return $u;
    if (str_starts_with($u, '../')) return '/demos/' . substr($u, 3);
    return $base . preg_replace('~^\./~', '', $u);
  };
  if (strtolower($attr) === 'srcset') {
    $val = implode(', ', array_map(function ($part) use ($abs) {
      $bits = preg_split('/\s+/', trim($part), 2);
      return $abs($bits[0]) . (isset($bits[1]) ? ' ' . $bits[1] : '');
    }, explode(',', $val)));
    return "$attr=\"$val\"";
  }
  return $attr . '="' . $abs($val) . '"';
}, $html);

// Titre de l'onglet déjà personnalisé (pas d'éclair du nom de la démo), jeton pour perso.js, jamais indexée
$c = json_decode((string) $m['contenu'], true);
$titre = is_array($c) && is_string($c['titre_page'] ?? null) ? $c['titre_page'] : 'Maquette de site · Axion Studio';
$html = preg_replace_callback('~<title\b([^>]*)>.*?</title>~is', fn($x) => '<title' . $x[1] . '>' . htmlspecialchars($titre, ENT_QUOTES, 'UTF-8') . '</title>', $html, 1);
$meta = '<meta name="axion-maquette" content="' . $jeton . '">';
$html = preg_replace('~<head([^>]*)>~i', '<head$1>' . "\n  " . $meta, $html, 1);
// Description et aperçus de partage (messagerie, réseaux) : ceux de la maquette, jamais ceux de l'entreprise fictive
$desc = is_array($c) && is_string($c['hero']['texte'] ?? null) ? $c['hero']['texte'] : $titre;
$html = preg_replace('~<meta\s+(?:name|property)="(?:og:|twitter:)[^"]*"[^>]*>\s*~i', '', $html);
$html = preg_replace('~<meta\s+name="description"[^>]*>~i', '<meta name="description" content="' . htmlspecialchars($desc, ENT_QUOTES, 'UTF-8') . '">', $html, 1);
// Les liens « og:url » / « canonical » de la démo ne doivent pas pointer vers elle depuis la maquette
$html = preg_replace('~\s*<link[^>]+rel="canonical"[^>]*>~i', '', $html);

http_response_code(200);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
if ($_SERVER['REQUEST_METHOD'] === 'HEAD') exit;
echo $html;

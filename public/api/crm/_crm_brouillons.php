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

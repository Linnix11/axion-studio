<?php
// Onglet « E-mails » de l'administration : e-mails de prospection prêts, relus puis envoyés par l'API Mail de Hostinger.
// Fonctions : _crm_brouillons.php ; envoi des e-mails cochés, espacé : _crm_envoi_file.php (routes /envoi-file). Contrat : docs/crm-admin.md.
require_once __DIR__ . '/_crm_brouillons.php';
require_once __DIR__ . '/_crm_envoi_file.php';

crm_route('GET', '/emails-prospection', fn($p, $q, $corps) => crm_br_liste());
crm_route('POST', '/emails-prospection/:id/envoyer', fn($p, $q, $corps) => crm_br_envoyer((int) $p['id'], $corps));

<?php
// Onglet « E-mails » de l'administration : e-mails de prospection prêts, relus puis envoyés par l'API Mail de Hostinger.
// Fonctions : _crm_brouillons.php. Contrat : docs/crm-admin.md.
require_once __DIR__ . '/_crm_brouillons.php';

crm_route('GET', '/emails-prospection', fn($p, $q, $corps) => crm_br_liste());
crm_route('POST', '/emails-prospection/:id/envoyer', fn($p, $q, $corps) => crm_br_envoyer((int) $p['id'], $corps));

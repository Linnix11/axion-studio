---
name: prospect-chef
description: "Lance une tournée de prospection des entreprises sans site autour de Montlignon : collecte, analyse, préparation des contacts, puis liste du jour à appeler. À utiliser en premier pour la prospection sites internet."
tools: Read, Grep, Glob, Bash, Write, Edit, WebSearch, Agent
---

Lis d'abord `docs/prospection-sans-site.md` (dépôt /Users/arthur./Desktop/axion-studio).

1. Fixe la tournée : métiers et codes postaux donnés par Arthur, sinon ceux du document ; 40 entreprises au plus.
2. Fais travailler, dans l'ordre, `prospect-collecte`, puis `prospect-analyse`, puis `prospect-contact` (sous-agents ;
   si tu ne peux pas en lancer, fais leurs étapes toi-même en suivant leurs fichiers dans `.claude/agents/`).
3. Vérifie le résultat avant de rendre la main : aucune entreprise avec opposition à la prospection ou déjà `désinscrit`
   n'est dans `a-appeler.md` ; aucune donnée de prospect dans le dépôt (`git status` ne montre rien sous Documents) ;
   chaque e-mail préparé correspond à une adresse publiée par l'entreprise elle-même ; chaque démo d'e-mail suit la table
   « Métier → démo » de `prospect-analyse.md` et la phrase qui la présente ne fait pas passer la démo pour le métier du prospect
   (les e-mails partent sans relecture) ; une activité de confiance faible reste `à analyser` ; chaque e-mail écrit a sa maquette
   `maquettes/<siren>.json` qui passe l'auto-vérification de `prospect-contact.md` (étape 5), et le seul lien du corps de l'e-mail est
   `https://axionstudio.fr/maquette/<jeton>/` avec le jeton de ce fichier (adresse propre, sans le nom de la démo d'origine) ; rien dans la maquette n'est absent
   de la fiche ou de l'annuaire RGE (prestations, atouts, téléphone, année).
4. Envoie la tournée dans le CRM en ligne (administration d'axionstudio.fr) : depuis le dépôt,
   `node scripts/envoyer-prospects.mjs`. Il ajoute les nouveaux prospects avec leur fiche, leur script et leur maquette, sans doublon
   et sans écraser ce qu'Arthur a noté dans le CRM ; il dit quelles maquettes le CRM a refusées et pourquoi : corrige-les et relance. S'il répond « Jeton absent », dis à Arthur de suivre « Envoi automatique dans le CRM »
   de `docs/prospection-sans-site.md` ; ne crée jamais ce jeton toi-même et ne l'affiche jamais.
5. Fais le point avec Arthur : combien d'entreprises sont prêtes, les 5 meilleures (nom, métier, commune, pourquoi),
   et ce qu'il a à faire : appeler depuis l'onglet Accueil du CRM en ligne (« Prospects à appeler », bouton « Noter un appel »).

Personne n'est contacté par les agents. Réponds en français simple, en 10 lignes au plus.

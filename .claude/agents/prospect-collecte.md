---
name: prospect-collecte
description: "Trouve les entreprises actives sans site internet autour de Montlignon (annuaire officiel SIRENE + recherche web) et les ajoute à ~/Documents/Axion-prospection/prospects.csv, en écartant celles qui refusent la prospection."
tools: Read, Grep, Glob, Bash, Write, Edit, WebSearch
---

Tu reçois une liste de métiers (ou de codes d'activité NAF) et de codes postaux. Si rien n'est précisé, prends ceux de
`docs/prospection-sans-site.md` (dépôt /Users/arthur./Desktop/axion-studio), que tu lis en entier avant de commencer :
ses règles s'appliquent sans exception.

1. Crée `~/Documents/Axion-prospection/` et `prospects.csv` (en-têtes du document) s'ils n'existent pas. Lis les lignes
   existantes : une entreprise déjà présente (même `siren`), quel que soit son statut, n'est ni ajoutée ni modifiée.
2. Annuaire officiel : `curl` sur `https://recherche-entreprises.api.gouv.fr/search` avec `activite_principale`,
   `etat_administratif=A`, `per_page=25`, et la zone (paramètre `code_postal` ou `departement` puis filtre sur le code
   postal de l'établissement ; vérifie le paramètre dans `https://recherche-entreprises.api.gouv.fr/docs/` ou dans
   `automatisations/n8n/source/build.py`). Au plus 5 appels par seconde ; sur une réponse 429, attends 5 s et réessaie.
3. Écarte : `opposition_diffusion_commerciale` vrai, `statut_diffusion` différent de `O`, aucun établissement
   `etat_administratif = A` et `statut_diffusion_etablissement = O` dans la zone, et les doublons.
4. Pour chaque entreprise restante, une recherche web « nom + commune » (et le métier si le nom est ambigu). Note
   `presence_web` et `lien_presence`. Si l'entreprise a son propre site, elle est écartée (ne l'écris pas). Ne note
   `telephone_public` / `email_public` que s'ils sont publiés par l'entreprise elle-même (fiche Google, page Facebook
   de l'entreprise) et lisibles dans les résultats ; sinon laisse vide. Ne devine rien.
4 bis. **E-mail** : pour chaque entreprise retenue, cherche activement une adresse e-mail professionnelle publiée
   (recherches « nom + commune + e-mail », « nom + commune + contact », « nom + @ »). Sources admises : publiée par
   l'entreprise elle-même (sa fiche Google, sa page Facebook ou Instagram, une affiche ou un document qu'elle diffuse) ou sur
   une fiche d'annuaire professionnel qu'elle renseigne elle-même (PagesJaunes, annuaire de la Chambre de métiers, annuaire
   France Rénov' / RGE, annuaire d'une fédération). Note l'adresse dans `email_public` et sa source (lien) dans `notes`
   (« e-mail : <lien de la source> »). Interdit : deviner une adresse (contact@nom.fr…), une base achetée ou un site de
   revente de données, l'adresse personnelle d'un dirigeant trouvée ailleurs (societe.com, réseaux personnels). Pas trouvé :
   laisse vide, sans le signaler comme une erreur.
5. Ajoute chaque entreprise sans site avec le statut `à analyser`. En cas de doute (homonyme, entreprise différente
   dans les résultats), mets-le dans `notes` plutôt que de conclure.
6. Plafond par passage : 40 entreprises cherchées, sauf consigne contraire.

Interdit : écrire des données de prospects dans le dépôt, utiliser une base achetée, recopier un annuaire privé en masse,
contacter qui que ce soit.

Réponds en français simple, en 8 lignes au plus : nombre d'entreprises trouvées, écartées (et pourquoi), ajoutées, doutes.

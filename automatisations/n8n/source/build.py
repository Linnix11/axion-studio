# Génère les workflows n8n 1, 2 et 4 (../axion-1-collecte-prospects.json, ../axion-2-envoi-emails.json, ../axion-4-reponses-emails.json).
# Usage : python3 automatisations/n8n/source/build.py [fichier.json …]  (sans argument : tous ; le 3 vient de build_suivi.py)   puis   for t in automatisations/n8n/source/*.test.cjs; do node $t; done
# Les nœuds Code reprennent tels quels extract.js et outils.js (testés à part) ; les pages métier viennent de src/data.js.
import json, re, subprocess, uuid
from pathlib import Path
ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[2]
NB=' '; FI=' '
extract = (ICI / 'extract.cjs').read_text()
fn = extract[extract.index('function chercherEmail'):extract.index('module.exports')].strip()
outils_src = (ICI / 'outils.cjs').read_text()
fn_outils = outils_src[outils_src.index('function reperer'):outils_src.index('module.exports')].strip()

def uid(): return str(uuid.uuid4())
def node(name, type_, ver, params, pos, **extra):
    # Pas d'accès fictif (id vide) : n8n les afficherait comme choisis et l'exécution échouerait
    # (« Found credential with no ID »). Sans accès, n8n signale la case et propose l'accès existant.
    extra.pop("credentials", None)
    n = {"parameters": params, "id": uid(), "name": name, "type": type_, "typeVersion": ver, "position": pos}
    n.update(extra); return n
def link(conns, a, b, out=0, kind="main", idx=0):
    lst = conns.setdefault(a, {}).setdefault(kind, [])
    while len(lst) <= out: lst.append([])
    lst[out].append({"node": b, "type": kind, "index": idx})
def cond(left, op, typ="string", right=None):
    c = {"id": uid(), "leftValue": left, "operator": {"type": typ, "operation": op}}
    if right is None: c["operator"]["singleValue"] = True; c["rightValue"] = ""
    else: c["rightValue"] = right
    return c
def conds(*cs): return {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose", "version": 2}, "conditions": list(cs), "combinator": "and"}
SHEET_DOC = {"__rl": True, "mode": "url", "value": "COLLER_ICI_L_ADRESSE_DE_VOTRE_GOOGLE_SHEET"}
SHEET_TAB = {"__rl": True, "mode": "id", "value": "gid=0"}   # premier onglet, quel que soit son nom
COLS = ["siren","nom","metier","activite","adresse","code_postal","ville","site","telephone","email","source_email","nom_google","statut","date_collecte","date_envoi","objet","message","outils","pistes"]
def schema(cols): return [{"id": c, "displayName": c, "required": False, "defaultMatch": False, "display": True, "type": "string", "canBeUsedToMatch": True} for c in cols]
def sheets_write(name, op, values, pos, match=None, **extra):
    # schema vide : n8n range les valeurs par nom de colonne et ne bloque plus si l'ordre des colonnes de la feuille
    # diffère (« Column names were updated after the node's setup ») ou si on en ajoute une.
    cols = {"mappingMode": "defineBelow", "value": values, "matchingColumns": match or [], "schema": [], "attemptToConvertTypes": False, "convertFieldsToString": True}
    return node(name, "n8n-nodes-base.googleSheets", 4.5, {"operation": op, "documentId": SHEET_DOC, "sheetName": SHEET_TAB, "columns": cols, "options": {}}, pos,
                credentials={"googleSheetsOAuth2Api": {"id": "", "name": "Google Sheets (à connecter)"}}, **extra)

# ───────────────────────── Workflow 1 : collecte ─────────────────────────
n, c = [], {}
n.append(node("Lancer la collecte", "n8n-nodes-base.manualTrigger", 1, {}, [0, 300]))
n.append(node("Critères de recherche", "n8n-nodes-base.set", 3.4, {"assignments": {"assignments": [
    {"id": uid(), "name": "metiers", "value": "43.22A = plombiers et chauffagistes\n43.21A = électriciens\n43.32A = menuisiers\n69.20Z = experts-comptables", "type": "string"},
    {"id": uid(), "name": "departements", "value": "95, 78", "type": "string"},
    {"id": uid(), "name": "pages", "value": 1, "type": "number"},
    {"id": uid(), "name": "max_entreprises", "value": 80, "type": "number"},
]}, "options": {}}, [220, 300], notes=f"À modifier avant chaque lancement{NB}:\n• metiers{NB}: une ligne par métier, « code d'activité = métier en mots » (43.22A plomberie, 43.21A électricité, 69.20Z comptables, 56.10A restaurants, 96.02A coiffure, 47.71Z vêtements…)\n• departements{NB}: séparés par des virgules (95, 78, 75…)\n• pages{NB}: 25 entreprises par page, pour chaque métier et chaque département\n• max_entreprises{NB}: plafond par lancement (limite le coût de Google Places)", notesInFlow=True))
n.append(node("Lire les prospects déjà connus", "n8n-nodes-base.googleSheets", 4.5, {"documentId": SHEET_DOC, "sheetName": SHEET_TAB, "options": {}}, [440, 300],
    credentials={"googleSheetsOAuth2Api": {"id": "", "name": "Google Sheets (à connecter)"}}, alwaysOutputData=True, executeOnce=True))
n.append(node("Pages à lire", "n8n-nodes-base.code", 2, {"jsCode":
"""// Une ligne par recherche : chaque métier × chaque département × chaque page (25 entreprises par page)
const c = $('Critères de recherche').first().json
const metiers = String(c.metiers || '').split('\\n').map(l => l.split('=')).filter(([naf]) => naf && naf.trim())
  .map(([naf, metier]) => ({ naf: naf.trim().toUpperCase(), metier: (metier || '').trim() }))
const departements = String(c.departements || '').split(/[,;\\s]+/).filter(Boolean)
const recherches = []
for (const m of metiers) for (const departement of departements) for (let page = 1; page <= (c.pages || 1); page++)
  recherches.push({ json: { ...m, departement, page } })
return recherches"""}, [660, 300]))
n.append(node("Chercher les entreprises (annuaire de l'État)", "n8n-nodes-base.httpRequest", 4.2, {
    "url": "https://recherche-entreprises.api.gouv.fr/search",
    "sendQuery": True, "queryParameters": {"parameters": [
        {"name": "activite_principale", "value": "={{ $json.naf }}"},
        {"name": "departement", "value": "={{ $json.departement }}"},
        {"name": "etat_administratif", "value": "A"},
        {"name": "per_page", "value": "25"},
        {"name": "page", "value": "={{ $json.page }}"}]},
    "options": {"batching": {"batch": {"batchSize": 1, "batchInterval": 400}}, "timeout": 20000}}, [880, 300],
    notes="API publique et gratuite de l'État (données SIRENE), sans clé. Limite : 7 appels par seconde.", notesInFlow=True))
n.append(node("Une ligne par entreprise", "n8n-nodes-base.splitOut", 1, {"fieldToSplitOut": "results", "options": {}}, [1100, 300]))
n.append(node("Garder les prospects utilisables", "n8n-nodes-base.code", 2, {"jsCode":
"""// Écarte : les entreprises qui refusent la prospection commerciale (droit d'opposition SIRENE),
// celles à diffusion restreinte, celles déjà dans la feuille, et les doublons.
// Déjà connues : toutes les lignes de la feuille, sauf celles que Google n'a jamais traitées (nom_google vide),
// qui sont retentées et mises à jour sur place.
const deja = new Set($('Lire les prospects déjà connus').all().map(i => i.json)
  .filter(r => r.siren && !(r.statut === 'sans e-mail' && !r.nom_google)).map(r => String(r.siren)))
const metierDe = Object.fromEntries($('Pages à lire').all().map(i => [i.json.naf, i.json.metier]))
const { max_entreprises } = $('Critères de recherche').first().json
const vus = new Set()
const prospects = []
for (const { json: e } of $input.all()) {
  if (e.opposition_diffusion_commerciale || e.statut_diffusion !== 'O') continue
  if (deja.has(e.siren) || vus.has(e.siren)) continue
  // établissement ouvert dans le département, et diffusible (un entrepreneur peut masquer son adresse : « [NON-DIFFUSIBLE] »)
  const etab = (e.matching_etablissements || []).find(x => x.etat_administratif === 'A' && (x.statut_diffusion_etablissement || 'O') === 'O')
  if (!etab || /NON-DIFFUSIBLE/.test(JSON.stringify(etab))) continue
  vus.add(e.siren)
  prospects.push({ json: {
    siren: e.siren,
    nom: etab.nom_commercial || (etab.liste_enseignes || [])[0] || e.nom_complet,
    metier: metierDe[e.activite_principale] || '',
    activite: e.activite_principale,
    adresse: etab.adresse,
    code_postal: etab.code_postal,
    ville: etab.libelle_commune,
  } })
}
return prospects.slice(0, max_entreprises || 80)"""}, [1320, 300]))
n.append(node("Trouver le site et le téléphone (Google)", "n8n-nodes-base.httpRequest", 4.2, {
    "method": "POST", "url": "https://places.googleapis.com/v1/places:searchText",
    "authentication": "genericCredentialType", "genericAuthType": "httpHeaderAuth",
    "sendHeaders": True, "headerParameters": {"parameters": [{"name": "X-Goog-FieldMask", "value": "places.displayName,places.websiteUri,places.nationalPhoneNumber"}]},
    "sendBody": True, "specifyBody": "json",
    "jsonBody": "={{ JSON.stringify({ textQuery: $json.nom + ' ' + $json.ville, languageCode: 'fr', regionCode: 'FR', pageSize: 1 }) }}",
    "options": {"batching": {"batch": {"batchSize": 1, "batchInterval": 200}}, "timeout": 15000}}, [1540, 300],
    credentials={"httpHeaderAuth": {"id": "", "name": "Google Places (clé d'API)"}},
    notes="Google Places API (New). Payant au-delà du quota gratuit mensuel : environ 3 à 4 centimes par entreprise. Si Google refuse (clé, API non activée, facturation), la collecte s'arrête ici avec son message : rien n'est écrit.", notesInFlow=True))
n.append(node("Ajouter site et téléphone", "n8n-nodes-base.code", 2, {"mode": "runOnceForEachItem", "jsCode":
"""const lieu = ($json.places || [])[0] || {}
return { json: {
  ...$('Garder les prospects utilisables').item.json,
  site: lieu.websiteUri || '',
  telephone: lieu.nationalPhoneNumber || '',
  // à comparer au nom : Google peut renvoyer une autre entreprise ; rempli aussi quand Google n'a rien trouvé (pas retentée)
  nom_google: lieu.displayName?.text || '(pas trouvé sur Google)',
} }"""}, [1760, 300]))
n.append(node("Site trouvé ?", "n8n-nodes-base.if", 2.2, {"conditions": conds(cond("={{ $json.site }}", "notEmpty")), "options": {}}, [1980, 300]))
n.append(node("Lire la page d'accueil", "n8n-nodes-base.httpRequest", 4.2, {"url": "={{ $json.site }}",
    "options": {"batching": {"batch": {"batchSize": 1, "batchInterval": 500}}, "timeout": 10000,
                "response": {"response": {"responseFormat": "text", "outputPropertyName": "html"}}}}, [2200, 200], onError="continueRegularOutput"))
n.append(node("Repérer les outils du site", "n8n-nodes-base.code", 2, {"mode": "runOnceForEachItem", "jsCode":
fn_outils + """

const r = reperer($json.html)
return { json: { ...$('Ajouter site et téléphone').item.json, html: $json.html, outils: r.outils, pistes: r.pistes } }"""}, [2420, 200],
    notes="Outils visibles dans le code de la page d'accueil (site, rendez-vous, boutique, formulaire, chat, e-mailing) et 1 ou 2 pistes d'automatisation, reprises dans l'e-mail.", notesInFlow=True))
n.append(node("Chercher l'e-mail (accueil)", "n8n-nodes-base.code", 2, {"mode": "runOnceForEachItem", "jsCode":
fn + """

const { html, ...base } = $json
const r = chercherEmail(html, base.site)
return { json: { ...base, email: r.email, source_email: r.email ? base.site : '', lien_contact: r.lien_contact } }"""}, [2640, 200]))
n.append(node("Essayer la page contact ?", "n8n-nodes-base.if", 2.2, {"conditions": conds(cond("={{ $json.email }}", "empty"), cond("={{ $json.lien_contact }}", "notEmpty")), "options": {}}, [2860, 200]))
n.append(node("Lire la page contact", "n8n-nodes-base.httpRequest", 4.2, {"url": "={{ $json.lien_contact }}",
    "options": {"batching": {"batch": {"batchSize": 1, "batchInterval": 500}}, "timeout": 10000,
                "response": {"response": {"responseFormat": "text", "outputPropertyName": "html"}}}}, [3080, 100], onError="continueRegularOutput"))
n.append(node("Chercher l'e-mail (page contact)", "n8n-nodes-base.code", 2, {"mode": "runOnceForEachItem", "jsCode":
fn + """

const base = $('Chercher l\\'e-mail (accueil)').item.json
const r = chercherEmail($json.html, base.lien_contact)
return { json: { ...base, email: r.email, source_email: r.email ? base.lien_contact : '' } }"""}, [3300, 100]))
vals = {k: "={{ $json.%s ?? '' }}" % k for k in ["siren","nom","metier","activite","adresse","code_postal","ville","site","telephone","email","source_email","nom_google","outils","pistes"]}
vals.update({"statut": "={{ $json.email ? 'nouveau' : 'sans e-mail' }}", "date_collecte": "={{ $now.toFormat('yyyy-MM-dd') }}"})
n.append(sheets_write("Enregistrer dans la feuille", "appendOrUpdate", vals, [3520, 300], match=["siren"]))
for a, b in [("Lancer la collecte","Critères de recherche"),("Critères de recherche","Lire les prospects déjà connus"),("Lire les prospects déjà connus","Pages à lire"),
             ("Pages à lire","Chercher les entreprises (annuaire de l'État)"),("Chercher les entreprises (annuaire de l'État)","Une ligne par entreprise"),
             ("Une ligne par entreprise","Garder les prospects utilisables"),("Garder les prospects utilisables","Trouver le site et le téléphone (Google)"),
             ("Trouver le site et le téléphone (Google)","Ajouter site et téléphone"),("Ajouter site et téléphone","Site trouvé ?"),
             ("Lire la page d'accueil","Repérer les outils du site"),("Repérer les outils du site","Chercher l'e-mail (accueil)"),("Chercher l'e-mail (accueil)","Essayer la page contact ?"),
             ("Lire la page contact","Chercher l'e-mail (page contact)"),("Chercher l'e-mail (page contact)","Enregistrer dans la feuille")]:
    link(c, a, b)
link(c, "Site trouvé ?", "Lire la page d'accueil", 0); link(c, "Site trouvé ?", "Enregistrer dans la feuille", 1)
link(c, "Essayer la page contact ?", "Lire la page contact", 0); link(c, "Essayer la page contact ?", "Enregistrer dans la feuille", 1)
wf1 = {"name": "Axion – 1. Collecte de prospects", "nodes": n, "connections": c, "active": False, "settings": {"executionOrder": "v1"}, "pinData": {}}

# ───────────────────────── Workflow 2 : brouillons depuis le CRM ─────────────────────────
# Tout se passe sur le site (n8n.php, action « brouillons ») : il prend dans le CRM les prospects « à contacter » qui ont une
# adresse e-mail publiée et un e-mail rédigé par les agents, range chaque e-mail dans les Brouillons de arthur.champagne@axionstudio.fr
# (IMAP Hostinger, mot de passe crm_imap_password dans axion-config.php), puis le note dans le CRM
# (historique + tâche « Relire et envoyer »). n8n ne fait que lancer l'opération : ni module à installer, ni mot de passe.
CRM_URL = "https://axionstudio.fr/api/crm/n8n.php"
API_CRM = {"authentication": "genericCredentialType", "genericAuthType": "httpHeaderAuth"}   # accès « Espace client Axion (X-Axion-Token) »
n, c = [], {}
n.append(node("Chaque jour ouvré à 9 h 40", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "cronExpression", "expression": "40 9 * * 1-5"}]}}, [0, 200]))
n.append(node("Tester maintenant", "n8n-nodes-base.manualTrigger", 1, {}, [0, 400]))
n.append(node("Créer les brouillons (site Axion)", "n8n-nodes-base.httpRequest", 4.2, {
    "method": "POST", "url": CRM_URL, **API_CRM,
    "sendBody": True, "specifyBody": "json", "jsonBody": '{"action":"brouillons","limite":20}',
    "options": {"timeout": 120000}}, [260, 300],
    notes="Rien n'est envoyé : 20 e-mails au plus arrivent dans Brouillons de arthur.champagne@axionstudio.fr, les prospects les mieux notés d'abord. Réponse : crees, erreurs.", notesInFlow=True))
for a_, b_ in [("Chaque jour ouvré à 9 h 40","Créer les brouillons (site Axion)"),("Tester maintenant","Créer les brouillons (site Axion)")]:
    link(c, a_, b_)
wf2 = {"name": "Axion – 2. Brouillons des e-mails de prospection", "nodes": n, "connections": c, "active": False, "settings": {"executionOrder": "v1"}, "pinData": {}}

# ───────────────────────── Workflow 4 : e-mails de prospection (envoi espacé et réponses) ─────────────────────────
# Toutes les 2 minutes : un passage de la file d'envoi (n8n.php, action « envoi-file ») ; le site envoie AU PLUS un e-mail, et seulement
# un jour ouvré entre 9 h et 18 h, à l'écart réglé dans les Paramètres après le précédent, sous le plafond du jour (sinon il ne fait rien).
# Toutes les 15 minutes : le site lit lui-même la boîte de réception (API Mail de Hostinger, lecture seule) : « STOP » → fiche
# désinscrite, autre réponse → onglet Réponses de l'administration + tâche « Répondre à … ». n8n ne fait que lancer ces passages.
n, c = [], {}
n.append(node("Toutes les 2 minutes", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "minutes", "minutesInterval": 2}]}}, [0, 100]))
n.append(node("Toutes les 15 minutes", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "minutes", "minutesInterval": 15}]}}, [0, 300]))
n.append(node("Tester maintenant", "n8n-nodes-base.manualTrigger", 1, {}, [0, 500]))
n.append(node("Envoyer un e-mail de la file (site Axion)", "n8n-nodes-base.httpRequest", 4.2, {
    "method": "POST", "url": CRM_URL, **API_CRM,
    "sendBody": True, "specifyBody": "json", "jsonBody": '{"action":"envoi-file"}',
    "options": {"timeout": 60000}}, [300, 100],
    notes=f"Au plus UN e-mail par passage, en semaine de 9 h à 18 h, à l'écart réglé dans les Paramètres après le précédent, sous le plafond du jour. Réponse{NB}: etat, message, envoye.", notesInFlow=True))
n.append(node("Lire les réponses (site Axion)", "n8n-nodes-base.httpRequest", 4.2, {
    "method": "POST", "url": CRM_URL, **API_CRM,
    "sendBody": True, "specifyBody": "json", "jsonBody": '{"action":"reponses"}',
    "options": {"timeout": 180000}}, [300, 400],
    notes=f"Lecture seule : rien n'est supprimé, déplacé ni marqué comme lu dans la boîte. Réponse{NB}: lus, stop, reponses, ignores. Erreur 502 si la clé d'API Hostinger manque.", notesInFlow=True))
for a_, b_ in [("Toutes les 2 minutes","Envoyer un e-mail de la file (site Axion)"),("Toutes les 15 minutes","Lire les réponses (site Axion)"),
               ("Tester maintenant","Lire les réponses (site Axion)"),("Tester maintenant","Envoyer un e-mail de la file (site Axion)")]:
    link(c, a_, b_)
wf4 = {"name": "Axion 4 · E-mails (envoi espacé et réponses)", "nodes": n, "connections": c, "active": False, "settings": {"executionOrder": "v1"}, "pinData": {}}

import sys
TOUS = [("axion-1-collecte-prospects.json", wf1), ("axion-2-envoi-emails.json", wf2), ("axion-4-reponses-emails.json", wf4)]
for f, wf in [x for x in TOUS if not sys.argv[1:] or x[0] in sys.argv[1:]]:
    names = {x["name"] for x in wf["nodes"]}
    assert len(names) == len(wf["nodes"]), "noms en double"
    for a, outs in wf["connections"].items():
        assert a in names, a
        for kind, lst in outs.items():
            for l in lst:
                for t in l: assert t["node"] in names, t["node"]
    json.dump(wf, open(ICI.parent / f, "w"), ensure_ascii=False, indent=2)
    print(f, len(wf["nodes"]), "nœuds")

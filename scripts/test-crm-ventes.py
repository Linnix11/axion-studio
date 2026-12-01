"""Ventes et automatisations du CRM (crm.php : _crm_ventes.php, _crm_auto.php ; n8n.php action « moteur »).

Lance lui-même un serveur PHP de test (port 8097, base neuve dans un dossier temporaire) :
    python3 scripts/test-crm-ventes.py
Variable facultative : CRM_TEST_PORT (autre port si 8097 est pris).
"""
import datetime, signal, http.cookiejar, http.server, json, os, re, shutil, socket, sqlite3, subprocess, sys, tempfile, threading, time
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('CRM_TEST_PORT', '8097'))
B = f'http://127.0.0.1:{PORT}/api/crm'
TOK = 'test-token-0123456789abcdef0123456789abcdef'
T = tempfile.mkdtemp(prefix='crm-ventes-')
DB = os.path.join(T, 'crm.sqlite')
MAILS = os.path.join(T, 'mails.txt')
ADMIN = 'arthur.champagne@icloud.com'
ANNEE = datetime.date.today().year
ok = ko = 0


def check(name, cond, got=None):
    global ok, ko
    if cond:
        ok += 1; print('OK  ', name)
    else:
        ko += 1; print('FAIL', name, '->', json.dumps(got, ensure_ascii=False)[:600] if not isinstance(got, str) else got[:600])


# ---------- Récepteur de webhooks ----------
RECUS = []


class Recepteur(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        corps = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        RECUS.append((self.path, json.loads(corps or b'{}')))
        if self.path == '/redirection':
            self.send_response(302); self.send_header('Location', '/ok'); self.end_headers(); return
        if self.path == '/lent':
            time.sleep(12)
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers()
        self.wfile.write(b'{"ok":true}')

    def log_message(self, *a):
        pass


recepteur = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Recepteur)
threading.Thread(target=recepteur.serve_forever, daemon=True).start()
WH = f'http://127.0.0.1:{recepteur.server_address[1]}'

# ---------- Serveur PHP ----------
with socket.socket() as s:
    if s.connect_ex(('127.0.0.1', PORT)) == 0:
        sys.exit(f'Le port {PORT} est déjà pris : relancez avec CRM_TEST_PORT=<autre port>.')
env = dict(os.environ, CRM_DB=DB, CRM_MAIL_LOG=MAILS, CRM_N8N_TOKEN=TOK, PHP_CLI_SERVER_WORKERS='4', TMPDIR=T)
env.pop('CRM_SMTP_PASSWORD', None)
serveur = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', 'public'], cwd=RACINE, env=env,
                           stdout=subprocess.DEVNULL, stderr=open(os.path.join(T, 'php.log'), 'w'), start_new_session=True)
for _ in range(50):
    with socket.socket() as s:
        if s.connect_ex(('127.0.0.1', PORT)) == 0:
            break
    time.sleep(0.1)


class Client:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def brut(self, url, data=None, methode=None, headers=None):
        h = {'Content-Type': 'application/json'}
        h.update(headers or {})
        body = json.dumps(data).encode() if data is not None else None
        r = urllib.request.Request(url, data=body, headers=h, method=methode or ('POST' if body else 'GET'))
        try:
            with self.op.open(r, timeout=60) as resp:
                txt = resp.read()
                try:
                    return resp.status, json.loads(txt or b'{}')
                except ValueError:
                    return resp.status, {'brut': txt.decode(errors='replace')}
        except urllib.error.HTTPError as e:
            txt = e.read()
            try:
                return e.code, json.loads(txt or b'{}')
            except ValueError:
                return e.code, {'brut': txt.decode(errors='replace')}

    def crm(self, methode, chemin, data=None):
        h = {} if methode == 'GET' else {'X-Requested-With': 'axion'}
        chemin, _, qs = chemin.partition('?')
        url = f'{B}/crm.php?p={urllib.parse.quote(chemin, safe="/")}' + (f'&{urllib.parse.quote(qs, safe="=&")}' if qs else '')
        return self.brut(url, data if methode != 'GET' else None, methode, h)

    def get(self, c): return self.crm('GET', c)
    def post(self, c, d=None): return self.crm('POST', c, d if d is not None else {})
    def put(self, c, d): return self.crm('PUT', c, d)
    def delete(self, c): return self.crm('DELETE', c, {})


def sql(requete, params=()):
    con = sqlite3.connect(DB, timeout=10)
    try:
        cur = con.execute(requete, params)
        lignes = cur.fetchall()
        con.commit()
        return lignes, cur.lastrowid
    finally:
        con.close()


def moteur():
    return Client().brut(f'{B}/n8n.php', {'action': 'moteur'}, headers={'X-Axion-Token': TOK})


def taches(motif):
    return sql("SELECT titre, origine FROM crm_taches WHERE titre LIKE ?", (motif,))[0]


try:
    # ---------- Connexion administrateur (lien reçu par e-mail) ----------
    admin = Client()
    admin.brut(f'{B}/auth.php', {'action': 'oubli', 'email': ADMIN}, headers={'X-Requested-With': 'axion'})
    lien = re.findall(r'lien=([a-f0-9]{64})', open(MAILS, encoding='utf-8').read())[-1]
    s, r = admin.brut(f'{B}/auth.php', {'action': 'activer', 'lien': lien, 'password': 'motdepasse-admin-1'}, headers={'X-Requested-With': 'axion'})
    check('connexion administrateur', r.get('user', {}).get('role') == 'admin', r)
    s, r = Client().get('/parametres'); check('CRM sans session = 401', s == 401, r)
    s, r = admin.crm('POST', '/devis', None); check('écriture sans en-tête refusée', s in (403, 422), r)

    # ---------- Paramètres ----------
    s, p = admin.get('/parametres')
    check('paramètres par défaut', p.get('nom_entreprise') == 'Axion Studio' and p.get('forme_juridique') == 'EI'
          and p.get('dirigeant') == 'Arthur Champagne-Forterre' and p.get('delai_paiement_jours') == '30'
          and p.get('email_alertes') == 'contact@axionstudio.fr' and p.get('resume_quotidien') == 'oui' and p.get('siret') == '', p)
    check('mentions par défaut (TVA, escompte)', '293 B' in p.get('mention_tva', '') and 'escompte' in p.get('escompte', '').lower(), p)
    sql("INSERT INTO crm_parametres (cle, valeur) VALUES ('_secret', 'x')")
    s, p = admin.get('/parametres'); check('clés internes jamais renvoyées', not any(k.startswith('_') for k in p), list(p))
    s, r = admin.put('/parametres', {'siret': '123', 'delai_paiement_jours': 61, 'resume_quotidien': 'peut-être', 'webhook_n8n': 'ftp://x', 'email_alertes': 'pas-un-mail'})
    check('paramètres incorrects refusés', s == 422 and {'siret', 'delai_paiement_jours', 'resume_quotidien', 'webhook_n8n', 'email_alertes'} <= set(r.get('fields', {})), r)

    # ---------- Données de départ ----------
    _, E1 = sql("INSERT INTO crm_entreprises (nom, adresse, code_postal, commune, statut_prospection) VALUES ('Garage Dupont', '3 rue des Lilas', '95130', 'Franconville', 'intéressé')")
    _, A1 = sql("INSERT INTO crm_affaires (entreprise_id, titre, etape, montant, offre) VALUES (?, 'Automatisation des devis', 'audit fait', 1500, 'Projet sur mesure')", (E1,))
    _, E2 = sql("INSERT INTO crm_entreprises (nom) VALUES ('Sans Adresse SARL')")

    # ---------- Devis ----------
    s, d = admin.post('/devis', {'entreprise_id': E1, 'affaire_id': A1})
    check('devis repris de l’affaire', d.get('statut') == 'brouillon' and d.get('total') == 1500 and d['lignes'][0]['designation'] == 'Projet sur mesure', d)
    D1 = d['id']
    s, r = admin.post('/devis', {'entreprise_id': E1, 'lignes': [{'designation': '', 'quantite': 0, 'prix_unitaire': -1}]})
    check('lignes incorrectes refusées', s == 422 and len(r.get('fields', {})) == 3, r)
    s, d = admin.put(f'/devis/{D1}', {'lignes': [{'designation': 'Audit', 'quantite': 1, 'prix_unitaire': 500}, {'designation': 'Automatisation', 'quantite': 2, 'prix_unitaire': 750.5}], 'acompte_pct': 30})
    check('devis modifié (total 2001)', d.get('total') == 2001, d)
    s, d = admin.post(f'/devis/{D1}/accepter'); check('accepter un brouillon refusé', s == 409, d)
    s, d = admin.post(f'/devis/{D1}/envoyer')
    check('envoi : numéro DE-AAAA-0001', d.get('numero') == f'DE-{ANNEE}-0001' and d.get('statut') == 'envoyé' and d.get('envoye_le'), d)
    check('affaire en « devis envoyé »', sql('SELECT etape FROM crm_affaires WHERE id = ?', (A1,))[0][0][0] == 'devis envoyé')
    s, r = admin.put(f'/devis/{D1}', {'notes': 'x'}); check('devis envoyé non modifiable', s == 409, r)
    s, r = admin.delete(f'/devis/{D1}'); check('devis envoyé non supprimable', s == 409, r)
    s, d = admin.post(f'/devis/{D1}/accepter')
    fa = d.get('facture_acompte') or {}
    check('acceptation : acompte 30 % en brouillon', d.get('statut') == 'accepté' and fa.get('nature') == 'acompte' and fa.get('statut') == 'brouillon' and fa.get('total') == 600.3, d)
    check('entreprise devenue cliente, affaire gagnée',
          sql('SELECT type FROM crm_entreprises WHERE id = ?', (E1,))[0][0][0] == 'client' and sql('SELECT etape FROM crm_affaires WHERE id = ?', (A1,))[0][0][0] == 'gagné')
    s, r = admin.post(f'/devis/{D1}/accepter'); check('double acceptation refusée', s == 409, r)
    s, d2 = admin.post('/devis', {'entreprise_id': E1, 'lignes': [{'designation': 'Site', 'quantite': 1, 'prix_unitaire': 900}]})
    s, d2 = admin.post(f'/devis/{d2["id"]}/envoyer'); check('second devis : DE-AAAA-0002', d2.get('numero') == f'DE-{ANNEE}-0002', d2)
    D2 = d2['id']
    s, d3 = admin.post('/devis', {'entreprise_id': E2, 'lignes': [{'designation': 'Conseil', 'quantite': 1, 'prix_unitaire': 100}]})
    admin.post(f'/devis/{d3["id"]}/envoyer')
    s, d3 = admin.post(f'/devis/{d3["id"]}/refuser', {'raison': 'Trop cher'}); check('refus noté', d3.get('statut') == 'refusé' and 'Trop cher' in d3.get('notes', ''), d3)
    s, r = admin.post('/devis', {'entreprise_id': E1})
    s, r2 = admin.delete(f'/devis/{r["id"]}'); check('brouillon supprimé', r2.get('ok'), r2)
    s, r = admin.get('/devis?statut=envoyé'); check('liste filtrée par statut', [x['id'] for x in r] == [D2], r)

    # ---------- Factures ----------
    FA = fa['id']
    s, r = admin.post(f'/factures/{FA}/emettre')
    check('émission refusée sans SIRET', s == 422 and 'siret' in r.get('fields', {}) and 'SIRET' in r.get('message', ''), r)
    check('pas de numéro consommé', sql('SELECT COUNT(*) FROM crm_factures WHERE numero IS NOT NULL')[0][0][0] == 0)
    s, p = admin.put('/parametres', {'siret': '123 456 789 00012', 'delai_paiement_jours': '15'})
    check('SIRET enregistré (espaces retirés)', p.get('siret') == '12345678900012' and p.get('delai_paiement_jours') == '15', p)
    s, f = admin.put(f'/factures/{FA}', {'date_prestation': 'Novembre 2026', 'notes': 'Merci'})
    check('brouillon : date de prestation', f.get('date_prestation') == 'Novembre 2026', f)
    s, f = admin.post(f'/factures/{FA}/emettre')
    aujourd = datetime.date.today()
    check('émission : FA-AAAA-0001', f.get('numero') == f'FA-{ANNEE}-0001' and f.get('statut') == 'émise', f)
    check('échéance = date + 15 jours', f.get('echeance') == (datetime.date.fromisoformat(f['date']) + datetime.timedelta(days=15)).isoformat(), f)
    fige = json.loads(f.get('instantane') or '{}')
    check('copie figée : émetteur (EI, SIRET, escompte) et client', fige.get('emetteur', {}).get('forme_juridique') == 'EI'
          and fige['emetteur'].get('siret') == '12345678900012' and 'escompte' in fige['emetteur']
          and fige.get('client', {}).get('adresse') == '3 rue des Lilas' and not any(k.startswith('_') for k in fige['emetteur']), fige)
    admin.put('/parametres', {'nom_entreprise': 'Axion Studio Bis', 'adresse': '1 rue Neuve, 75001 Paris'})
    sql("UPDATE crm_entreprises SET adresse = '99 avenue Autre' WHERE id = ?", (E1,))
    s, f = admin.get(f'/factures/{FA}')
    check('facture émise : émetteur et client figés', f.get('parametres', {}).get('nom_entreprise') == 'Axion Studio'
          and f.get('entreprise', {}).get('adresse') == '3 rue des Lilas' and f.get('fige') is True, {'p': f.get('parametres'), 'e': f.get('entreprise')})
    s, r = admin.put(f'/factures/{FA}', {'notes': 'modif'}); check('facture émise non modifiable', s == 409, r)
    s, r = admin.delete(f'/factures/{FA}'); check('facture émise jamais supprimée', s == 409 and 'avoir' in r.get('message', ''), r)
    admin.put('/parametres', {'nom_entreprise': 'Axion Studio', 'adresse': '5 allée des Pommiers, 95680 Montlignon'})

    s, r = admin.post('/factures', {'entreprise_id': E2, 'lignes': [{'designation': 'Conseil', 'quantite': 1, 'prix_unitaire': 100}]})
    s, r = admin.post(f'/factures/{r["id"]}/emettre'); check('émission refusée sans adresse du client', s == 422 and 'client_adresse' in r.get('fields', {}), r)
    s, r = admin.post('/factures', {'entreprise_id': E1, 'nature': 'solde'}); check('solde sans devis refusé', s == 422 and 'devis_id' in r.get('fields', {}), r)
    s, r = admin.post('/factures', {'entreprise_id': E1, 'nature': 'avoir'}); check('avoir direct refusé', s == 422, r)

    s, so = admin.post('/factures', {'entreprise_id': E1, 'devis_id': D1, 'nature': 'solde'})
    check('solde : acompte émis déduit', so.get('total') == 1400.7 and any('FA-' in l['designation'] and l['prix_unitaire'] == -600.3 for l in so.get('lignes', [])), so)
    s, so = admin.post(f'/factures/{so["id"]}/emettre'); check('solde : FA-AAAA-0002', so.get('numero') == f'FA-{ANNEE}-0002', so)

    demain = (aujourd + datetime.timedelta(days=2)).isoformat()
    s, r = admin.post(f'/factures/{FA}/payer', {'date': demain}); check('paiement dans le futur refusé', s == 422, r)
    s, r = admin.post(f'/factures/{FA}/payer', {'date': aujourd.isoformat()}); check('acompte payé', r.get('statut') == 'payée' and r.get('payee_le') == aujourd.isoformat(), r)
    s, r = admin.post(f'/factures/{FA}/payer', {}); check('double paiement refusé', s == 409, r)

    s, av = admin.post(f'/factures/{so["id"]}/avoir')
    check('avoir préparé (montants négatifs)', av.get('nature') == 'avoir' and av.get('statut') == 'brouillon' and av.get('total') == -1400.7
          and av.get('notes', '').startswith(f'Avoir sur la facture FA-{ANNEE}-0002'), av)
    s, av2 = admin.post(f'/factures/{so["id"]}/avoir'); check('un seul avoir en préparation', av2.get('id') == av['id'], av2)
    s, av = admin.put(f'/factures/{av["id"]}', {'notes': 'Erreur de montant'})
    check('avoir : référence gardée', av.get('notes', '').startswith(f'Avoir sur la facture FA-{ANNEE}-0002') and 'Erreur de montant' in av['notes'], av)
    s, av = admin.post(f'/factures/{av["id"]}/emettre'); check('avoir émis : FA-AAAA-0003', av.get('numero') == f'FA-{ANNEE}-0003' and av.get('total') == -1400.7, av)
    s, r = admin.get(f'/factures/{so["id"]}'); check('facture d’origine annulée par l’avoir total', r.get('statut') == 'annulée' and len(r.get('avoirs', [])) == 1, r)
    s, r = admin.get(f'/factures/{av["id"]}'); check('avoir : facture d’origine liée', (r.get('facture_origine') or {}).get('numero') == f'FA-{ANNEE}-0002', r)
    s, r = admin.post(f'/factures/{av["id"]}/avoir'); check('pas d’avoir sur un avoir', s == 409, r)

    # Deux émissions (et plus) simultanées : numéros distincts, sans trou
    ids = []
    for i in range(6):
        s, r = admin.post('/factures', {'entreprise_id': E1, 'lignes': [{'designation': f'Prestation {i}', 'quantite': 1, 'prix_unitaire': 100 + i}]})
        ids.append(r['id'])
    with ThreadPoolExecutor(6) as ex:
        res = list(ex.map(lambda i: admin.post(f'/factures/{i}/emettre'), ids))
    nums = sorted(r.get('numero') or '' for _, r in res)
    check('émissions simultanées : toutes réussies', all(s == 200 for s, _ in res), [r for _, r in res])
    check('émissions simultanées : FA-0004 à FA-0009', nums == [f'FA-{ANNEE}-{n:04d}' for n in range(4, 10)], nums)
    tous = sorted(int(n[0][8:]) for n in sql('SELECT numero FROM crm_factures WHERE numero IS NOT NULL')[0])
    check('numérotation continue, sans trou ni doublon', tous == list(range(1, len(tous) + 1)), tous)
    s, r = admin.get('/factures?statut=émise'); check('liste des factures émises', len(r) == 7 and all('en_retard' in x for x in r), len(r))

    # ---------- Automatisations : règles par défaut et catalogue ----------
    s, regles = admin.get('/automatisations')
    decl = sorted(x['declencheur'] for x in regles)
    check('6 règles par défaut', decl == sorted(['devis_sans_reponse', 'facture_echue', 'prospect_statut_depuis', 'affaire_etape_depuis', 'client_automatisation_en_erreur', 'quotidien']), decl)
    R = {x['declencheur']: x for x in regles}
    check('résumé quotidien par e-mail à 8 h', R['quotidien']['action'] == 'email' and R['quotidien']['parametres'].get('heure') == '08:00', R['quotidien'])
    s, m = admin.get('/automatisations/modeles')
    check('catalogue : 8 déclencheurs, 4 actions', len(m.get('declencheurs', [])) == 8 and sorted(a['code'] for a in m.get('actions', [])) == ['changer_etape', 'creer_tache', 'email', 'webhook'], m)
    s, r = admin.post('/automatisations', {'nom': 'X', 'declencheur': 'inconnu', 'action': 'webhook', 'action_parametres': {'url': 'ftp://exemple.fr'}})
    check('règle incorrecte refusée (déclencheur, webhook ftp)', s == 422 and 'declencheur' in r.get('fields', {}) and 'action_parametres.url' in r.get('fields', {}), r)

    # Moteur via n8n : jeton obligatoire
    s, r = Client().brut(f'{B}/n8n.php', {'action': 'moteur'}); check('moteur n8n sans jeton = 401', s == 401, r)
    s, r = Client().brut(f'{B}/n8n.php', {'action': 'moteur'}, headers={'X-Axion-Token': 'faux'}); check('moteur n8n mauvais jeton = 401', s == 401, r)

    # Mise en place des cas
    sql("UPDATE crm_entreprises SET cree_le = datetime('now','localtime','-10 days')")
    sql("UPDATE crm_devis SET envoye_le = datetime('now','localtime','-8 days') WHERE id = ?", (D2,))
    sql("UPDATE crm_factures SET echeance = date('now','localtime','-3 days') WHERE id = ?", (ids[0],))
    NUM_ECHUE = sql('SELECT numero FROM crm_factures WHERE id = ?', (ids[0],))[0][0][0]
    _, E3 = sql("INSERT INTO crm_entreprises (nom, statut_prospection, maj_le, cree_le) VALUES ('Fleuriste Rose', 'rappeler', datetime('now','localtime','-4 days'), datetime('now','localtime','-10 days'))")
    _, A2 = sql("INSERT INTO crm_affaires (entreprise_id, titre, etape, etape_depuis) VALUES (?, 'Relances clients', 'audit fait', datetime('now','localtime','-4 days'))", (E3,))
    _, C1 = sql("INSERT INTO clients (slug, entreprise, email, cree_le) VALUES ('boulangerie-martin', 'Boulangerie Martin', 'claire@exemple.fr', 0)")
    sql("INSERT INTO automations (instance, workflow_id, client_slug, client_id, nom, active, dernier_statut, derniere_execution, maj_le) VALUES ('mac', '12', 'boulangerie-martin', ?, 'Devis entrants', 1, 'error', '2026-11-30T09:00:00Z', 0)", (C1,))
    sql("INSERT INTO automations (instance, workflow_id, client_slug, client_id, nom, active, absent, dernier_statut, derniere_execution, maj_le) VALUES ('mac', '13', 'boulangerie-martin', ?, 'Ancien flux', 1, 1, 'crashed', '2026-11-01T09:00:00Z', 0)", (C1,))
    sql("INSERT INTO automations (instance, workflow_id, client_slug, nom, active, dernier_statut, derniere_execution, maj_le) VALUES ('mac', '20', '', 'Prospection Axion', 1, 'error', '2026-11-30T07:00:00Z', 0)")
    sql("INSERT INTO automations (instance, workflow_id, client_slug, client_id, nom, active, dernier_statut, derniere_execution, maj_le) VALUES ('mac', '11', 'boulangerie-martin', ?, 'Relances factures', 1, 'success', '2026-11-30T08:00:00Z', 0)", (C1,))
    sql("INSERT INTO synchros (instance, recu_le, nb) VALUES ('mac', 1764500000, 4)")
    _, T1 = sql("INSERT INTO crm_taches (titre, echeance, entreprise_id) VALUES ('Envoyer la plaquette', date('now','localtime','-2 days'), ?)", (E3,))
    admin.put(f'/automatisations/{R["quotidien"]["id"]}', {'parametres': {'heure': '00:00'}})
    s, rt = admin.post('/automatisations', {'nom': 'Tâche en retard : e-mail', 'declencheur': 'tache_en_retard', 'parametres': {'jours': 1}, 'action': 'email', 'action_parametres': {'message': 'En retard : {libelle}'}})
    check('règle créée (tâche en retard → e-mail)', rt.get('id') and rt.get('actif') == 1, rt)
    s, rn = admin.post('/automatisations', {'nom': 'Nouvelle entreprise → n8n', 'declencheur': 'nouvelle_entreprise', 'action': 'webhook', 'action_parametres': {'url': WH + '/ok'}})
    s, rr = admin.post('/automatisations', {'nom': 'Webhook redirigé', 'declencheur': 'quotidien', 'parametres': {'heure': '0h'}, 'action': 'webhook', 'action_parametres': {'url': WH + '/redirection'}})
    check('heure « 0h » normalisée', rr.get('parametres', {}).get('heure') == '00:00', rr)
    s, rl = admin.post('/automatisations', {'nom': 'Webhook lent', 'declencheur': 'quotidien', 'parametres': {'heure': '00:00'}, 'action': 'webhook', 'action_parametres': {'url': WH + '/lent'}})
    s, re_ = admin.post('/automatisations', {'nom': 'Étape perdue', 'declencheur': 'affaire_etape_depuis', 'parametres': {'etape': 'audit fait', 'jours': 3}, 'action': 'changer_etape', 'action_parametres': {'etape': 'contacté'}, 'actif': False})
    _, RCASSEE = sql("INSERT INTO crm_automatisations (nom, declencheur, action) VALUES ('Règle cassée', 'inconnu', 'creer_tache')")
    _, E4 = sql("INSERT INTO crm_entreprises (nom, commune) VALUES ('Nouvelle Pizzeria', 'Eaubonne')")

    s, r = admin.post(f'/automatisations/{R["devis_sans_reponse"]["id"]}/tester')
    check('tester : cibles sans rien faire', [c['cible'] for c in r.get('cibles', [])] == [f'devis:{D2}'] and r['cibles'][0]['deja_fait'] is False and not taches('Relancer Garage Dupont%'), r)

    t0 = time.time()
    s, b = moteur()
    duree = time.time() - t0
    check('moteur via n8n : bilan', s == 200 and b.get('ok') and b.get('regles') == 11 and b.get('declenchements', 0) >= 9, b)
    check('règle en erreur notée, les autres continuent', [e['id'] for e in b.get('erreurs', [])] == [RCASSEE], b.get('erreurs'))
    check('devis_sans_reponse → tâche', len(taches(f'Relancer Garage Dupont\u00a0: devis DE-{ANNEE}-0002%')) == 1, taches('Relancer%'))
    check('facture_echue → tâche', len(taches(f'Relancer le paiement de la facture {NUM_ECHUE}%')) == 1, taches('Relancer le paiement%'))
    check('prospect_statut_depuis → tâche', len(taches('Rappeler Fleuriste Rose')) == 1, taches('Rappeler%'))
    check('affaire_etape_depuis → tâche', len(taches('Envoyer le devis à Fleuriste Rose (Relances clients)')) == 1, taches('Envoyer le devis%'))
    t_auto = taches('Corriger l’automatisation%') + taches("Corriger l'automatisation%")
    check('client_automatisation_en_erreur → une tâche (ni retirée, ni sans client)', len(t_auto) == 1 and 'Devis entrants' in t_auto[0][0] and 'Boulangerie Martin' in t_auto[0][0], t_auto)
    check('tâche marquée origine auto:<id>', t_auto and t_auto[0][1] == f'auto:{R["client_automatisation_en_erreur"]["id"]}', t_auto)
    mails = open(MAILS, encoding='utf-8').read().split('-----')
    resume = [m for m in mails if 'Objet : CRM\u00a0: Résumé' in m]
    check('quotidien → e-mail à email_alertes avec lien admin', len(resume) == 1 and 'À : contact@axionstudio.fr' in resume[0]
          and '/espace-client/admin/' in resume[0] and 'devis sans réponse' in resume[0], resume)
    retard = [m for m in mails if 'Objet : CRM\u00a0: Tâche en retard' in m]
    check('tache_en_retard → e-mail', len(retard) == 1 and 'Envoyer la plaquette' in retard[0], retard)
    recus = [p for chemin, p in RECUS if chemin == '/ok']
    # E4 et la fiche créée automatiquement pour le client ajouté plus haut ; pas les entreprises plus anciennes
    check('nouvelle_entreprise → webhook (seulement après la règle)', E4 in [x.get('entreprise_id') for x in recus]
          and not {E1, E2, E3} & {x.get('entreprise_id') for x in recus} and all('deja_fait' not in x for x in recus)
          and recus[0].get('automatisation', {}).get('declencheur') == 'nouvelle_entreprise', recus)
    s, j = admin.get('/automatisations/journal?limite=100')
    par_regle = {}
    for x in j:
        par_regle.setdefault(x['automatisation_id'], []).append(x)
    check('webhook : redirection jamais suivie', 'redirection' in par_regle.get(rr['id'], [{}])[0].get('resultat', '') and not any(c == '/ok' and p.get('automatisation', {}).get('id') == rr['id'] for c, p in RECUS), par_regle.get(rr['id']))
    check('webhook : délai de 10 s', '10 secondes' in par_regle.get(rl['id'], [{}])[0].get('resultat', '') and duree < 40, (par_regle.get(rl['id']), duree))
    check('règle désactivée ignorée', re_['id'] not in par_regle and sql('SELECT etape FROM crm_affaires WHERE id = ?', (A2,))[0][0][0] == 'audit fait')
    check('journal : erreur de la règle cassée', any('Erreur de la règle' in x['resultat'] for x in par_regle.get(RCASSEE, [])), par_regle.get(RCASSEE))
    check('historique de l’entreprise noté', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume LIKE 'Automatisation%'", (E3,))[0][0][0] >= 2)

    # Anti-doublon : une seconde passe ne refait rien
    nb_taches = sql('SELECT COUNT(*) FROM crm_taches')[0][0][0]
    nb_mails = open(MAILS, encoding='utf-8').read().count('-----')
    nb_wh = len(RECUS)
    s, b2 = moteur()
    check('seconde passe : aucun nouveau déclenchement', b2.get('declenchements') == 0, b2)
    check('anti-doublon : ni tâche, ni e-mail, ni webhook en plus', sql('SELECT COUNT(*) FROM crm_taches')[0][0][0] == nb_taches
          and open(MAILS, encoding='utf-8').read().count('-----') == nb_mails and len(RECUS) == nb_wh)
    s, r = admin.post(f'/automatisations/{R["devis_sans_reponse"]["id"]}/tester'); check('tester : cible déjà traitée', r['cibles'][0]['deja_fait'] is True, r)
    # Une nouvelle erreur n8n (autre date d'exécution) redéclenche ; un prospect remis en « rappeler » aussi
    sql("UPDATE automations SET derniere_execution = '2026-12-01T10:00:00Z' WHERE workflow_id = '12'")
    sql("UPDATE crm_entreprises SET maj_le = datetime('now','localtime','-5 days') WHERE id = ?", (E3,))
    sql("DELETE FROM crm_activites WHERE entreprise_id = ?", (E3,))
    sql("UPDATE crm_automatisations SET actif = 0 WHERE id = ?", (RCASSEE,))
    s, b3 = moteur()
    check('nouvelle erreur n8n → nouvelle tâche', len(taches('Corriger l’automatisation%') + taches("Corriger l'automatisation%")) == 2, b3)
    check('prospect revenu en « rappeler » → nouvelle tâche', len(taches('Rappeler Fleuriste Rose')) == 2, b3)
    check('passe sans erreur', b3.get('erreurs') == [] and b3.get('declenchements') == 2, b3)
    # Résumé quotidien désactivé dans les Paramètres
    admin.put('/parametres', {'resume_quotidien': 'non'})
    sql("DELETE FROM crm_journal_automatisations WHERE automatisation_id = ?", (R['quotidien']['id'],))
    n_avant = open(MAILS, encoding='utf-8').read().count('Objet : CRM\u00a0: Résumé')
    moteur()
    check('resume_quotidien = non : pas d’e-mail', open(MAILS, encoding='utf-8').read().count('Objet : CRM\u00a0: Résumé') == n_avant)
    admin.put('/parametres', {'resume_quotidien': 'oui'})

    # Modifier, supprimer une règle
    s, r = admin.put(f'/automatisations/{rn["id"]}', {'actif': False}); check('règle désactivée', r.get('actif') == 0 and r.get('nom') == 'Nouvelle entreprise → n8n', r)
    s, r = admin.delete(f'/automatisations/{rn["id"]}'); check('règle supprimée', r.get('ok'), r)
    s, r = admin.get('/automatisations'); check('règles par défaut non recréées', len(r) == 11 and rn['id'] not in [x['id'] for x in r], len(r))

    # ---------- Workflows n8n (tous) ----------
    s, w = admin.get('/automatisations/n8n')
    noms = [x['nom'] for x in w.get('workflows', [])]
    check('workflows n8n : erreurs d’abord, retirés en fin', noms == ['Devis entrants', 'Prospection Axion', 'Relances factures', 'Ancien flux'], noms)
    de = w['workflows'][0] if w.get('workflows') else {}
    crm_c1 = sql('SELECT id FROM crm_entreprises WHERE client_id = ?', (C1,))[0][0][0]
    check('workflow : client et fiche CRM liés', de.get('client_entreprise') == 'Boulangerie Martin' and de.get('crm_entreprise_id') == crm_c1 and de.get('etat') == 'erreur' and de.get('active') is True, de)
    check('workflow sans client : null', w['workflows'][1].get('client_id') is None and w['workflows'][1].get('crm_entreprise_id') is None, w['workflows'][1])
    check('workflow retiré : absent', w['workflows'][-1].get('absent') is True and w['workflows'][-1].get('etat') == 'retiree', w['workflows'][-1])
    check('synchros', w.get('synchros') == [{'instance': 'mac', 'recu_le': 1764500000, 'nb': 4}], w.get('synchros'))
    s, r = Client().get('/automatisations/n8n'); check('workflows n8n : admin seulement', s == 401, r)

    # n8n.php : les autres actions marchent toujours
    s, r = Client().brut(f'{B}/n8n.php', {'action': 'synchro', 'instance': 'autre', 'workflows': []}, headers={'X-Axion-Token': TOK})
    check('n8n synchro inchangée', r.get('recues') == 0, r)
    s, r = Client().brut(f'{B}/n8n.php', {'action': 'rien'}, headers={'X-Axion-Token': TOK}); check('n8n action inconnue = 400', s == 400, r)

    erreurs_php = [l for l in open(os.path.join(T, 'php.log'), encoding='utf-8', errors='replace') if re.search(r'(Fatal|Warning|Deprecated|Notice)', l)]
    check('aucun avertissement PHP', not erreurs_php, ''.join(erreurs_php[:5]))
finally:
    os.killpg(serveur.pid, signal.SIGTERM)   # le serveur et ses processus de travail
    recepteur.shutdown()
    shutil.rmtree(T, ignore_errors=True)

print(f'--- {ok} OK, {ko} échecs')
sys.exit(1 if ko else 0)

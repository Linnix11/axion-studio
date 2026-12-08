"""Onglet « E-mails » de l'administration : relecture puis envoi par l'API Mail de Hostinger (_crm_emails.php, _crm_brouillons.php).

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-emails.py
Démarre `php -S` sur une base neuve et un faux serveur de l'API Mail (aucun e-mail réel n'est envoyé), puis vérifie
la liste, les garde-fous (STOP, désinscrit, un seul envoi, clé absente ou refusée) et ce qui est noté dans le CRM.
"""
import http.cookiejar, http.server, json, os, re, socket, sqlite3, subprocess, sys, tempfile, threading, time
import urllib.parse, urllib.request, urllib.error

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp(prefix='crm-emails-')
DBF = os.path.join(T, 'crm.sqlite')
TOK = 'test-token-0123456789abcdef0123456789abcdef'
CLE = 'cle-api-mail-de-test'
API = {'envois': [], 'boites': [{'resourceId': 'ACtest123', 'address': 'arthur.champagne@axionstudio.fr'}], 'refus_envoi': False}


class FausseApi(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def repondre(self, code, data=None):
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.end_headers()
        if data is not None: self.wfile.write(json.dumps(data).encode())

    def autorise(self):
        if self.headers.get('Authorization') != f'Bearer {CLE}':
            self.repondre(401, {'error': 'Missing or invalid credentials.', 'code': 'ERR_UNAUTHORIZED', 'params': []}); return False
        return True

    def do_GET(self):
        if not self.autorise(): return
        if self.path == '/api/v1/me': return self.repondre(200, {'data': {'orderResourceId': 'ORx', 'mailboxes': API['boites']}})
        self.repondre(404, {'error': 'introuvable'})

    def do_POST(self):
        if not self.autorise(): return
        corps = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        m = re.fullmatch(r'/api/v1/mailboxes/([^/]+)/send', self.path)
        if not m: return self.repondre(404, {'error': 'introuvable'})
        if API['refus_envoi']: return self.repondre(422, {'error': 'The given data was invalid.', 'code': 'ERR_VALIDATION_FAILED', 'params': {}})
        API['envois'].append({'boite': m.group(1), **corps}); self.repondre(204)


api_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), FausseApi)
threading.Thread(target=api_srv.serve_forever, daemon=True).start()

with socket.socket() as s_:
    s_.bind(('127.0.0.1', 0)); PORT = s_.getsockname()[1]
B = f'http://127.0.0.1:{PORT}/api/crm'
env = dict(os.environ, CRM_DB=DBF, CRM_MAIL_LOG=os.path.join(T, 'mails.txt'), CRM_MAIL_JOURNAL=os.path.join(T, 'journal.log'),
           CRM_SITE_URL=f'http://localhost:{PORT}', CRM_N8N_TOKEN=TOK, TMPDIR=T,
           CRM_MAIL_API_URL=f'http://127.0.0.1:{api_srv.server_address[1]}', HOSTINGER_MAIL_TOKEN=CLE)
env.pop('CRM_SMTP_PASSWORD', None)
serveur = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', 'public'], cwd=RACINE, env=env,
                           stdout=subprocess.DEVNULL, stderr=open(os.path.join(T, 'php.log'), 'w'))
for _ in range(50):
    try:
        socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
    except OSError:
        time.sleep(0.1)

ok = ko = 0


def check(nom, cond, got=None):
    global ok, ko
    if cond: ok += 1; print('OK  ', nom)
    else: ko += 1; print('FAIL', nom, '->', str(got)[:600])


op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def req(url, data=None, methode=None, headers=None):
    methode = methode or ('POST' if data is not None else 'GET')
    h = {'Content-Type': 'application/json', **(headers or {})}
    if methode != 'GET': h.setdefault('X-Requested-With', 'axion')
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers=h, method=methode)
    try:
        with op.open(r) as resp: return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        brut = e.read()
        try: return e.code, json.loads(brut or b'{}')
        except ValueError: return e.code, brut.decode(errors='replace')


crm = lambda m, chemin, data=None: req(f'{B}/crm.php?' + urllib.parse.urlencode({'p': chemin}), data, m)
sql = lambda q, p=(): sqlite3.connect(DBF).execute(q, p).fetchall()

SCRIPT = "## 4. E-mail\n\nÀ : {a} (source : annuaire RGE)\n\nObjet : Un exemple de site\n\nBonjour,\nUn exemple pour vous.\nSi vous ne souhaitez plus recevoir de message, répondez STOP.\n\nArthur"
ENTETE = 'siren;nom;metier;commune;email_public;score;statut'

try:
    # Connexion administrateur (lien reçu par e-mail, écrit dans le journal de test)
    req(f'{B}/auth.php', {'action': 'oubli', 'email': 'arthur.champagne@icloud.com'})
    lien = re.findall(r'lien=([a-f0-9]{64})', open(os.path.join(T, 'mails.txt'), encoding='utf-8').read())[-1]
    s, r = req(f'{B}/auth.php', {'action': 'activer', 'lien': lien, 'password': 'motdepasse-admin-1'})
    check('connexion administrateur', r.get('user', {}).get('role') == 'admin', r)

    csv = '\n'.join([ENTETE, '111111111;Plomberie A;plomberie;Ermont;a@exemple.fr;5;à contacter',
                     '222222222;Peinture B;peinture;Eaubonne;b@exemple.fr;3;à contacter',
                     '333333333;Désinscrit C;peinture;Eaubonne;c@exemple.fr;4;désinscrit'])
    scripts = {s_: SCRIPT.format(a=a) for s_, a in [('111111111', 'a@exemple.fr'), ('222222222', 'b@exemple.fr'), ('333333333', 'c@exemple.fr')]}
    s, r = req(f'{B}/n8n.php', {'action': 'prospects', 'csv': csv, 'fiches': {}, 'scripts': scripts}, headers={'X-Axion-Token': TOK})
    check('import d\'essai', r.get('ajoutes') == 3, r)
    ids = dict(sql('SELECT siren, id FROM crm_entreprises'))

    # Liste
    s, r = crm('GET', '/emails-prospection')
    check('liste : envoi possible, boîte d\'Arthur', s == 200 and r.get('pret') is True and r.get('boite') == 'arthur.champagne@axionstudio.fr', r)
    check('liste : prêts, mieux notés d\'abord, sans le désinscrit', [p['nom'] for p in r.get('prospects', [])] == ['Plomberie A', 'Peinture B'], r.get('prospects'))
    p = r['prospects'][0]
    check('objet et message extraits', p['objet'] == 'Un exemple de site' and p['message'].startswith('Bonjour,') and 'STOP' in p['message'], p)

    # Garde-fous
    s, r = crm('POST', f"/emails-prospection/{p['id']}/envoyer", {'objet': 'X', 'message': 'Bonjour sans désinscription'})
    check('sans « STOP » : refusé (422)', s == 422 and 'message' in r.get('fields', {}), (s, r))
    s, r = crm('POST', f"/emails-prospection/{p['id']}/envoyer", {'objet': '', 'message': p['message']})
    check('objet vide : refusé (422)', s == 422 and 'objet' in r.get('fields', {}), (s, r))
    s, r = crm('POST', f"/emails-prospection/{ids['333333333']}/envoyer", {'objet': 'X', 'message': 'STOP'})
    check('désinscrit : refusé (409)', s == 409, (s, r))
    s, r = req(f"{B}/crm.php?p=/emails-prospection/{p['id']}/envoyer", {'objet': 'X', 'message': 'STOP'}, headers={'X-Requested-With': ''})
    check('sans en-tête de l\'administration : 403', s == 403, (s, r))
    check('aucun envoi pendant les refus', API['envois'] == [], API['envois'])

    # Hostinger refuse
    API['refus_envoi'] = True
    s, r = crm('POST', f"/emails-prospection/{p['id']}/envoyer", {'objet': p['objet'], 'message': p['message']})
    check('Hostinger refuse : 502, « Rien n\'a été envoyé », rien de noté', s == 502 and 'Rien n’a été envoyé' in r.get('message', '')
          and not sql("SELECT 1 FROM crm_activites WHERE entreprise_id = ? AND type = 'email'", (p['id'],)), (s, r))
    API['refus_envoi'] = False

    # Envoi (texte corrigé)
    texte = p['message'].replace('Un exemple pour vous.', 'Un exemple pour vous, corrigé par Arthur <script>x</script>. Voir https://axionstudio.fr/demos/flux-plomberie/.')
    s, r = crm('POST', f"/emails-prospection/{p['id']}/envoyer", {'objet': 'Objet corrigé', 'message': texte})
    check('envoi accepté', s == 200 and r.get('envoye_a') == 'a@exemple.fr', (s, r))
    e = API['envois'][-1] if API['envois'] else {}
    check('envoyé depuis la boîte d\'Arthur, à l\'adresse de la fiche', e.get('boite') == 'ACtest123' and e.get('to') == ['a@exemple.fr'], e)
    check('texte et objet corrigés, nom affiché', e.get('subject') == 'Objet corrigé' and 'corrigé par Arthur' in e.get('text', '') and e.get('displayName') == 'Arthur Champagne-Forterre', e)
    html = e.get('html', '')
    check('version HTML : paragraphes, lien cliquable, signature et logo', '<p style=' in html and 'href="https://axionstudio.fr/' in html
          and 'cid:logo-axion' in html and 'Arthur Champagne-Forterre' in html and 'arthur.champagne@axionstudio.fr' in html, html[:400])
    check('STOP en petit sous la signature', html.index('Arthur Champagne-Forterre') < html.index('STOP') and 'font-size:12px' in html, html[-400:])
    pj = (e.get('attachments') or [{}])[0]
    check('logo joint (image PNG, cid logo-axion)', pj.get('cid') == 'logo-axion' and pj.get('contentType') == 'image/png' and len(pj.get('content', '')) > 1000, {k: (v if k != 'content' else len(v)) for k, v in pj.items()})
    txt = e.get('text', '')
    check('version texte : message, « -- », signature, puis STOP', '\n-- \nArthur Champagne-Forterre' in txt and txt.rstrip().endswith('répondez STOP.'), txt[-300:])
    check('pas d\'HTML injecté depuis le texte', '<script' not in html, html)
    s, r = crm('GET', '/emails-prospection')
    check('liste : aperçu de la signature et logo', 'Axion Studio' in r.get('signature', '') and r.get('logo') == '/img/logo-email.png', r.get('signature'))
    act = sql("SELECT resultat FROM crm_activites WHERE entreprise_id = ? AND type = 'email' AND resume = 'E-mail de prospection envoyé'", (p['id'],))
    check('noté sur la fiche avec le texte envoyé', len(act) == 1 and 'corrigé par Arthur' in act[0][0], act)
    tache = sql("SELECT titre, echeance, fait FROM crm_taches WHERE entreprise_id = ?", (p['id'],))
    check('relance unique dans 7 jours', len(tache) == 1 and tache[0][0].startswith('Relancer') and tache[0][2] == 0
          and tache[0][1] == time.strftime('%Y-%m-%d', time.localtime(time.time() + 7 * 86400)), tache)

    # Un seul envoi
    s, r = crm('POST', f"/emails-prospection/{p['id']}/envoyer", {'objet': 'Encore', 'message': texte})
    check('deuxième envoi refusé (409)', s == 409 and len(API['envois']) == 1, (s, r, len(API['envois'])))
    s, r = crm('GET', '/emails-prospection')
    check('le prospect contacté sort de la liste', [x['nom'] for x in r.get('prospects', [])] == ['Peinture B'], r.get('prospects'))

    # Clé refusée / boîte absente
    API['boites'] = [{'resourceId': 'ACautre', 'address': 'contact@axionstudio.fr'}]
    s, r = crm('GET', '/emails-prospection')
    check('clé sans la bonne boîte : pas prêt, boîtes autorisées citées', r.get('pret') is False and 'contact@axionstudio.fr' in r.get('message', ''), r)
    s, r = crm('POST', f"/emails-prospection/{ids['222222222']}/envoyer", {'objet': 'X', 'message': 'STOP'})
    check('envoi impossible sans la bonne boîte (502)', s == 502 and len(API['envois']) == 1, (s, r))
    check('la clé n\'apparaît jamais dans les réponses', CLE not in json.dumps(r), r)
finally:
    serveur.terminate(); api_srv.shutdown()

print(f'\n{ok} OK, {ko} échec(s)')
sys.exit(1 if ko else 0)

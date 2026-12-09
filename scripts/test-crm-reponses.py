"""Onglet « Réponses » : lecture des réponses aux e-mails de prospection (public/api/crm/_crm_reponses.php).

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-reponses.py
Démarre `php -S` sur une base neuve et une fausse API Mail de Hostinger (boîte de réception simulée, aucun vrai e-mail),
puis vérifie : STOP → désinscrit et tâches annulées ; STOP seulement dans la citation → réponse normale ; réponse → onglet
et tâche « Répondre à … » ; réponses automatiques et inconnus ignorés ; rien traité deux fois ; « traiter » et « sans suite » ;
la boîte n'est jamais modifiée (lecture seule).
"""
import http.cookiejar, http.server, json, os, re, socket, sqlite3, subprocess, sys, tempfile, threading, time
import urllib.parse, urllib.request, urllib.error

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp(prefix='crm-reponses-')
DBF = os.path.join(T, 'crm.sqlite')
TOK = 'test-token-0123456789abcdef0123456789abcdef'
CLE = 'cle-api-mail-de-test'
AUJ = time.strftime('%Y-%m-%d')
API = {'cle': CLE, 'appels': [], 'messages': [], 'recherches': []}
BOITE_ID = 'ACtest123'


def message(uid, de, objet, texte='', html='', entetes='', mid=None, jours=0):
    date = time.strftime('%Y-%m-%dT%H:%M:%S+00:00', time.gmtime(time.time() - jours * 86400))
    mid = mid or f'<m{uid}@exemple.fr>'
    source = (f'Return-Path: <{de}>\r\nFrom: {de}\r\nTo: arthur.champagne@axionstudio.fr\r\nSubject: {objet}\r\n'
              f'Message-ID: {mid}\r\n{entetes}Content-Type: text/plain; charset=UTF-8\r\n\r\n{texte}\r\n')
    return {'uid': uid, 'path': 'INBOX', 'date': date, 'flags': [], 'unseen': True, 'size': len(source), 'subject': objet,
            'from': {'name': '', 'address': de}, 'to': [{'name': '', 'address': 'arthur.champagne@axionstudio.fr'}], 'cc': [], 'bcc': [],
            'messageId': mid, 'inReplyTo': None, 'attachments': [], '_texte': texte, '_html': html, '_source': source}


class FausseApi(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def repondre(self, code, data=None, brut=None, type_='application/json'):
        self.send_response(code); self.send_header('Content-Type', type_); self.end_headers()
        if brut is not None: self.wfile.write(brut)
        elif data is not None: self.wfile.write(json.dumps(data).encode())

    def autorise(self):
        API['appels'].append((self.command, self.path))
        if self.headers.get('Authorization') != f"Bearer {API['cle']}":
            self.repondre(401, {'error': 'Missing or invalid credentials.', 'code': 'ERR_UNAUTHORIZED'}); return False
        return True

    def trouver(self, uid):
        return next((m for m in API['messages'] if m['uid'] == int(uid)), None)

    def do_GET(self):
        if not self.autorise(): return
        chemin = urllib.parse.urlparse(self.path).path
        if chemin == '/api/v1/me':
            return self.repondre(200, {'data': {'orderResourceId': 'ORx', 'mailboxes': [{'resourceId': BOITE_ID, 'address': 'arthur.champagne@axionstudio.fr'}]}})
        m = re.fullmatch(rf'/api/v1/mailboxes/{BOITE_ID}/folders/INBOX/messages/(\d+)/(text|source)', chemin)
        msg = self.trouver(m.group(1)) if m else None
        if not msg: return self.repondre(404, {'error': 'introuvable', 'code': 'ERR_NOT_FOUND'})
        if m.group(2) == 'text': return self.repondre(200, {'data': {'text': msg['_texte'], 'html': msg['_html']}})
        return self.repondre(200, brut=msg['_source'].encode(), type_='message/rfc822')

    def do_POST(self):
        if not self.autorise(): return
        u = urllib.parse.urlparse(self.path)
        corps = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        if u.path == f'/api/v1/mailboxes/{BOITE_ID}/send': return self.repondre(204)   # e-mails de prospection (onglet E-mails)
        if u.path != f'/api/v1/mailboxes/{BOITE_ID}/folders/INBOX/messages/search':
            return self.repondre(404, {'error': 'introuvable', 'code': 'ERR_NOT_FOUND'})
        q = dict(urllib.parse.parse_qsl(u.query))
        API['recherches'].append({'corps': corps, 'query': q})
        depuis = corps.get('since', '0000-00-00')
        trouves = sorted([m for m in API['messages'] if m['date'][:10] >= depuis], key=lambda m: -m['uid'])
        page, par = int(q.get('page', 1)), int(q.get('perPage', 25))
        tranche = [{k: v for k, v in m.items() if not k.startswith('_')} for m in trouves[(page - 1) * par: page * par]]
        self.repondre(200, {'data': tranche, 'pagination': {'page': page, 'perPage': par, 'total': len(trouves), 'totalPages': max(1, -(-len(trouves) // par))}})

    def do_PATCH(self): self.autorise(); self.repondre(405, {})
    def do_DELETE(self): self.autorise(); self.repondre(405, {})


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
n8n = lambda d, jeton=TOK: req(f'{B}/n8n.php', d, headers={'X-Axion-Token': jeton})
sql = lambda q, p=(): sqlite3.connect(DBF).execute(q, p).fetchall()

SCRIPT = "## 4. E-mail\n\nÀ : {a}\n\nObjet : Un exemple de site\n\nBonjour,\nUn exemple pour vous.\nSi vous ne souhaitez plus recevoir de message, répondez STOP.\n\nArthur"
ENTETE = 'siren;nom;metier;commune;email_public;score;statut'
CITATION = ("Le lun. 8 déc. 2026 à 10:00, Arthur Champagne-Forterre <arthur.champagne@axionstudio.fr> a écrit :\n"
            "> Bonjour,\n> Un exemple pour vous.\n> Si vous ne souhaitez plus recevoir de message, répondez STOP.\n")

try:
    req(f'{B}/auth.php', {'action': 'oubli', 'email': 'arthur.champagne@icloud.com'})
    lien = re.findall(r'lien=([a-f0-9]{64})', open(os.path.join(T, 'mails.txt'), encoding='utf-8').read())[-1]
    s, r = req(f'{B}/auth.php', {'action': 'activer', 'lien': lien, 'password': 'motdepasse-admin-1'})
    check('connexion administrateur', r.get('user', {}).get('role') == 'admin', r)

    lignes = [('111111111', 'Plomberie A', 'a@exemple.fr'), ('222222222', 'Peinture B', 'b@exemple.fr'), ('444444444', 'Menuiserie D', 'accueil-d@exemple.fr'),
              ('555555555', 'Électricité E', 'e@exemple.fr'), ('666666666', 'Carrelage F', 'f@exemple.fr')]
    csv = '\n'.join([ENTETE] + [f'{s_};{n_};artisan;Ermont;{a};4;à contacter' for s_, n_, a in lignes])
    s, r = n8n({'action': 'prospects', 'csv': csv, 'fiches': {}, 'scripts': {s_: SCRIPT.format(a=a) for s_, _, a in lignes}})
    check('import d\'essai', r.get('ajoutes') == 5, r)
    ids = dict(sql('SELECT siren, id FROM crm_entreprises'))
    A, Bb, D, E, F = (ids[x] for x in ('111111111', '222222222', '444444444', '555555555', '666666666'))
    # Un contact de D a une autre adresse : elle doit aussi être reconnue
    s, r = crm('POST', f'/entreprises/{D}/contacts', {'prenom': 'Denis', 'email': 'Denis.D@Exemple.fr'})
    check('contact ajouté à D', s == 200, (s, r))

    # E-mails de prospection envoyés à A, B et E (relance J+7 créée), plus une tâche manuelle pour A
    for x in (A, Bb, E):
        s, r = crm('GET', '/emails-prospection')
        p = next(p for p in r['prospects'] if p['id'] == x)
        s, r = crm('POST', f'/emails-prospection/{x}/envoyer', {'objet': p['objet'], 'message': p['message']})
        check(f'e-mail de prospection envoyé ({x})', s == 200, (s, r))
    crm('POST', '/taches', {'titre': 'Appeler Plomberie A', 'echeance': AUJ, 'entreprise_id': A})
    relances = lambda x: sql("SELECT fait, titre FROM crm_taches WHERE entreprise_id = ? AND titre LIKE 'Relancer par e-mail%'", (x,))
    check('relance J+7 ouverte pour B', [t[0] for t in relances(Bb)] == [0], relances(Bb))

    # Boîte de réception simulée
    API['messages'] = [
        message(101, 'A@Exemple.FR', 'RE: Un exemple de site', 'STOP\n\n' + CITATION),
        message(102, 'b@exemple.fr', 'RE: Un exemple de site', "Bonjour, oui ça m'intéresse, appelez-moi au 06 00 00 00 00.\n\n" + CITATION),
        message(103, 'denis.d@exemple.fr', 'Réponse automatique : absent jusqu\'au 5 janvier', 'Je suis absent.', entetes='Auto-Submitted: auto-replied\r\n'),
        message(104, 'inconnu@ailleurs.fr', 'Une offre', 'Bonjour, je vous propose…'),
        message(105, 'e@exemple.fr', 'RE: Un exemple de site', '',
                html='<p>Avec plaisir, quand êtes-vous disponible ?</p><blockquote>Bonjour,<br>Si vous ne souhaitez plus recevoir de message, répondez STOP.</blockquote>'),
        message(106, 'f@exemple.fr', 'RE: Un exemple de site', 'Merci de ne plus me contacter.\n\n' + CITATION),
        message(107, 'e@exemple.fr', 'Out of office', 'Back on Monday.'),
        message(108, 'accueil-d@exemple.fr', 'RE: Un exemple de site', 'Merci, bien reçu.', entetes='X-Autoreply: yes\r\n'),
        message(109, 'b@exemple.fr', 'Vieux message', 'Hors de la période relue', jours=40),
    ]

    s, r = n8n({'action': 'reponses'}, jeton='mauvais-jeton-0123456789abcdef0123456789')
    check('n8n sans le bon jeton : 401', s == 401, (s, r))
    s, r = n8n({'action': 'reponses'})
    check('relève par n8n : résumé { lus, stop, reponses, ignores }', s == 200 and r.get('ok') is True
          and (r.get('lus'), r.get('stop'), r.get('reponses'), r.get('ignores')) == (8, 2, 2, 4), (s, r))
    check('première relève : 30 jours en arrière', API['recherches'] and API['recherches'][0]['corps'].get('since')
          == time.strftime('%Y-%m-%d', time.localtime(time.time() - 30 * 86400)), API['recherches'][:1])

    # STOP en réponse
    statut = lambda x: sql('SELECT statut_prospection FROM crm_entreprises WHERE id = ?', (x,))[0][0]
    check('STOP : A désinscrit', statut(A) == 'désinscrit', statut(A))
    ouvertes = lambda x: sql('SELECT titre FROM crm_taches WHERE entreprise_id = ? AND fait = 0', (x,))
    check('STOP : toutes les tâches ouvertes de A annulées', ouvertes(A) == [] and all('annulée' in t for (t,) in sql('SELECT titre FROM crm_taches WHERE entreprise_id = ?', (A,))),
          sql('SELECT titre, fait FROM crm_taches WHERE entreprise_id = ?', (A,)))
    check('STOP : noté dans l\'historique de A', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume LIKE 'Désinscription demandée%'", (A,))[0][0] == 1)
    check('« ne plus me contacter » : F désinscrit', statut(F) == 'désinscrit', statut(F))

    # STOP seulement dans la citation → réponse normale
    check('STOP cité seulement : B reste à contacter', statut(Bb) == 'à contacter', statut(Bb))
    check('réponse B : relance J+7 annulée', [t[0] for t in relances(Bb)] == [1] and 'annulée' in relances(Bb)[0][1], relances(Bb))
    t = sql('SELECT titre, echeance, fait FROM crm_taches WHERE entreprise_id = ? AND titre LIKE ?', (Bb, 'Répondre à%'))
    check('réponse B : tâche « Répondre à Peinture B » pour aujourd\'hui', t == [('Répondre à Peinture B', AUJ, 0)], t)
    check('réponse B : notée dans l\'historique', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume LIKE 'Réponse reçue%'", (Bb,))[0][0] == 1)
    check('réponse HTML de E (STOP dans un bloc cité) : réponse normale', statut(E) == 'à contacter'
          and sql("SELECT COUNT(*) FROM crm_emails_recus WHERE entreprise_id = ? AND categorie = 'reponse'", (E,))[0][0] == 1)

    # Ignorés
    cat = dict(sql('SELECT uid, categorie FROM crm_emails_recus'))
    check('réponses automatiques ignorées (en-tête, objet, X-Autoreply)', cat.get(103) == 'auto' and cat.get(107) == 'auto' and cat.get(108) == 'auto', cat)
    check('absence : aucune tâche ni changement pour D', ouvertes(D) == [] and statut(D) == 'à contacter', (ouvertes(D), statut(D)))
    inconnu = sql('SELECT categorie, entreprise_id, expediteur, objet, texte FROM crm_emails_recus WHERE uid = 104')
    check('expéditeur inconnu : ignoré, rien de son contenu gardé', inconnu == [('inconnu', None, '', '', '')], inconnu)
    check('message plus vieux que la période : pas lu', 109 not in cat, cat)

    # Lecture seule
    modifs = [a for a in API['appels'] if a[0] in ('PATCH', 'DELETE', 'PUT') or re.search(r'/(move|flags|delete)\b', a[1])]
    check('la boîte n\'est jamais modifiée (ni déplacé, ni supprimé, ni marqué)', modifs == [], modifs)

    # Rien traité deux fois
    nb = len(sql('SELECT id FROM crm_emails_recus'))
    s, r = n8n({'action': 'reponses'})
    check('deuxième relève : rien de nouveau', s == 200 and r.get('lus') == 0 and len(sql('SELECT id FROM crm_emails_recus')) == nb, (s, r))
    check('deuxième relève : depuis la dernière relève, moins 2 jours', API['recherches'][-1]['corps'].get('since') == time.strftime('%Y-%m-%d', time.localtime(time.time() - 2 * 86400)), API['recherches'][-1])
    API['messages'].append({**message(110, 'b@exemple.fr', 'RE: Un exemple de site', 'Encore moi'), 'messageId': '<m102@exemple.fr>'})
    s, r = n8n({'action': 'reponses'})
    check('même message (même Message-ID, autre uid) : pas retraité', r.get('lus') == 0 and len(sql("SELECT id FROM crm_taches WHERE titre = 'Répondre à Peinture B'")) == 1, r)

    # Onglet Réponses
    s, r = crm('GET', '/reponses-prospection')
    rep = r.get('reponses', [])
    check('liste : 2 réponses à traiter, boîte prête', s == 200 and r.get('a_traiter') == 2 and r.get('pret') is True and len(rep) == 2, (s, r))
    rb = next((x for x in rep if x['entreprise_id'] == Bb), {})
    check('liste : texte sans la citation, objet, date, entreprise', rb.get('entreprise') == 'Peinture B' and rb.get('objet') == 'RE: Un exemple de site'
          and "appelez-moi" in rb.get('texte', '') and 'STOP' not in rb.get('texte', '') and 'a écrit' not in rb.get('texte', '') and rb.get('recu_le', '').startswith(AUJ[:4]), rb)
    re_ = next((x for x in rep if x['entreprise_id'] == E), {})
    check('liste : réponse HTML convertie en texte', re_.get('texte') == 'Avec plaisir, quand êtes-vous disponible ?', re_)
    check('liste : désinscriptions récentes et dernière relève', {x['entreprise'] for x in r.get('desinscriptions', [])} == {'Plomberie A', 'Carrelage F'}
          and r.get('derniere_releve', {}).get('erreur') == '' and r.get('ignores') == 4, r)
    s, r = crm('GET', '/reponses-prospection/compte')
    check('compteur : 2 à traiter', r.get('a_traiter') == 2, r)

    s, r = crm('POST', f"/reponses-prospection/{rb['id']}/traiter", {})
    check('traiter : accepté', s == 200, (s, r))
    check('traiter : tâche « Répondre à » cochée', sql("SELECT fait FROM crm_taches WHERE titre = 'Répondre à Peinture B'") == [(1,)])
    s, r = crm('GET', '/reponses-prospection')
    check('après traiter : à traiter d\'abord, puis traitées', [(x['entreprise'], x['statut']) for x in r.get('reponses', [])] == [('Électricité E', 'à traiter'), ('Peinture B', 'traité')], r.get('reponses'))

    s, r = req(f"{B}/crm.php?p=/reponses-prospection/{re_['id']}/sans-suite", {}, headers={'X-Requested-With': ''})
    check('sans l\'en-tête de l\'administration : 403', s == 403, (s, r))
    s, r = crm('POST', f"/reponses-prospection/{re_['id']}/sans-suite", {})
    check('sans suite : accepté', s == 200, (s, r))
    check('sans suite : E « pas intéressé », plus aucune tâche ouverte', statut(E) == 'pas intéressé' and ouvertes(E) == [], (statut(E), ouvertes(E)))
    check('sans suite : noté dans l\'historique', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume LIKE 'Classé sans suite%'", (E,))[0][0] == 1)
    s, r = crm('GET', '/reponses-prospection/compte')
    check('compteur : 0 à traiter', r.get('a_traiter') == 0, r)
    s, r = crm('POST', '/reponses-prospection/99999/traiter', {})
    check('réponse inconnue : 404', s == 404, (s, r))

    # Le désinscrit le reste, même si l'import dit autre chose, et ne peut plus recevoir d'e-mail
    n8n({'action': 'prospects', 'csv': ENTETE + '\n111111111;Plomberie A;artisan;Ermont;a@exemple.fr;5;à contacter', 'fiches': {}, 'scripts': {}})
    check('import : A reste désinscrit', statut(A) == 'désinscrit', statut(A))

    # Bouton « Vérifier maintenant », et clé refusée
    s, r = crm('POST', '/reponses-prospection/relever', {})
    check('Vérifier maintenant : résumé', s == 200 and r.get('lus') == 0 and 'ignores' in r, (s, r))
    API['cle'] = 'autre-cle'
    s, r = crm('POST', '/reponses-prospection/relever', {})
    check('clé refusée : 502 et message clair', s == 502 and 'clé d' in r.get('message', ''), (s, r))
    s, r = n8n({'action': 'reponses'})
    check('clé refusée côté n8n : 502 avec l\'erreur', s == 502 and 'clé d' in r.get('erreur', ''), (s, r))
    s, r = crm('GET', '/reponses-prospection')
    check('onglet : pas prêt, message affiché', r.get('pret') is False and 'clé d' in r.get('message', ''), r)
    check('la clé n\'apparaît jamais dans les réponses', CLE not in json.dumps(r), r)
finally:
    serveur.terminate(); api_srv.shutdown()

print(f'\n{ok} OK, {ko} échec(s)')
sys.exit(1 if ko else 0)

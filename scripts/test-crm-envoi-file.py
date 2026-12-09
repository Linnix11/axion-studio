"""File d'envoi espacé des e-mails de prospection (_crm_envoi_file.php ; routes /envoi-file ; n8n.php, action « envoi-file »).

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-envoi-file.py
Démarre `php -S` sur une base neuve, une fausse API Mail de Hostinger (aucun e-mail réel n'est envoyé) et une horloge simulée
(fichier lu par le site, variable CRM_HORLOGE_FICHIER), puis vérifie : mise en file, un seul envoi par passage, écart de 3 à 5 minutes,
plafond du jour, heures et jours d'envoi, annulation, contrôles refaits juste avant l'envoi, objets refusés, adresse en double,
pause après plusieurs refus de Hostinger.
"""
import datetime, http.cookiejar, http.server, json, os, re, socket, sqlite3, subprocess, sys, tempfile, threading, time
import urllib.parse, urllib.request, urllib.error
from zoneinfo import ZoneInfo

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp(prefix='crm-envoi-file-')
DBF = os.path.join(T, 'crm.sqlite')
HORLOGE = os.path.join(T, 'horloge.txt')
TOK = 'test-token-0123456789abcdef0123456789abcdef'
CLE = 'cle-api-mail-de-test'
API = {'envois': [], 'appels': 0, 'boites': [{'resourceId': 'ACtest123', 'address': 'arthur.champagne@axionstudio.fr'}], 'refus': 0}
PARIS = ZoneInfo('Europe/Paris')


def regler(annee, mois, jour, h, m=0, s=0):
    t = int(datetime.datetime(annee, mois, jour, h, m, s, tzinfo=PARIS).timestamp())
    open(HORLOGE, 'w').write(str(t))
    return t


def avancer(secondes):
    t = int(open(HORLOGE).read()) + secondes
    open(HORLOGE, 'w').write(str(t))
    return t


class FausseApi(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def repondre(self, code, data=None):
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.end_headers()
        if data is not None: self.wfile.write(json.dumps(data).encode())

    def do_GET(self):
        if self.headers.get('Authorization') != f'Bearer {CLE}': return self.repondre(401, {'error': 'Missing or invalid credentials.'})
        if self.path == '/api/v1/me': return self.repondre(200, {'data': {'orderResourceId': 'ORx', 'mailboxes': API['boites']}})
        self.repondre(404, {'error': 'introuvable'})

    def do_POST(self):
        corps = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        m = re.fullmatch(r'/api/v1/mailboxes/([^/]+)/send', self.path)
        if not m: return self.repondre(404, {'error': 'introuvable'})
        API['appels'] += 1
        if API['refus']: return self.repondre(API['refus'], {'error': 'Refus de test.'})
        API['envois'].append({'boite': m.group(1), **corps}); self.repondre(204)


api_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), FausseApi)
threading.Thread(target=api_srv.serve_forever, daemon=True).start()

with socket.socket() as s_:
    s_.bind(('127.0.0.1', 0)); PORT = s_.getsockname()[1]
B = f'http://127.0.0.1:{PORT}/api/crm'
regler(2026, 12, 14, 8, 0)   # lundi 14 décembre 2026, 8 h (heure de Paris)
env = dict(os.environ, CRM_DB=DBF, CRM_MAIL_LOG=os.path.join(T, 'mails.txt'), CRM_MAIL_JOURNAL=os.path.join(T, 'journal.log'),
           CRM_SITE_URL=f'http://localhost:{PORT}', CRM_N8N_TOKEN=TOK, TMPDIR=T, CRM_HORLOGE_FICHIER=HORLOGE,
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
    else: ko += 1; print('FAIL', nom, '->', str(got)[:700])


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
n8n = lambda: req(f'{B}/n8n.php', {'action': 'envoi-file'}, headers={'X-Axion-Token': TOK})


def sql(q, p=()):
    c = sqlite3.connect(DBF)
    try:
        r = c.execute(q, p).fetchall(); c.commit(); return r
    finally:
        c.close()


def passage():
    """Un passage de n8n : renvoie (état, nombre d'appels d'envoi faits pendant ce passage)."""
    avant = API['appels']
    s, r = n8n()
    return r.get('etat'), API['appels'] - avant, r


SCRIPT = "## 4. E-mail\n\nÀ : {a}\n\nObjet : {objet}\n\nBonjour,\n{corps}\nSi vous ne souhaitez plus recevoir de message, répondez STOP.\n\nArthur"
ENTETE = 'siren;nom;metier;commune;email_public;score;statut'
FICHES = [  # siren, nom, adresse, score, objet, corps
    ('100000001', 'Alpha', 'alpha@exemple.fr', 9, 'Un exemple de site', 'Un exemple : https://axionstudio.fr/demos/a/'),
    ('100000002', 'Bravo', 'bravo@exemple.fr', 8, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000003', 'Charlie', 'charlie@exemple.fr', 7, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000004', 'Delta', 'delta@exemple.fr', 6, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000005', 'Echo', 'echo@exemple.fr', 5, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000006', 'Foxtrot', 'foxtrot@exemple.fr', 5, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000007', 'Golf', 'golf@exemple.fr', 5, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000008', 'Majuscules', 'maj@exemple.fr', 4, 'VOTRE NOUVEAU SITE', 'Bonjour.'),
    ('100000009', 'Gratuit', 'gratuit@exemple.fr', 4, 'Un audit gratuit pour vous', 'Bonjour.'),
    ('100000010', 'Euros', 'euros@exemple.fr', 4, 'Un site à 500 €', 'Bonjour.'),
    ('100000011', 'Liens', 'liens@exemple.fr', 4, 'Un exemple de site', 'Voir https://a.fr, https://b.fr et www.c.fr'),
    ('100000012', 'Partage Un', 'commun@exemple.fr', 3, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000013', 'Partage Deux', 'Commun@Exemple.fr', 3, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000014', 'Urgent', 'urgent@exemple.fr', 3, 'Urgent : votre visibilité', 'Bonjour.'),
    ('100000015', 'Promo', 'promo@exemple.fr', 3, 'Promo de fin d’année !!!', 'Bonjour.'),
    ('100000016', 'Hotel', 'hotel@exemple.fr', 2, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000017', 'India', 'india@exemple.fr', 2, 'Un exemple de site', 'Un exemple pour vous.'),
    ('100000018', 'Juliet', 'juliet@exemple.fr', 2, 'Un exemple de site', 'Un exemple pour vous.'),
]

try:
    req(f'{B}/auth.php', {'action': 'oubli', 'email': 'arthur.champagne@icloud.com'})
    lien = re.findall(r'lien=([a-f0-9]{64})', open(os.path.join(T, 'mails.txt'), encoding='utf-8').read())[-1]
    s, r = req(f'{B}/auth.php', {'action': 'activer', 'lien': lien, 'password': 'motdepasse-admin-1'})
    check('connexion administrateur', r.get('user', {}).get('role') == 'admin', r)

    csv = '\n'.join([ENTETE] + [f'{s_};{nom};plomberie;Ermont;{a};{sc};à contacter' for s_, nom, a, sc, *_ in FICHES])
    scripts = {s_: SCRIPT.format(a=a, objet=o, corps=c_) for s_, nom, a, sc, o, c_ in FICHES}
    s, r = req(f'{B}/n8n.php', {'action': 'prospects', 'csv': csv, 'fiches': {}, 'scripts': scripts}, headers={'X-Axion-Token': TOK})
    check('import d\'essai', r.get('ajoutes') == len(FICHES), r)
    ID = {nom: i for nom, i in sql('SELECT nom, id FROM crm_entreprises')}

    # Plafond réglable dans les Paramètres
    s, r = crm('PUT', '/parametres', {'emails_par_jour': '41'})
    check('plafond au-delà de 40 refusé', s == 422 and 'emails_par_jour' in r.get('fields', {}), (s, r))
    s, r = crm('GET', '/parametres')
    check('plafond par défaut : 15', r.get('emails_par_jour') == '15', r.get('emails_par_jour'))
    s, r = crm('PUT', '/parametres', {'emails_par_jour': '3'})
    check('plafond réglé à 3', s == 200 and r.get('emails_par_jour') == '3', (s, r))

    # Simulation (fenêtre de confirmation) : rien n'est enregistré
    tous = [ID[f[1]] for f in FICHES]
    s, r = crm('POST', '/envoi-file', {'ids': tous, 'simuler': True})
    refus = {x['nom']: x['raison'] for x in r.get('refuses', [])}
    check('simulation : 11 acceptés', s == 200 and len(r.get('acceptes', [])) == 11, (s, [a['nom'] for a in r.get('acceptes', [])]))
    check('objet en majuscules refusé', 'majuscules' in refus.get('Majuscules', ''), refus)
    check('« gratuit », « € », « urgent », « !!! »/« promo » refusés', all(n in refus for n in ['Gratuit', 'Euros', 'Urgent', 'Promo']), refus)
    check('plus de 2 liens refusé', '3 liens' in refus.get('Liens', ''), refus)
    check('même adresse sur deux fiches : la seconde refusée', 'Même adresse' in refus.get('Partage Deux', '') and 'Partage Un' not in refus, refus)
    check('résumé : nombre, rythme, plafond, jour des derniers',
          r.get('resume', '').startswith('11 e-mails, étalés sur la journée (environ un toutes les 180 minutes), 3 par jour au plus') and 'les derniers jeudi' in r.get('resume', ''), r.get('resume'))
    check('simulation : rien en file', sql('SELECT COUNT(*) FROM crm_envois_file')[0][0] == 0)

    # Mise en file
    s, r = crm('POST', '/envoi-file', {'ids': tous})
    check('mise en file : 11 e-mails', s == 200 and len(r.get('acceptes', [])) == 11, (s, r))
    check('aucun envoi à la mise en file', API['appels'] == 0)
    s, r = crm('GET', '/emails-prospection')
    en_file = {p['nom']: p['en_file'] for p in r.get('prospects', [])}
    check('liste : les e-mails en file sont marqués (non recochables)', en_file.get('Alpha') is True and en_file.get('Majuscules') is False, en_file)
    s, r = crm('POST', '/envoi-file', {'ids': [ID['Alpha']]})
    check('déjà en file : refusé', r.get('acceptes') == [] and 'Déjà dans la file' in r['refuses'][0]['raison'], r)
    s, r = crm('POST', '/envoi-file', {'ids': []})
    check('sélection vide : 422', s == 422, (s, r))
    # Texte figé à la mise en file : une correction de la fiche après coup ne change pas l'e-mail en file
    sql("UPDATE crm_activites SET resultat = replace(resultat, 'Un exemple : ', 'TEXTE MODIFIÉ ') WHERE entreprise_id = ? AND type = 'note'", (ID['Alpha'],))

    s, r = crm('GET', '/envoi-file')
    check('vue : 11 en attente, plafond 3, 0 envoyé', len(r.get('en_attente', [])) == 11 and r.get('par_jour') == 3 and r.get('envoyes_aujourdhui') == 0, r)
    check('vue : heure prévue lisible (aujourd’hui vers 9 h)', r['en_attente'][0]['prevu_texte'] == 'aujourd’hui vers 9 h', r['en_attente'][0])
    check('vue : hors des heures, reprise indiquée', r.get('horaires') is False and r.get('reprise') == 'aujourd’hui vers 9 h', r.get('reprise'))
    check('vue : n8n jamais passé = en retard', r.get('n8n_en_retard') is True, r.get('n8n_dernier'))

    # Heures et jours
    e, n, r = passage()
    check('8 h : hors des heures, rien envoyé', e == 'hors_horaires' and n == 0, r)
    s, r = crm('GET', '/envoi-file')
    check('n8n vient de passer : plus en retard', r.get('n8n_en_retard') is False, r)
    regler(2026, 12, 13, 11, 0)   # dimanche
    e, n, r = passage()
    check('dimanche : rien envoyé', e == 'hors_horaires' and n == 0, r)
    regler(2026, 12, 14, 18, 0)   # lundi 18 h
    e, n, r = passage()
    check('18 h : rien envoyé', e == 'hors_horaires' and n == 0, r)

    # Un seul envoi par passage, puis l'écart. Plafond 40 : écart moyen 9 h / 40 = 13 min 30, tiré entre 9 min 27 et 17 min 33.
    crm('PUT', '/parametres', {'emails_par_jour': '40'})
    regler(2026, 12, 14, 10, 0)
    e, n, r = passage()
    check('lundi 10 h : un seul e-mail envoyé', e == 'envoye' and n == 1 and r.get('envoye') is True, r)
    env1 = API['envois'][-1]
    check('le premier est le mieux noté (Alpha), à son adresse', env1.get('to') == ['alpha@exemple.fr'], env1.get('to'))
    check('texte figé à la mise en file', 'axionstudio.fr/demos/a/' in env1.get('text', '') and 'TEXTE MODIFIÉ' not in env1.get('text', ''), env1.get('text', '')[:200])
    check('nom d\'expéditeur, version texte et HTML', env1.get('displayName', '').startswith('Arthur Champagne-Forterre') and env1.get('html') and env1.get('text'), env1.get('displayName'))
    check('une seule adresse par message, sans copie', env1.get('to') == ['alpha@exemple.fr'] and not env1.get('cc') and not env1.get('bcc'), env1.keys())
    check('noté sur la fiche + relance à J+7', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume = 'E-mail de prospection envoyé'", (ID['Alpha'],))[0][0] == 1
          and sql("SELECT COUNT(*) FROM crm_taches WHERE entreprise_id = ? AND titre LIKE 'Relancer%'", (ID['Alpha'],))[0][0] == 1)
    e, n, r = passage()
    check('passage suivant aussitôt : rien (écart)', e == 'attente' and n == 0, r)
    avancer(566)
    e, n, r = passage()
    check('9 min 26 plus tard : toujours rien', e == 'attente' and n == 0, r)
    avancer(488)   # 17 min 34 après le premier
    e, n, r = passage()
    check('17 min 34 plus tard : un deuxième, un seul', e == 'envoye' and n == 1 and API['envois'][-1]['to'] == ['bravo@exemple.fr'], r)

    # Contrôles refaits juste avant l'envoi : Charlie se désinscrit entre-temps
    sql("UPDATE crm_entreprises SET statut_prospection = 'désinscrit' WHERE id = ?", (ID['Charlie'],))
    avancer(1054)
    e, n, r = passage()
    check('désinscrit entre-temps : pas envoyé, en erreur avec la raison', e == 'erreur' and n == 0 and 'ne plus être contacté' in r.get('message', ''), r)
    s, v = crm('GET', '/envoi-file')
    check('vue : l\'erreur est listée avec sa raison', any(x['nom'] == 'Charlie' and 'ne plus être contacté' in x['erreur'] for x in v.get('erreurs', [])), v.get('erreurs'))
    avancer(1054)
    e, n, r = passage()
    check('passage suivant : le suivant part', e == 'envoye' and n == 1 and API['envois'][-1]['to'] == ['delta@exemple.fr'], r)

    # Plafond du jour (3)
    crm('PUT', '/parametres', {'emails_par_jour': '3'})
    avancer(1054)
    e, n, r = passage()
    check('plafond de 3 atteint : rien', e == 'plafond' and n == 0, r)
    s, v = crm('GET', '/envoi-file')
    check('vue : 3 envoyés aujourd’hui sur 3', v.get('envoyes_aujourdhui') == 3 and len(v.get('envoyes', [])) == 3, v.get('envoyes_aujourdhui'))
    check('vue : le suivant prévu demain', v['en_attente'][0]['prevu_texte'].startswith('demain vers 9'), v['en_attente'][0])

    # Annulation
    s, r = crm('POST', f"/envoi-file/{v['en_attente'][0]['id']}/annuler")
    check('annuler un e-mail en attente', s == 200 and sql('SELECT statut FROM crm_envois_file WHERE id = ?', (v['en_attente'][0]['id'],))[0][0] == 'annulé', (s, r))
    s, r = crm('POST', f"/envoi-file/{v['en_attente'][0]['id']}/annuler")
    check('annuler deux fois : 409', s == 409, (s, r))
    nom_annule = v['en_attente'][0]['nom']

    # Lendemain : un seul par passage, même si tout est prêt
    regler(2026, 12, 15, 9, 0)
    e, n, r = passage()
    check('mardi 9 h : un seul e-mail', e == 'envoye' and n == 1, r)
    check('l\'e-mail annulé n\'est jamais parti', all(nom_annule.lower() not in x['to'][0] for x in API['envois']), [x['to'] for x in API['envois']])

    # Adresse partagée : envoi à la main depuis une fiche, l'autre fiche ne peut plus la recevoir
    s, r = crm('GET', '/emails-prospection')
    p2 = next(p for p in r['prospects'] if p['nom'] == 'Partage Deux')
    s, r = crm('POST', f"/emails-prospection/{ID['Partage Un']}/envoyer", {'objet': 'Un exemple de site', 'message': p2['message']})
    check('Partage Un (dans la file) envoyé à la main', s == 200, (s, r))
    check('son e-mail en file est annulé', sql("SELECT statut FROM crm_envois_file WHERE entreprise_id = ? AND origine = 'file'", (ID['Partage Un'],))[0][0] == 'annulé')
    s, r = crm('POST', f"/emails-prospection/{ID['Partage Deux']}/envoyer", {'objet': 'Un exemple de site', 'message': p2['message']})
    check('même adresse depuis une autre fiche, à la main : refusé (409)', s == 409 and 'cette adresse' in r.get('message', ''), (s, r))
    s, r = crm('POST', '/envoi-file', {'ids': [ID['Partage Deux']]})
    check('même adresse : mise en file refusée', r.get('acceptes') == [] and 'déjà reçu' in r['refuses'][0]['raison'], r)
    s, v = crm('GET', '/envoi-file')
    check('l\'envoi à la main compte dans le plafond du jour', v.get('envoyes_aujourdhui') == 2, v.get('envoyes_aujourdhui'))

    # Pause après des refus répétés de Hostinger (429)
    crm('PUT', '/parametres', {'emails_par_jour': '40'})
    avancer(14100)   # l'écart tiré à 9 h avec le plafond 3 (jusqu'à 3 h 54) est passé
    API['refus'] = 429
    for i in range(3):
        avancer(1054)
        e, n, r = passage()
    check('3 refus de suite (429) : file en pause', e == 'pause' and 'trop d’envois' in r.get('message', ''), r)
    s, v = crm('GET', '/envoi-file')
    check('vue : pause affichée, e-mail toujours en attente', v.get('pause') and 'Rien n’est parti' in v['pause']['raison'] and v['en_attente'][0]['nom'] == 'Golf', v.get('pause'))
    appels = API['appels']
    avancer(1054)
    e, n, r = passage()
    check('en pause : aucun essai', e == 'pause' and API['appels'] == appels, r)
    API['refus'] = 0
    s, r = crm('POST', '/envoi-file/reprendre')
    avancer(1054)
    e, n, r = passage()
    check('reprise : l\'envoi repart', s == 200 and e == 'envoye' and n == 1 and API['envois'][-1]['to'] == ['golf@exemple.fr'], r)

    # Hostinger refuse les données d'un e-mail (422) : cet e-mail en erreur, pas de pause
    crm('PUT', '/parametres', {'emails_par_jour': '40'})
    API['refus'] = 422
    avancer(1054)
    e, n, r = passage()
    check('refus 422 : e-mail en erreur, pas de pause', e == 'erreur' and n == 1 and crm('GET', '/envoi-file')[1].get('pause') is None, r)
    API['refus'] = 0

    # Tout annuler
    s, r = crm('POST', '/envoi-file/annuler-tout')
    check('tout annuler', s == 200 and sql("SELECT COUNT(*) FROM crm_envois_file WHERE statut = 'en_attente'")[0][0] == 0, (s, r))
    e, n, r = passage()
    check('file vide : rien', e == 'vide' and n == 0, r)

    # Jour férié (25 décembre, un vendredi)
    s, r = crm('POST', '/envoi-file', {'ids': [ID['India']]})
    check('remise en file d\'un e-mail annulé', len(r.get('acceptes', [])) == 1, r)
    regler(2026, 12, 25, 10, 0)
    e, n, r = passage()
    check('25 décembre : rien envoyé', e == 'hors_horaires' and n == 0 and 'lundi' in r.get('message', ''), r)

    # Envoi interrompu (resté « en cours ») : en erreur, jamais renvoyé d'office
    sql("UPDATE crm_envois_file SET statut = 'envoi', maj_le = maj_le - 3600 WHERE entreprise_id = ? AND statut = 'en_attente'", (ID['India'],))
    regler(2026, 12, 28, 10, 0)
    e, n, r = passage()
    check('envoi interrompu : en erreur, pas renvoyé', n == 0 and sql("SELECT statut FROM crm_envois_file WHERE entreprise_id = ? AND origine = 'file' ORDER BY id DESC LIMIT 1", (ID['India'],))[0][0] == 'erreur', r)

    # Clé absente : pause tout de suite, message clair
    s, r = crm('POST', '/envoi-file', {'ids': [ID['Juliet']]})
    API['boites'] = [{'resourceId': 'ACautre', 'address': 'contact@axionstudio.fr'}]
    avancer(1054)
    e, n, r = passage()
    check('clé sans accès à la boîte : pause tout de suite', e == 'pause' and 'ne donne pas accès' in r.get('message', '') and n == 0, r)
    API['boites'] = [{'resourceId': 'ACtest123', 'address': 'arthur.champagne@axionstudio.fr'}]
    crm('POST', '/envoi-file/reprendre')
    avancer(1054)

    # Déclenchement de secours depuis l'onglet, et sécurité
    s, r = crm('POST', '/envoi-file/passage')
    check('passage depuis l\'onglet : un e-mail', s == 200 and r.get('etat') == 'envoye', (s, r))
    s, r = req(f"{B}/crm.php?p=/envoi-file/passage", {}, headers={'X-Requested-With': ''})
    check('sans l\'en-tête de l\'administration : 403', s == 403, (s, r))
    s, r = req(f'{B}/n8n.php', {'action': 'envoi-file'}, headers={'X-Axion-Token': 'mauvais-jeton-0123456789abcdef0123456789'})
    check('n8n sans le bon jeton : 401', s == 401, (s, r))
    check('la clé n\'apparaît jamais dans les réponses', CLE not in json.dumps(crm('GET', '/envoi-file')[1]))
    check('aucune erreur PHP', 'Fatal' not in open(os.path.join(T, 'php.log')).read() and 'Warning' not in open(os.path.join(T, 'php.log')).read(),
          open(os.path.join(T, 'php.log')).read()[-500:])
finally:
    serveur.terminate(); api_srv.shutdown()

print(f'\n{ok} OK, {ko} échec(s)')
sys.exit(1 if ko else 0)

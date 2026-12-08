"""Brouillons d'e-mails de prospection pour n8n (public/api/crm/_crm_brouillons.php ; n8n.php, actions « brouillons-a-faire » et « brouillon-cree »).

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-brouillons.py
Démarre `php -S` avec une base neuve dans un dossier temporaire, importe des prospects d'essai puis la vraie prospection
(~/Documents/Axion-prospection, ou CRM_PROSPECTION_DIR, lue sans rien y écrire), et vérifie les deux actions.
"""
import glob, json, os, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request, urllib.error

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp(prefix='crm-brouillons-')
DBF = os.path.join(T, 'crm.sqlite')
PROSPECTION = os.environ.get('CRM_PROSPECTION_DIR') or os.path.expanduser('~/Documents/Axion-prospection')
TOK = 'test-token-0123456789abcdef0123456789abcdef'

with socket.socket() as s_:
    s_.bind(('127.0.0.1', 0)); PORT = s_.getsockname()[1]

# Faux serveur IMAP (sans TLS) : LOGIN et APPEND en littéral, LIST avec un dossier marqué \Drafts
import re, socketserver, threading
IMAP = {'mot_de_passe': 'mot-de-passe-de-la-boite', 'deposes': [], 'logins': 0}


class FauxImap(socketserver.StreamRequestHandler):
    def handle(self):
        w = lambda t: (self.wfile.write(t.encode() + b'\r\n'), self.wfile.flush())
        w('* OK faux IMAP pret')
        while True:
            ligne = self.rfile.readline()
            if not ligne: return
            ligne = ligne.decode().rstrip('\r\n')
            tag, _, reste = ligne.partition(' ')
            m = re.search(r'\{(\d+)\}$', reste)
            litteral = None
            if m:
                w('+ ok'); litteral = self.rfile.read(int(m.group(1))).decode(); self.rfile.readline()
            cmd = reste.split(' ')[0].upper()
            if cmd == 'LOGIN':
                IMAP['logins'] += 1
                w(f'{tag} OK connecte' if litteral == IMAP['mot_de_passe'] and '"arthur.champagne@axionstudio.fr"' in reste else f'{tag} NO [AUTHENTICATIONFAILED] Invalid credentials')
            elif cmd == 'LIST':
                w('* LIST (\\HasNoChildren) "." "INBOX"'); w('* LIST (\\HasNoChildren \\Drafts) "." "INBOX.Drafts"')
                w('* LIST (\\HasNoChildren \\Sent) "." "INBOX.Sent"'); w(f'{tag} OK LIST fini')
            elif cmd == 'APPEND':
                IMAP['deposes'].append({'commande': reste, 'message': litteral}); w(f'{tag} OK [APPENDUID 1 1] range')
            elif cmd == 'LOGOUT':
                w('* BYE'); w(f'{tag} OK au revoir'); return
            else:
                w(f'{tag} BAD inconnu')


socketserver.ThreadingTCPServer.allow_reuse_address = True
imap_srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), FauxImap)
threading.Thread(target=imap_srv.serve_forever, daemon=True).start()

env = dict(os.environ, CRM_DB=DBF, CRM_MAIL_LOG=os.path.join(T, 'mails.txt'), CRM_MAIL_JOURNAL=os.path.join(T, 'journal.log'),
           CRM_SITE_URL=f'http://localhost:{PORT}', CRM_N8N_TOKEN=TOK, TMPDIR=T,
           CRM_IMAP_HOST='127.0.0.1', CRM_IMAP_PORT=str(imap_srv.server_address[1]), CRM_IMAP_SANS_TLS='1',
           CRM_IMAP_PASSWORD='mot-de-passe-de-la-boite')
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
    if cond:
        ok += 1; print('OK  ', nom)
    else:
        ko += 1; print('FAIL', nom, '->', str(got)[:600])


def n8n(data, jeton=TOK):
    h = {'Content-Type': 'application/json'}
    if jeton: h['X-Axion-Token'] = jeton
    r = urllib.request.Request(f'http://127.0.0.1:{PORT}/api/crm/n8n.php', data=json.dumps(data).encode(), headers=h, method='POST')
    try:
        with urllib.request.urlopen(r) as resp: return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        brut = e.read()
        try: return e.code, json.loads(brut or b'{}')
        except ValueError: return e.code, brut.decode(errors='replace')


def sql(q, p=()):
    c = sqlite3.connect(DBF)
    try: return c.execute(q, p).fetchall()
    finally: c.close()


SCRIPT = """# Contact : {nom}

## 1. Appel (45 secondes)
« Bonjour… »

## 4. E-mail

À{nb}: {a} (source : annuaire RGE). Non envoyé.

Objet{nb}: Un exemple de site pour {metier}

Bonjour,
Je suis Arthur.
Si vous ne souhaitez plus recevoir de message, répondez STOP.

Arthur Champagne-Forterre
"""
NB = ' '
ENTETE = 'siren;siret;nom;metier;naf;adresse;code_postal;commune;date_creation;presence_web;lien_presence;telephone_public;email_public;score;statut;date_dernier_contact;notes'


def ligne(siren, nom, email, statut='à contacter', score='3'):
    return f'{siren};;{nom};plomberie;;;95680;Montlignon;;aucune;;01 99 00 00 00;{email};{score};{statut};;'


try:
    # 0. Accès
    s, r = n8n({'action': 'brouillons-a-faire'}, jeton=None); check('sans jeton = 401', s == 401, (s, r))
    s, r = n8n({'action': 'brouillons-a-faire'}, jeton='faux'); check('mauvais jeton = 401', s == 401, (s, r))
    s, r = n8n({'action': 'brouillons-a-faire'}); check('base vide : aucune', s == 200 and r.get('prospects') == [], (s, r))

    # 1. Prospects d'essai
    csv = '\n'.join([ENTETE,
        ligne('111111111', 'Bon Plombier', 'bon@exemple.fr', score='5'),
        ligne('222222222', 'Sans Texte', 'sanstexte@exemple.fr'),
        ligne('333333333', 'Autre Adresse', 'vraie@exemple.fr'),
        ligne('444444444', 'Désinscrit', 'stop@exemple.fr', statut='désinscrit'),
        ligne('555555555', 'Sans Email', ''),
        ligne('666666666', 'À analyser', 'analyse@exemple.fr', statut='à analyser'),
        ligne('777777777', 'Sans Stop', 'sansstop@exemple.fr'),
        ligne('888888888', 'Moins bien noté', 'moins@exemple.fr', score='2'),
    ])
    scripts = {
        '111111111': SCRIPT.format(nom='Bon Plombier', a='bon@exemple.fr', metier='plombier', nb=NB),
        '222222222': '# Contact\n\n## 1. Appel\nBonjour.',
        '333333333': SCRIPT.format(nom='Autre Adresse', a='autre@exemple.fr', metier='plombier', nb=NB),
        '444444444': SCRIPT.format(nom='Désinscrit', a='stop@exemple.fr', metier='plombier', nb=NB),
        '666666666': SCRIPT.format(nom='À analyser', a='analyse@exemple.fr', metier='plombier', nb=NB),
        '777777777': SCRIPT.format(nom='Sans Stop', a='sansstop@exemple.fr', metier='plombier', nb=NB).replace('répondez STOP', 'répondez'),
        '888888888': SCRIPT.format(nom='Moins bien noté', a='moins@exemple.fr', metier='plombier', nb=' '),
    }
    s, r = n8n({'action': 'prospects', 'csv': csv, 'fiches': {}, 'scripts': scripts}); check('import d\'essai', s == 200 and r.get('ajoutes') == 8, (s, r))

    s, r = n8n({'action': 'brouillons-a-faire'})
    noms = [p['nom'] for p in r.get('prospects', [])]
    check('seulement les prospects prêts, mieux notés d\'abord', noms == ['Bon Plombier', 'Moins bien noté'], noms)
    check('sans texte et sans STOP comptés à part', r.get('sans_texte') == 2, r.get('sans_texte'))
    check('adresse différente du CRM écartée', r.get('adresse_differente') == 1, r.get('adresse_differente'))
    p = r['prospects'][0]
    check('objet extrait', p['objet'] == 'Un exemple de site pour plombier', p['objet'])
    check('message : paragraphes séparés, ancienne signature retirée', p['message'].startswith('Bonjour,\n\n') and p['message'].endswith('répondez STOP.') and 'Arthur Champagne-Forterre' not in p['message'], p['message'])
    check('message sans la ligne « À : »', 'annuaire RGE' not in p['message'], p['message'])
    check('adresse = celle du CRM', p['email'] == 'bon@exemple.fr', p)
    s, r = n8n({'action': 'brouillons-a-faire', 'limite': 1}); check('limite respectée', len(r.get('prospects', [])) == 1, r)

    # 2. Brouillon créé
    s, r = n8n({'action': 'brouillon-cree', 'id': p['id'], 'objet': p['objet']}); check('brouillon noté', s == 200 and r.get('deja') is False, (s, r))
    s, r = n8n({'action': 'brouillon-cree', 'id': p['id'], 'objet': p['objet']}); check('deuxième fois : sans doublon', s == 200 and r.get('deja') is True, (s, r))
    acts = sql("SELECT type, resultat FROM crm_activites WHERE entreprise_id = ? AND resume = 'Brouillon e-mail créé dans la boîte mail'", (p['id'],))
    check('historique : une activité e-mail avec l\'objet', len(acts) == 1 and acts[0][0] == 'email' and p['objet'] in acts[0][1], acts)
    taches = sql("SELECT titre, fait FROM crm_taches WHERE entreprise_id = ?", (p['id'],))
    check('tâche « Relire et envoyer » créée une fois', taches == [('Relire et envoyer le brouillon e-mail', 0)], taches)
    s, r = n8n({'action': 'brouillons-a-faire'})
    check('le prospect ne revient plus', [x['nom'] for x in r.get('prospects', [])] == ['Moins bien noté'], r.get('prospects'))
    s, r = n8n({'action': 'brouillon-cree', 'id': 999999}); check('prospect absent = 404', s == 404, (s, r))
    id_desinscrit = sql("SELECT id FROM crm_entreprises WHERE siren = '444444444'")[0][0]
    check('désinscrit jamais proposé', all(x['id'] != id_desinscrit for x in r.get('prospects', [])), r)

    # 3. Le site range lui-même les brouillons (action « brouillons »)
    IMAP['mot_de_passe'] = 'autre'
    s, r = n8n({'action': 'brouillons'}); check('mauvais mot de passe : 502 et message clair', s == 502 and 'connexion refusée' in r.get('erreur', ''), (s, r))
    check('le mot de passe n\'apparaît jamais dans la réponse', 'mot-de-passe-de-la-boite' not in json.dumps(r), r)
    s, r = n8n({'action': 'brouillons-a-faire'}); check('échec : rien n\'est noté, le prospect reste à faire', [x['nom'] for x in r['prospects']] == ['Moins bien noté'], r)
    IMAP['mot_de_passe'] = 'mot-de-passe-de-la-boite'
    s, r = n8n({'action': 'brouillons'})
    check('brouillon rangé dans le dossier marqué \\Drafts', s == 200 and r.get('crees') == 1 and r.get('dossier') == 'INBOX.Drafts' and r.get('erreurs') == [], (s, r))
    d = IMAP['deposes'][-1]
    check('rangé avec le drapeau \\Draft', d['commande'].startswith('APPEND "INBOX.Drafts" (\\Draft \\Seen)'), d['commande'])
    import email, email.policy
    msg = email.message_from_string(d['message'], policy=email.policy.default)
    check('destinataire = adresse du CRM', str(msg['To']).strip('<>') == 'moins@exemple.fr', msg['To'])
    check('expéditeur = arthur.champagne@axionstudio.fr', 'arthur.champagne@axionstudio.fr' in str(msg['From']) and 'Arthur' in str(msg['From']), msg['From'])
    check('objet en clair (accents compris)', str(msg['Subject']) == 'Un exemple de site pour plombier', msg['Subject'])
    corps = msg.get_content()
    check('texte complet : message, signature, puis STOP', corps.startswith('Bonjour,') and corps.index('Arthur Champagne-Forterre') < corps.index('STOP') and '06 48 61 23 50' in corps, corps)
    check('lignes terminées par CRLF', '\r\n' in d['message'] and '\n' not in d['message'].replace('\r\n', ''), repr(d['message'][:200]))
    id_moins = sql("SELECT id FROM crm_entreprises WHERE siren = '888888888'")[0][0]
    check('noté dans le CRM avec sa tâche', sql("SELECT COUNT(*) FROM crm_taches WHERE entreprise_id = ?", (id_moins,))[0][0] == 1)
    n_logins = IMAP['logins']
    s, r = n8n({'action': 'brouillons'}); check('rien à faire : aucun brouillon, aucune connexion', r.get('crees') == 0 and IMAP['logins'] == n_logins, (r, IMAP['logins']))

    # 4. Vraie prospection (lue, jamais modifiée)
    chemin = os.path.join(PROSPECTION, 'prospects.csv')
    if os.path.exists(chemin):
        lire = lambda d: {os.path.basename(f)[:-3]: open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(PROSPECTION, d, '*.md'))}
        s, r = n8n({'action': 'prospects', 'csv': open(chemin, encoding='utf-8').read(), 'fiches': lire('fiches'), 'scripts': lire('contacts')})
        check('import réel', s == 200, (s, r))
        s, r = n8n({'action': 'brouillons-a-faire', 'limite': 50})
        reels = [x for x in r.get('prospects', []) if x['nom'] not in ('Moins bien noté',)]
        print(f"     vraie prospection : {len(reels)} brouillon(s) prêt(s), {r.get('sans_texte')} sans texte, {r.get('adresse_differente')} adresse différente")
        check('vraie prospection : des brouillons prêts', len(reels) > 0, r)
        check('chaque brouillon a un objet, un message avec STOP et une adresse', all(x['objet'] and 'STOP' in x['message'] and '@' in x['email'] for x in reels), reels[:2])
        check('aucun message ne contient de section suivante (« ## »)', all('\n## ' not in x['message'] for x in reels), [x['nom'] for x in reels if '\n## ' in x['message']])
    else:
        print('     (pas de dossier de prospection : partie réelle sautée)')
finally:
    serveur.terminate()
    imap_srv.shutdown()

print(f'\n{ok} OK, {ko} échec(s)')
sys.exit(1 if ko else 0)

"""Maquettes personnalisées (_crm_maquettes.php ; import « maquettes » ; API publique public/api/maquette.php ; envoi automatique).

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-maquettes.py
Démarre `php -S` sur une base neuve, une fausse API Mail de Hostinger (aucun e-mail réel n'est envoyé) et une horloge simulée,
avec des prospects inventés. Vérifie : import valide et refusé (jeton mal formé, dossier inconnu, HTML, lien, champ trop long,
liste trop longue ou trop courte, champ inconnu ou manquant…), mise à jour tant qu'aucun e-mail n'est parti puis maquette figée
(jeton compris), jeton gardé tant qu'un e-mail en file porte le lien ; API publique (200, 404, no-store, noindex, limite par IP,
vue comptée, première vue → activité + tâche + alerte une seule fois, vues de l'administrateur et des robots non comptées) ;
envoi automatique réservé aux e-mails qui portent la maquette de l'entreprise, envoi à la main inchangé ; onglet E-mails et fiche.
"""
import copy, datetime, http.cookiejar, http.server, json, os, re, socket, sqlite3, subprocess, sys, tempfile, threading, time
import urllib.parse, urllib.request, urllib.error
from zoneinfo import ZoneInfo

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = tempfile.mkdtemp(prefix='crm-maquettes-')
DBF = os.path.join(T, 'crm.sqlite')
MAILS = os.path.join(T, 'mails.txt')
HORLOGE = os.path.join(T, 'horloge.txt')
TOK = 'test-token-0123456789abcdef0123456789abcdef'
CLE = 'cle-api-mail-de-test'
API = {'envois': []}
PARIS = ZoneInfo('Europe/Paris')
open(HORLOGE, 'w').write(str(int(datetime.datetime(2026, 12, 13, 11, 0, tzinfo=PARIS).timestamp())))   # dimanche : la file n'envoie rien


class FausseApi(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def repondre(self, code, data=None):
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.end_headers()
        if data is not None: self.wfile.write(json.dumps(data).encode())

    def do_GET(self):
        if self.headers.get('Authorization') != f'Bearer {CLE}': return self.repondre(401, {'error': 'Missing or invalid credentials.'})
        if self.path == '/api/v1/me': return self.repondre(200, {'data': {'mailboxes': [{'resourceId': 'ACtest', 'address': 'arthur.champagne@axionstudio.fr'}]}})
        self.repondre(404, {'error': 'introuvable'})

    def do_POST(self):
        corps = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        if not re.fullmatch(r'/api/v1/mailboxes/[^/]+/send', self.path): return self.repondre(404, {'error': 'introuvable'})
        API['envois'].append(corps); self.repondre(204)


api_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), FausseApi)
threading.Thread(target=api_srv.serve_forever, daemon=True).start()
with socket.socket() as s_:
    s_.bind(('127.0.0.1', 0)); PORT = s_.getsockname()[1]
SITE = f'http://127.0.0.1:{PORT}'
B = f'{SITE}/api/crm'
env = dict(os.environ, CRM_DB=DBF, CRM_MAIL_LOG=MAILS, CRM_MAIL_JOURNAL=os.path.join(T, 'journal.log'), CRM_SITE_URL=f'http://localhost:{PORT}',
           CRM_N8N_TOKEN=TOK, TMPDIR=T, CRM_HORLOGE_FICHIER=HORLOGE,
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


admin_op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
anonyme = urllib.request.build_opener()   # le prospect : aucun cookie


def req(url, data=None, methode=None, headers=None, op=admin_op):
    """Renvoie (statut, JSON, en-têtes)."""
    methode = methode or ('POST' if data is not None else 'GET')
    h = {'Content-Type': 'application/json', **(headers or {})}
    if methode != 'GET': h.setdefault('X-Requested-With', 'axion')
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers=h, method=methode)
    try:
        with op.open(r) as resp: return resp.status, json.loads(resp.read() or b'{}'), resp.headers
    except urllib.error.HTTPError as e:
        brut = e.read()
        try: return e.code, json.loads(brut or b'{}'), e.headers
        except ValueError: return e.code, brut.decode(errors='replace'), e.headers


crm = lambda m, chemin, data=None: req(f'{B}/crm.php?' + urllib.parse.urlencode({'p': chemin}), data, m)[:2]
n8n = lambda corps: req(f'{B}/n8n.php', corps, headers={'X-Axion-Token': TOK})[:2]
IP = {'n': 10}


def publique(jeton, ip=None, ua='Mozilla/5.0 (Macintosh) Safari/605', op=anonyme, methode='GET', brut=None):
    """Appel de l'API publique comme le ferait perso.js, depuis une adresse IP publique (inventée)."""
    q = brut if brut is not None else urllib.parse.urlencode({'t': jeton})
    return req(f'{SITE}/api/maquette.php?{q}', None, methode, {'X-Forwarded-For': ip or '81.2.69.10', 'User-Agent': ua}, op)


def sql(q, p=()):
    c = sqlite3.connect(DBF)
    try:
        r = c.execute(q, p).fetchall(); c.commit(); return r
    finally:
        c.close()


def jeton(n):
    return format(n, '024x')


def maquette(j, dossier='verrance-vitrerie', nom='Vitrerie Exemple'):
    """Maquette valide, données inventées (typographie : U+00A0 avant « : », U+202F avant « ? »)."""
    return {
        'version': 1, 'jeton': j, 'dossier': dossier,
        'entreprise': {'nom': nom, 'metier': 'Fenêtres, volets et portes', 'commune': 'Exempleville', 'departement': "Val-d'Oise",
                       'telephone': '01 23 45 67 89', 'zone': ['Ville A', 'Ville B', 'Ville C', 'Ville D', 'Ville E']},
        'titre_page': f'{nom} · Fenêtres, volets et portes à Exempleville',
        'hero': {'surtitre': 'Menuiserie extérieure · Exempleville', 'titre': 'Des fenêtres qui ferment bien, posées proprement.',
                 'texte': 'Pose et remplacement de fenêtres, volets et portes. Pour les particuliers d’Exempleville et des environs.'},
        'prestations': [{'titre': f'Prestation {i}', 'texte': f'Description générale de la prestation {i}.'} for i in range(1, 4)],
        'atouts': ['Intervient à Exempleville et alentours', 'Devis sur place'],
        'etapes': [{'titre': f'Étape {i}', 'texte': f'Ce qui se passe à l’étape {i}.'} for i in range(1, 4)],
        'faq': [{'q': f'Question {i} ?', 'r': 'Cela dépend du chantier : nous en parlons ensemble.'} for i in range(1, 4)],
        'cta': 'Demander un devis',
    }


SCRIPT = "## 4. E-mail\n\nÀ : {a}\n\nObjet : Une maquette pour vous\n\nBonjour,\n{corps}\nSi vous ne souhaitez plus recevoir de message, répondez STOP.\n\nArthur"
ENTETE = 'siren;nom;metier;commune;email_public;score;statut'
LIEN = lambda dossier, j: f'https://axionstudio.fr/demos/{dossier}/?pour={j}'
J = {n: jeton(0xa0000 + n) for n in range(1, 30)}
PROSPECTS = [  # siren, nom, adresse, texte de l'e-mail
    ('300000001', 'Fenestra Test', 'fenestra@exemple.fr', f'J’ai préparé une maquette : {LIEN("verrance-vitrerie", J[1])}'),
    ('300000002', 'Invalides', 'invalides@exemple.fr', 'Bonjour.'),
    ('300000007', 'Auto Bon', 'autobon@exemple.fr', f'Votre maquette : {LIEN("verrance-vitrerie", J[7])}.'),
    ('300000008', 'Auto Autre jeton', 'autre@exemple.fr', f'Votre maquette : {LIEN("verrance-vitrerie", J[1])}'),
    ('300000009', 'Auto Sans maquette', 'sansmaq@exemple.fr', f'Votre maquette : {LIEN("seuil", J[9])}'),
    ('300000010', 'Auto Autre dossier', 'dossier@exemple.fr', f'Votre maquette : {LIEN("flux-plomberie", J[10])}'),
    ('300000011', 'Démo simple', 'simple@exemple.fr', 'Un exemple : https://axionstudio.fr/demos/seuil/'),
    ('300000012', 'Auto Deux liens', 'deuxliens@exemple.fr', f'Votre maquette : {LIEN("seuil", J[12])} ou https://axionstudio.fr/demos/seuil/'),
]
CSV = '\n'.join([ENTETE] + [f'{s_};{nom};menuiserie;Exempleville;{a};4;à contacter' for s_, nom, a, _ in PROSPECTS])
SCRIPTS = {s_: SCRIPT.format(a=a, corps=c_) for s_, nom, a, c_ in PROSPECTS}


def importer(maquettes, scripts=None, avec_maquettes=True):
    corps = {'action': 'prospects', 'csv': CSV, 'fiches': {}, 'scripts': scripts or SCRIPTS}
    if avec_maquettes: corps['maquettes'] = maquettes
    return n8n(corps)


def refus_de(r, siren):
    return [x['raison'] for x in (r.get('maquettes') or {}).get('refusees', []) if x['siren'] == siren]


try:
    req(f'{B}/auth.php', {'action': 'oubli', 'email': 'arthur.champagne@icloud.com'})
    lien = re.findall(r'lien=([a-f0-9]{64})', open(MAILS, encoding='utf-8').read())[-1]
    s, r, _ = req(f'{B}/auth.php', {'action': 'activer', 'lien': lien, 'password': 'motdepasse-admin-1'})
    check('connexion administrateur', r.get('user', {}).get('role') == 'admin', r)

    # ───────────── Import ─────────────
    s, r = importer({}, avec_maquettes=False)
    check('import sans « maquettes » : bilan d’avant, inchangé', s == 200 and r.get('ajoutes') == len(PROSPECTS) and 'maquettes' not in r, r)
    ID = {nom: i for nom, i in sql('SELECT nom, id FROM crm_entreprises')}

    html = maquette(J[4]); html['hero']['texte'] = 'Nous posons des <b>fenêtres</b>.'
    s, r = importer({
        '300000001': maquette(J[1], nom='Fenestra Test'),
        '300000007': maquette(J[7], nom='Auto Bon'),
        '300000008': maquette(J[8]),
        '300000010': maquette(J[10], dossier='seuil'),
        '300000012': maquette(J[12], dossier='seuil'),
        '300000002': html,
        '300000003': maquette(J[3]),                       # siren absent du CSV et du CRM
        '999999999': maquette(J[2]),
        'pas-un-siren': maquette(J[2]),
    })
    m = r.get('maquettes', {})
    check('import : 5 maquettes enregistrées', s == 200 and m.get('enregistrees') == 5 and m.get('inchangees') == 0, r)
    check('import : HTML dans un texte refusé (raison dans le bilan)', any('hero.texte' in x and 'HTML' in x for x in refus_de(r, '300000002')), m)
    check('import : entreprise inconnue refusée', any('inconnue' in x for x in refus_de(r, '999999999')) and refus_de(r, '300000003'), m)
    check('import : nom de fichier invalide refusé', any('invalide' in x['raison'] for x in m.get('refusees', []) if x['siren'] == 'pas-un-siren'), m)
    check('import : bilan des prospects toujours là', r.get('inchanges') == len(PROSPECTS), r)
    rangee = sql('SELECT jeton, dossier, contenu, vues FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))
    contenu = json.loads(rangee[0][2]) if rangee else {}
    check('maquette enregistrée : jeton, dossier, contenu sans le jeton', rangee and rangee[0][0] == J[1] and rangee[0][1] == 'verrance-vitrerie'
          and 'jeton' not in contenu and contenu['entreprise']['nom'] == 'Fenestra Test' and rangee[0][3] == 0, rangee)
    check('typographie française gardée (U+00A0, U+202F)', ' ?' in contenu['faq'][0]['q'] and ' :' in contenu['faq'][0]['r'], contenu.get('faq'))
    check('import noté dans l’historique', sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume = 'Maquette personnalisée enregistrée (import)'", (ID['Fenestra Test'],))[0][0] == 1)

    # Validation stricte : chaque fichier invalide est refusé en entier, avec sa raison
    def variante(modif):
        m_ = maquette(J[2]); modif(m_); return m_
    def poser(chemin, valeur):
        def f(m_):
            o = m_
            for k in chemin[:-1]: o = o[k]
            o[chemin[-1]] = valeur
        return f
    def retirer(chemin):
        def f(m_):
            o = m_
            for k in chemin[:-1]: o = o[k]
            del o[chemin[-1]]
        return f
    CAS = [
        ('jeton en majuscules', poser(['jeton'], J[2].upper().replace('0', 'A')), 'jeton'),
        ('jeton de 23 caractères', poser(['jeton'], J[2][:23]), 'jeton'),
        ('jeton qui n’est pas un texte', poser(['jeton'], 12345), 'jeton'),
        ('dossier inconnu', poser(['dossier'], 'nexiste-pas'), 'dossier'),
        ('dossier _lib', poser(['dossier'], '_lib'), 'dossier'),
        ('dossier avec ../', poser(['dossier'], '../seuil'), 'dossier'),
        ('entité HTML', poser(['cta'], 'Devis &amp; conseil'), 'HTML'),
        ('lien dans un texte', poser(['atouts'], ['Voir https://exemple.fr', 'Devis sur place']), 'lien'),
        ('adresse e-mail dans un texte', poser(['atouts'], ['Écrivez à contact@exemple.fr', 'Devis sur place']), 'lien'),
        ('retour à la ligne', poser(['hero', 'surtitre'], 'Menuiserie\nExempleville'), 'invisible'),
        ('champ trop long (titre de 71 caractères)', poser(['hero', 'titre'], 'x' * 71), '71 caractères, 70 au plus'),
        ('prestation trop longue', poser(['prestations', 0, 'texte'], 'y' * 201), 'prestations[0].texte'),
        ('liste trop longue (7 prestations)', poser(['prestations'], [{'titre': 'A', 'texte': 'B'}] * 7), '7 élément(s), de 3 à 6'),
        ('liste trop courte (2 étapes)', poser(['etapes'], [{'titre': 'A', 'texte': 'B'}] * 2), 'etapes'),
        ('zone de 3 communes', poser(['entreprise', 'zone'], ['A', 'B', 'C']), 'entreprise.zone'),
        ('zone de 11 communes', poser(['entreprise', 'zone'], ['A'] * 11), 'entreprise.zone'),
        ('5 atouts', poser(['atouts'], ['A'] * 5), 'atouts'),
        ('métier d’un seul mot', poser(['entreprise', 'metier'], 'Vitrier'), 'mot'),
        ('champ inconnu', poser(['avis'], ['Super !']), 'champ inconnu'),
        ('champ inconnu dans une prestation', poser(['prestations', 0, 'prix'], '100'), 'champ inconnu'),
        ('champ manquant (cta)', retirer(['cta']), 'cta : champ manquant'),
        ('question sans réponse', retirer(['faq', 1, 'r']), 'faq[1].r'),
        ('texte vide', poser(['hero', 'texte'], '   '), 'vide'),
        ('version 2', poser(['version'], 2), 'version'),
        ('téléphone invalide', poser(['entreprise', 'telephone'], '12'), 'telephone'),
        ('liste à la place d’un objet', poser(['hero'], ['a', 'b', 'c']), 'hero'),
    ]
    for nom, modif, attendu in CAS:
        s, r = importer({'300000002': variante(modif)})
        raisons = refus_de(r, '300000002')
        check(f'refusé : {nom}', s == 200 and r['maquettes']['enregistrees'] == 0 and any(attendu in x for x in raisons), (s, raisons or r))
    check('aucune maquette enregistrée pour les fichiers invalides', sql('SELECT COUNT(*) FROM crm_maquettes WHERE entreprise_id = ?', (ID['Invalides'],))[0][0] == 0)
    s, r = importer({'300000002': variante(retirer(['entreprise', 'telephone']))})
    check('téléphone facultatif : absent accepté', r['maquettes']['enregistrees'] == 1, r)
    sql('DELETE FROM crm_maquettes WHERE entreprise_id = ?', (ID['Invalides'],))
    s, r = importer({'300000002': variante(poser(['jeton'], J[1]))})
    check('jeton d’une autre entreprise refusé', any('déjà utilisé' in x for x in refus_de(r, '300000002')), r)
    s, r = importer('pas un objet')
    check('« maquettes » mal formé : 422', s == 422 and 'maquettes' in r.get('fields', {}), (s, r))
    s, r, _ = req(f'{B}/crm.php?p=/import/prospects', {'csv': CSV, 'maquettes': {'300000002': html}})
    check('même import depuis l’administration', s == 200 and any('HTML' in x for x in refus_de(r, '300000002')), (s, r))

    # Mise à jour tant qu'aucun e-mail n'est parti
    s, r = importer({'300000001': maquette(J[1], nom='Fenestra Test')})
    check('réimport identique : inchangée', r['maquettes'] == {'enregistrees': 0, 'inchangees': 1, 'figees': 0, 'refusees': []}, r.get('maquettes'))
    m1 = maquette(J[1], nom='Fenestra Test'); m1['hero']['titre'] = 'Des fenêtres posées avec soin.'
    s, r = importer({'300000001': m1})
    check('avant envoi : contenu mis à jour', r['maquettes']['enregistrees'] == 1
          and json.loads(sql('SELECT contenu FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0][0])['hero']['titre'] == 'Des fenêtres posées avec soin.', r)
    m1b = copy.deepcopy(m1); m1b['jeton'] = J[21]; m1b['dossier'] = 'seuil'
    SCRIPTS['300000001'] = SCRIPT.format(a='fenestra@exemple.fr', corps=f'J’ai préparé une maquette : {LIEN("seuil", J[21])}')   # texte de l'e-mail suivi
    s, r = importer({'300000001': m1b})
    check('avant envoi : nouveau jeton et nouveau dossier acceptés', r['maquettes']['enregistrees'] == 1
          and sql('SELECT jeton, dossier FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0] == (J[21], 'seuil'), r)

    # ───────────── API publique ─────────────
    s, r, h = publique(J[21])
    check('API : 200 { ok, dossier, contenu }', s == 200 and r.get('ok') is True and r.get('dossier') == 'seuil'
          and r.get('contenu', {}).get('entreprise', {}).get('nom') == 'Fenestra Test', (s, r))
    check('API : jamais le jeton dans le contenu', J[21] not in json.dumps(r), r)
    check('API : Cache-Control no-store', 'no-store' in (h.get('Cache-Control') or ''), h.get('Cache-Control'))
    check('API : X-Robots-Tag noindex', 'noindex' in (h.get('X-Robots-Tag') or ''), h.get('X-Robots-Tag'))
    check('API : JSON', (h.get('Content-Type') or '').startswith('application/json'), h.get('Content-Type'))
    taches = lambda: sql("SELECT titre, echeance, priorite FROM crm_taches WHERE entreprise_id = ? AND titre LIKE 'Appeler%'", (ID['Fenestra Test'],))
    activites = lambda: sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume = 'A ouvert sa maquette'", (ID['Fenestra Test'],))[0][0]
    vues = lambda: sql('SELECT vues, premiere_vue, derniere_vue FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0]
    alertes = lambda: open(MAILS, encoding='utf-8').read().count('Maquette ouverte')
    check('première vue comptée', vues()[0] == 1 and vues()[1] and vues()[2], vues())
    check('première vue : activité « A ouvert sa maquette »', activites() == 1)
    t = taches()
    check('première vue : tâche du jour « Appeler Fenestra Test : il a ouvert sa maquette », priorité haute',
          len(t) == 1 and t[0][0] == 'Appeler Fenestra Test : il a ouvert sa maquette' and t[0][1] == datetime.date.today().isoformat() and t[0][2] == 1, t)
    time.sleep(0.3)
    check('première vue : alerte e-mail à email_alertes', alertes() == 1 and 'contact@axionstudio.fr' in open(MAILS, encoding='utf-8').read().split('Maquette ouverte')[0][-200:], alertes())
    s, r, _ = publique(J[21], ip='81.2.69.11')
    time.sleep(0.3)
    check('deuxième vue : comptée, sans nouvelle activité, tâche ni alerte', s == 200 and vues()[0] == 2 and activites() == 1 and len(taches()) == 1 and alertes() == 1, (vues(), activites(), taches()))
    s, r, _ = publique(J[21], op=admin_op)
    check('vue de l’administrateur connecté : contenu servi, non comptée', s == 200 and r.get('ok') and vues()[0] == 2, (s, vues()))
    s, r, _ = publique(J[21], ua='Mozilla/5.0 (compatible; Googlebot/2.1)')
    s2, r2, _ = publique(J[21], ua='Mozilla/5.0 HeadlessChrome/120')
    check('robots (Googlebot, navigateur sans écran) : non comptés', s == 200 and s2 == 200 and vues()[0] == 2, vues())
    for nom, kw in [('jeton inconnu', {'jeton': J[29]}), ('ancien jeton remplacé', {'jeton': J[1]}), ('jeton en majuscules', {'jeton': J[21].upper()}),
                    ('jeton trop court', {'jeton': J[21][:23]}), ('sans jeton', {'jeton': '', 'brut': ''}), ('jeton en tableau', {'jeton': '', 'brut': 't[]=' + J[21]})]:
        s, r, h = publique(**kw)
        check(f'API : 404 {{ok:false}} ({nom})', s == 404 and r == {'ok': False} and 'no-store' in (h.get('Cache-Control') or ''), (s, r))
    s, r, _ = publique(J[21], methode='POST')
    check('API : POST refusé (405)', s == 405, (s, r))
    check('404 et 405 : rien de compté', vues()[0] == 2, vues())
    s, r = crm('GET', f"/entreprises/{ID['Fenestra Test']}")
    mq = r.get('maquette') or {}
    check('fiche : maquette (adresse, 2 ouvertures, dernière)', mq.get('url') == f'/maquette/{J[21]}/' and mq.get('vues') == 2 and mq.get('derniere_vue'), mq)
    s, r = crm('GET', f"/entreprises/{ID['Démo simple']}")
    check('fiche sans maquette : null', s == 200 and r.get('maquette') is None, r.get('maquette'))

    # Prospect désinscrit qui ouvre sa maquette : noté, mais ni tâche d'appel ni alerte
    sql("UPDATE crm_entreprises SET statut_prospection = 'désinscrit' WHERE id = ?", (ID['Auto Autre jeton'],))
    s, r, _ = publique(J[8], ip='81.2.69.12')
    time.sleep(0.3)
    check('désinscrit : vue notée, pas de tâche « Appeler », pas d’alerte', s == 200
          and sql("SELECT COUNT(*) FROM crm_taches WHERE entreprise_id = ?", (ID['Auto Autre jeton'],))[0][0] == 0 and alertes() == 1
          and sql("SELECT COUNT(*) FROM crm_activites WHERE entreprise_id = ? AND resume = 'A ouvert sa maquette'", (ID['Auto Autre jeton'],))[0][0] == 1)
    sql("UPDATE crm_entreprises SET statut_prospection = 'à contacter' WHERE id = ?", (ID['Auto Autre jeton'],))
    s, r = importer({'300000008': maquette(J[8])})
    check('import : la fiche ressortie de « désinscrit » à la main garde sa maquette', r['maquettes']['inchangees'] == 1, r.get('maquettes'))

    # ───────────── Onglet E-mails ─────────────
    s, r = crm('GET', '/emails-prospection')
    liens = {p['nom']: p.get('maquette') for p in r.get('prospects', [])}
    check('onglet E-mails : lien « Voir la maquette » quand elle existe', liens.get('Auto Bon') == f'/maquette/{J[7]}/'
          and liens.get('Démo simple', 'absent') is None and 'Démo simple' in liens, liens)

    # ───────────── Contrôle avant mise en file ─────────────
    s, r = crm('POST', '/envoi-file', {'ids': [ID['Démo simple'], ID['Auto Sans maquette'], ID['Auto Autre jeton']], 'simuler': True})
    check('à la main : lien de démo simple et lien « ?pour= » acceptés (inchangé)', len(r.get('acceptes', [])) == 3 and not r.get('refuses'), r)
    crm('PUT', '/parametres', {'envoi_auto': 'oui'})
    s, v = crm('GET', '/envoi-file')
    refus = {x['nom']: x['raison'] for x in v.get('auto', {}).get('refuses', [])}
    for nom in ['Auto Sans maquette', 'Auto Autre jeton', 'Auto Autre dossier', 'Auto Deux liens']:
        check(f'automatique : « {nom} » refusé (Maquette personnalisée manquante)', refus.get(nom, '').startswith('Maquette personnalisée manquante'), refus)
    check('automatique : lien de démo simple refusé', 'Démo simple' in refus and refus['Démo simple'].startswith('Maquette personnalisée manquante'), refus)
    check('automatique : la bonne maquette passe', 'Auto Bon' not in refus and 'Fenestra Test' not in refus, refus)
    s, r = n8n({'action': 'envoi-file'})
    en_file = {n for (n,) in sql("SELECT e.nom FROM crm_envois_file f JOIN crm_entreprises e ON e.id = f.entreprise_id WHERE f.origine = 'auto' AND f.statut = 'en_attente'")}
    check('passage : seuls les e-mails avec leur maquette entrent en file', en_file == {'Auto Bon', 'Fenestra Test'}, (en_file, r))
    check('dimanche : rien n’est parti', API['envois'] == [] and r.get('etat') == 'hors_horaires', r)
    # La maquette arrive après le refus (même texte) : réexaminé tout de suite
    s, r = importer({'300000009': maquette(J[9], dossier='seuil')})
    s, r = n8n({'action': 'envoi-file'})
    check('maquette importée après un refus : l’e-mail entre en file', r.get('auto', {}).get('mis_en_file') == 1
          and sql("SELECT COUNT(*) FROM crm_envois_file WHERE entreprise_id = ? AND statut = 'en_attente'", (ID['Auto Sans maquette'],))[0][0] == 1, r)

    # Tant qu'un e-mail en file porte le lien : jeton et dossier gardés, le contenu peut encore changer
    m7 = maquette(J[22], nom='Auto Bon')
    s, r = importer({'300000007': m7})
    check('e-mail en file : nouveau jeton refusé', any('en file' in x for x in refus_de(r, '300000007'))
          and sql('SELECT jeton FROM crm_maquettes WHERE entreprise_id = ?', (ID['Auto Bon'],))[0][0] == J[7], r.get('maquettes'))
    m7 = maquette(J[7], nom='Auto Bon'); m7['cta'] = 'Être rappelé'
    s, r = importer({'300000007': m7})
    check('e-mail en file : contenu mis à jour, même jeton', r['maquettes']['enregistrees'] == 1, r.get('maquettes'))
    crm('PUT', '/parametres', {'envoi_auto': 'non'})

    # Après l'envoi : maquette figée, jeton compris
    s, p = crm('GET', '/emails-prospection')
    p1 = next(x for x in p['prospects'] if x['nom'] == 'Fenestra Test')
    s, r = crm('POST', f"/emails-prospection/{ID['Fenestra Test']}/envoyer", {'objet': p1['objet'], 'message': p1['message']})
    check('e-mail envoyé à la main (fausse API) avec le lien de la maquette', s == 200 and f'?pour={J[21]}' in API['envois'][-1].get('text', ''), (s, r))
    avant = sql('SELECT jeton, dossier, contenu FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0]
    m1c = copy.deepcopy(m1b); m1c['hero']['titre'] = 'Titre changé après envoi.'
    s, r = importer({'300000001': m1c})
    check('après envoi : contenu figé', r['maquettes'] == {'enregistrees': 0, 'inchangees': 0, 'figees': 1, 'refusees': []}
          and sql('SELECT jeton, dossier, contenu FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0] == avant, r.get('maquettes'))
    m1d = copy.deepcopy(m1b); m1d['jeton'] = J[23]
    s, r = importer({'300000001': m1d})
    check('après envoi : jeton jamais changé', r['maquettes']['figees'] == 1 and sql('SELECT jeton FROM crm_maquettes WHERE entreprise_id = ?', (ID['Fenestra Test'],))[0][0] == J[21], r.get('maquettes'))
    s, r, _ = publique(J[21], ip='81.2.69.13')
    check('après envoi : le lien envoyé marche toujours', s == 200 and r['contenu']['hero']['titre'] == 'Des fenêtres posées avec soin.', (s, r))

    # ───────────── Limite de fréquence par adresse IP ─────────────
    codes = [publique(J[29], ip='81.2.69.99')[0] for _ in range(60)]
    s, r, h = publique(J[21], ip='81.2.69.99')
    check('limite : 60 appels par heure, le 61e refusé (429)', set(codes) == {404} and s == 429 and r == {'ok': False}, (set(codes), s, r))
    s, r, _ = publique(J[21], ip='81.2.69.98')
    check('limite : une autre adresse IP n’est pas bloquée', s == 200, s)

    # ───────────── Adresse propre /maquette/<jeton>/ (api/maquette-page.php) ─────────────
    def page_html(jt):
        try:
            with anonyme.open(f'{SITE}/api/maquette-page.php?t={jt}') as resp: return resp.status, resp.read().decode()
        except urllib.error.HTTPError as e: return e.code, ''
    s, page = page_html(J[7])
    check('page propre : 200, jeton dans la balise meta', s == 200 and f'<meta name="axion-maquette" content="{J[7]}">' in page, (s, page[:300]))
    check('page propre : titre de l’onglet déjà personnalisé, sans le nom de la démo', re.search(r'<title[^>]*>([^<]*)</title>', page) and 'Verrance' not in re.search(r'<title[^>]*>([^<]*)</title>', page).group(1), re.findall(r'<title[^>]*>[^<]*', page))
    check('page propre : fichiers en adresses absolues', '/demos/verrance-vitrerie/style.css' in page and '/demos/_lib/perso.js' in page and 'src="img-' not in page and 'href="style.css' not in page, re.findall(r'(?:src|href)="[^"#/][^"]*"', page)[:8])
    s, _ = page_html('ffffffffffffffffffffffff')
    check('page propre : jeton inconnu → 404', s == 404, s)
    s, _ = page_html('pas-un-jeton')
    check('page propre : jeton mal formé → 404', s == 404, s)
    ht = open(os.path.join(RACINE, 'public', '.htaccess'), encoding='utf-8').read()
    check('.htaccess : /maquette/<jeton>/ → api/maquette-page.php', 'RewriteRule ^maquette/([0-9a-f]{24})/?$ /api/maquette-page.php?t=$1 [L]' in ht)
    code = ("require 'public/api/crm/_crm.php'; require 'public/api/crm/_crm_schema.php'; require 'public/api/crm/_crm_maquettes.php';"
            "$id = (int) crm_db()->query(\"SELECT entreprise_id FROM crm_maquettes WHERE jeton = '" + J[7] + "'\")->fetchColumn();"
            "echo json_encode([crm_maq_controle_auto($id, 'Objet', 'Votre maquette : https://axionstudio.fr/maquette/" + J[7] + "/ .'),"
            " crm_maq_controle_auto($id, 'Objet', 'Votre maquette : https://axionstudio.fr/maquette/" + J[1] + "/')]);")
    sortie = subprocess.run(['php', '-r', code], cwd=RACINE, env=env, capture_output=True, text=True).stdout
    res = json.loads(sortie[sortie.find('['):]) if '[' in sortie else ['?', '?']
    check('envoi automatique : adresse propre de SA maquette acceptée', res[0] == '', res)
    check('envoi automatique : adresse propre d’une autre maquette refusée', res[1].startswith('Maquette personnalisée manquante'), res)

    # ───────────── .htaccess : l'API publique passe, le module interne est refusé, pas de cache longue durée ─────────────
    ht = open(os.path.join(RACINE, 'public', '.htaccess'), encoding='utf-8').read()
    motif = re.search(r'<FilesMatch "(\^\(axion-config[^"]+)">\s*Require all denied', ht).group(1)
    check('.htaccess : maquette.php accessible, _crm_maquettes.php refusé', not re.match(motif, 'maquette.php') and re.match(motif, '_crm_maquettes.php'), motif)
    caches = re.findall(r'<FilesMatch "([^"]+)">\s*Header set Cache-Control', ht)
    check('.htaccess : aucune règle de cache ne vise les .php', caches and not any(re.search(c, 'maquette.php') for c in caches), caches)

    log = open(os.path.join(T, 'php.log')).read()
    check('aucune erreur PHP', 'Fatal' not in log and 'Warning' not in log and 'Deprecated' not in log, log[-800:])
finally:
    serveur.terminate(); api_srv.shutdown()

print(f'\n{ok} OK, {ko} échec(s)')
sys.exit(1 if ko else 0)

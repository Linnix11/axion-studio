"""Routes « Relation » du CRM (public/api/crm/_crm_relation.php, contrat : docs/crm-admin.md) sur un serveur PHP de test.

Lancement (depuis la racine du dépôt) :  python3 scripts/test-crm-relation.py
Le script démarre lui-même `php -S 127.0.0.1:<port> -t public` avec une base neuve (CRM_DB, CRM_MAIL_LOG… dans un dossier
temporaire, ou dans CRM_TEST_DIR s'il est fourni) puis l'arrête. Port : CRM_TEST_PORT, sinon un port libre.
L'import réel lit ~/Documents/Axion-prospection (ou CRM_PROSPECTION_DIR) sans rien y écrire.
"""
import csv, glob, http.cookiejar, io, json, os, re, socket, sqlite3, subprocess, sys, tempfile, time
import urllib.parse, urllib.request, urllib.error

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.environ.get('CRM_TEST_DIR') or tempfile.mkdtemp(prefix='crm-relation-')
os.makedirs(T, exist_ok=True)
for f in ('crm.sqlite', 'mails.txt', 'journal.log'):
    if os.path.exists(os.path.join(T, f)):
        os.remove(os.path.join(T, f))
DBF = os.path.join(T, 'crm.sqlite')
PROSPECTION = os.environ.get('CRM_PROSPECTION_DIR') or os.path.expanduser('~/Documents/Axion-prospection')


def port_libre():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


PORT = int(os.environ.get('CRM_TEST_PORT') or port_libre())
B = f'http://127.0.0.1:{PORT}/api/crm'
env = dict(os.environ, CRM_DB=DBF, CRM_MAIL_LOG=os.path.join(T, 'mails.txt'), CRM_MAIL_JOURNAL=os.path.join(T, 'journal.log'),
           CRM_SITE_URL=f'http://localhost:{PORT}', CRM_N8N_TOKEN='test-token-0123456789abcdef0123456789abcdef',
           TMPDIR=T)   # compteurs anti-abus (hit_limit) propres à ce test : pas de 429 d'un essai à l'autre
env.pop('CRM_SMTP_PASSWORD', None)
serveur = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORT}', '-t', 'public'], cwd=RACINE, env=env,
                           stdout=subprocess.DEVNULL, stderr=open(os.path.join(T, 'php.log'), 'w'))
for _ in range(50):
    try:
        socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
    except OSError:
        time.sleep(0.1)

ok = ko = 0


class Client:
    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def req(self, path, data=None, methode=None, axion=True):
        methode = methode or ('POST' if data is not None else 'GET')
        h = {'Content-Type': 'application/json'}
        if axion and methode != 'GET':
            h['X-Requested-With'] = 'axion'
        body = json.dumps(data).encode() if data is not None else (b'{}' if methode != 'GET' else None)
        r = urllib.request.Request(B + path, data=body, headers=h, method=methode)
        try:
            with self.op.open(r) as resp:
                return resp.status, json.loads(resp.read() or b'{}')
        except urllib.error.HTTPError as e:
            brut = e.read()
            try:
                return e.code, json.loads(brut or b'{}')
            except ValueError:
                return e.code, brut.decode(errors='replace')

    # Raccourcis pour crm.php?p=…
    def crm(self, methode, chemin, data=None, axion=True, **query):
        qs = urllib.parse.urlencode({'p': chemin, **query})
        return self.req('/crm.php?' + qs, data, methode, axion)


def check(nom, cond, got=None):
    global ok, ko
    if cond:
        ok += 1; print('OK  ', nom)
    else:
        ko += 1; print('FAIL', nom, '->', str(got)[:600])


def last_link():
    txt = open(os.path.join(T, 'mails.txt'), encoding='utf-8').read()
    return re.findall(r'lien=([a-f0-9]{64})', txt)[-1]


def sql(requete, params=()):
    c = sqlite3.connect(DBF)
    try:
        r = c.execute(requete, params).fetchall(); c.commit(); return r
    finally:
        c.close()


try:
    anon, admin = Client(), Client()

    # 0. Accès
    s, r = anon.crm('GET', '/entreprises'); check('sans session = 401', s == 401, (s, r))
    anon.req('/auth.php', {'action': 'oubli', 'email': 'arthur.champagne@icloud.com'})
    s, r = admin.req('/auth.php', {'action': 'activer', 'lien': last_link(), 'password': 'motdepasse-admin-1'})
    check('connexion admin par lien', r.get('user', {}).get('role') == 'admin', r)
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Sans en-tête'}, axion=False); check('écriture sans en-tête = 403', s == 403, (s, r))
    s, r = admin.crm('GET', '/rien'); check('route inconnue = 404', s == 404, (s, r))
    s, r = admin.crm('GET', '/entreprises/abc'); check('identifiant invalide = 404', s == 404, (s, r))
    s, r = admin.crm('GET', '/entreprises/9999'); check('entreprise absente = 404 avec message', s == 404 and r.get('message'), (s, r))

    # 1. Entreprises
    s, r = admin.crm('POST', '/entreprises', {'nom': '', 'email': 'pas-un-email', 'siren': '12', 'score': 9, 'code_postal': '95', 'type': 'x'})
    check('création : 422 et champs signalés', s == 422 and set(r.get('fields', {})) >= {'nom', 'email', 'siren', 'score', 'code_postal', 'type'}, r)
    check('message en français, typographie (U+00A0 avant « : »)', ' :' in r['fields']['email'], r['fields'].get('email'))
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Garage Dupont', 'siren': '123 456 789', 'metier': 'garage', 'commune': 'Montlignon',
                                             'telephone': '01 23 45 67 89', 'email': 'Contact@Garage.fr', 'score': '4', 'source': 'salon'})
    E1 = r.get('id')
    check('création entreprise', s == 200 and r.get('siren') == '123456789' and r.get('score') == 4 and r.get('email') == 'contact@garage.fr', r)
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Doublon', 'siren': '123456789'}); check('SIREN en double = 422', s == 422 and 'siren' in r.get('fields', {}), r)
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Fleuriste Rose', 'commune': 'Eaubonne', 'type': 'partenaire'}); E2 = r.get('id')
    s, r = admin.crm('GET', '/entreprises'); check('liste', s == 200 and isinstance(r, list) and len(r) == 2, r)
    check('liste : nb_affaires et prochaine_tache', all('nb_affaires' in x and 'prochaine_tache' in x for x in r), r)
    s, r = admin.crm('GET', '/entreprises', q='montl'); check('liste : recherche q', [x['id'] for x in r] == [E1], r)
    s, r = admin.crm('GET', '/entreprises', q='50%'); check('liste : % échappé', r == [], r)
    s, r = admin.crm('GET', '/entreprises', type='partenaire'); check('liste : filtre type', [x['id'] for x in r] == [E2], r)
    s, r = admin.crm('GET', '/entreprises', statut='à contacter'); check('liste : filtre statut', len(r) == 2, r)
    s, r = admin.crm('PUT', f'/entreprises/{E1}', {'statut_prospection': 'appelé', 'client_id': 5})
    check('modification : statut', r.get('statut_prospection') == 'appelé' and r.get('client_id') is None and r.get('nom') == 'Garage Dupont', r)
    s, r = admin.crm('PUT', f'/entreprises/{E1}', {'statut_prospection': 'inconnu'}); check('modification : statut inconnu = 422', s == 422, r)
    s, r = admin.crm('PUT', f'/entreprises/{E2}', {'siren': '123456789'}); check('modification : SIREN d’une autre = 422', s == 422, r)

    # 2. Contacts
    s, r = admin.crm('POST', f'/entreprises/{E1}/contacts', {'role': 'gérant'}); check('contact vide = 422', s == 422, r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/contacts', {'prenom': 'Paul', 'nom': 'Dupont', 'telephone': '06 11 22 33 44', 'email': 'paul@garage.fr'})
    C1 = r.get('id'); check('contact ajouté', s == 200 and r.get('entreprise_id') == E1, r)
    s, r = admin.crm('POST', f'/entreprises/{E2}/contacts', {'nom': 'Rose', 'email': 'rose@fleurs.fr'}); C2 = r.get('id')
    s, r = admin.crm('PUT', f'/contacts/{C1}', {'role': 'gérant', 'email': 'faux'}); check('contact : e-mail invalide = 422', s == 422, r)
    s, r = admin.crm('PUT', f'/contacts/{C1}', {'role': 'gérant'}); check('contact modifié', r.get('role') == 'gérant' and r.get('prenom') == 'Paul', r)
    s, r = admin.crm('PUT', '/contacts/9999', {'role': 'x'}); check('contact absent = 404', s == 404, r)
    s, r = admin.crm('DELETE', f'/contacts/{C2}'); check('contact supprimé', r.get('ok'), r)

    # 3. Historique
    s, r = admin.crm('POST', f'/entreprises/{E1}/activites', {'type': 'systeme', 'resume': 'x'}); check('activité « systeme » refusée', s == 422 and 'type' in r['fields'], r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/activites', {'type': 'appel'}); check('activité vide = 422', s == 422 and 'resume' in r['fields'], r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/activites', {'type': 'appel', 'resume': 'x', 'rappel_le': '2026-13-40'}); check('rappel_le invalide = 422', s == 422 and 'rappel_le' in r['fields'], r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/activites', {'type': 'appel', 'resume': 'x', 'contact_id': C2}); check('contact d’une autre entreprise = 422', s == 422 and 'contact_id' in r['fields'], r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/activites', {'type': 'appel', 'resume': 'Répondeur', 'resultat': 'Message laissé',
                                                              'statut_prospection': 'rappeler', 'rappel_le': '2030-01-15 10:30', 'contact_id': C1})
    check('appel noté', s == 200 and r.get('type') == 'appel' and r.get('contact_id') == C1, r)
    s, r = admin.crm('GET', f'/entreprises/{E1}')
    check('fiche : clés du contrat', set(r) == {'entreprise', 'contacts', 'affaires', 'activites', 'taches', 'devis', 'factures', 'client', 'maquette'}, list(r))
    check('fiche : statut mis à jour', r['entreprise']['statut_prospection'] == 'rappeler', r['entreprise'])
    check('fiche : tâche de rappel créée', any(t['titre'] == 'Rappeler Garage Dupont' and t['echeance'] == '2030-01-15 10:30:00' for t in r['taches']), r['taches'])
    check('fiche : historique (statut, contact nommé)', any('appelé → rappeler' in a['resume'] for a in r['activites'])
          and any(a.get('contact_nom') == 'Paul Dupont' for a in r['activites']), r['activites'])
    check('fiche : sans compte client', r['client'] is None, r['client'])

    # 4. Affaires
    s, r = admin.crm('POST', '/affaires', {'titre': ''}); check('affaire : 422', s == 422 and {'entreprise_id', 'titre'} <= set(r['fields']), r)
    s, r = admin.crm('POST', '/affaires', {'entreprise_id': E1, 'titre': 'Site vitrine', 'montant': '1 200,50 €', 'etape': 'audit planifié'})
    A1 = r.get('id'); check('affaire créée (montant lu)', r.get('montant') == 1200.5 and r.get('entreprise_nom') == 'Garage Dupont' and 'jours_dans_etape' in r, r)
    s, r = admin.crm('POST', '/affaires', {'entreprise_id': E1, 'titre': 'X', 'montant': '-5'}); check('affaire : montant négatif = 422', s == 422, r)
    s, r = admin.crm('POST', '/affaires', {'entreprise_id': E1, 'titre': 'X', 'etape': 'fini'}); check('affaire : étape inconnue = 422', s == 422, r)
    sql("UPDATE crm_affaires SET etape_depuis = '2026-01-01 00:00:00' WHERE id = ?", (A1,))
    s, r = admin.crm('PUT', f'/affaires/{A1}', {'etape': 'perdu', 'raison_perte': 'trop cher'})
    check('affaire : changement d’étape', r.get('etape') == 'perdu' and r.get('etape_depuis', '').startswith(time.strftime('%Y-')) and r.get('jours_dans_etape') == 0, r)
    s, r = admin.crm('PUT', f'/affaires/{A1}', {'titre': 'Site vitrine v2'}); check('affaire : même étape, date gardée', r.get('jours_dans_etape') == 0 and r.get('etape') == 'perdu', r)
    s, r = admin.crm('GET', '/affaires', etape='perdu'); check('affaires : filtre étape', [a['id'] for a in r] == [A1], r)
    s, r = admin.crm('GET', '/affaires', etape='gagné'); check('affaires : filtre vide', r == [], r)
    s, r = admin.crm('GET', f'/entreprises/{E1}')
    check('affaire : historique (raison de perte)', any('audit planifié → perdu (raison : trop cher)' in a['resume'] for a in r['activites']), [a['resume'] for a in r['activites']])
    s, r = admin.crm('POST', '/affaires', {'entreprise_id': E1, 'titre': 'Automatisation', 'montant': 900, 'etape': 'devis envoyé'}); A2 = r.get('id')
    s, r = admin.crm('GET', '/entreprises', q='Garage'); check('liste : nb_affaires', r[0]['nb_affaires'] == 2, r)

    # 5. Tâches
    s, r = admin.crm('POST', '/taches', {'titre': '', 'echeance': 'demain', 'priorite': 7}); check('tâche : 422', s == 422 and {'titre', 'echeance', 'priorite'} <= set(r['fields']), r)
    s, r = admin.crm('POST', '/taches', {'titre': 'X', 'entreprise_id': E2, 'affaire_id': A2}); check('tâche : affaire d’une autre entreprise = 422', s == 422 and 'affaire_id' in r['fields'], r)
    s, r = admin.crm('POST', '/taches', {'titre': 'Relancer devis', 'echeance': '2026-01-10', 'affaire_id': A2, 'priorite': 1})
    T1 = r.get('id'); check('tâche en retard créée (entreprise déduite de l’affaire)', r.get('entreprise_id') == E1 and r.get('affaire_titre') == 'Automatisation', r)
    aujourdhui = time.strftime('%Y-%m-%d')
    s, r = admin.crm('POST', '/taches', {'titre': 'Appeler la CCI', 'echeance': aujourdhui + ' 09:00'}); T2 = r.get('id')
    s, r = admin.crm('POST', '/taches', {'titre': 'Sans date'}); T3 = r.get('id')
    s, r = admin.crm('GET', '/taches', vue='bidon'); check('vue inconnue = 422', s == 422, r)
    s, r = admin.crm('GET', '/taches', vue='retard'); check('vue retard', [t['id'] for t in r] == [T1], r)
    s, r = admin.crm('GET', '/taches', vue='aujourdhui'); check('vue aujourd’hui (retard compris)', [t['id'] for t in r] == [T1, T2], r)
    s, r = admin.crm('GET', '/taches', vue='avenir'); check('vue à venir', {t['id'] for t in r} >= {T3} and T1 not in {t['id'] for t in r}, r)
    s, r = admin.crm('PUT', f'/taches/{T1}', {'fait': True}); check('tâche faite', r.get('fait') == 1 and r.get('fait_le'), r)
    s, r = admin.crm('GET', '/taches', vue='faites'); check('vue faites', [t['id'] for t in r] == [T1], r)
    s, r = admin.crm('PUT', f'/taches/{T1}', {'fait': False}); check('tâche rouverte', r.get('fait') == 0 and r.get('fait_le') is None, r)
    s, r = admin.crm('GET', '/taches'); check('toutes les tâches', len(r) == 4, r)
    s, r = admin.crm('DELETE', f'/taches/{T3}'); check('tâche supprimée', r.get('ok'), r)
    s, r = admin.crm('DELETE', f'/taches/{T3}'); check('tâche déjà supprimée = 404', s == 404, r)

    # 6. Tableau de bord et moteur d'automatisations (au plus une fois par minute)
    s, r = admin.crm('GET', '/tableau-de-bord')
    check('tableau : clés du contrat', set(r) == {'taches_du_jour', 'taches_en_retard', 'pipeline', 'encaisse_mois', 'a_encaisser',
                                                  'devis_en_attente', 'prospects_a_contacter', 'activite_recente'}, list(r))
    check('tableau : pipeline des 7 étapes', [p['etape'] for p in r['pipeline']] == ['nouveau', 'contacté', 'audit planifié', 'audit fait', 'devis envoyé', 'gagné', 'perdu']
          and next(p for p in r['pipeline'] if p['etape'] == 'devis envoyé') == {'etape': 'devis envoyé', 'nb': 1, 'montant': 900}, r['pipeline'])
    check('tableau : tâches du jour et en retard', len(r['taches_du_jour']) == 2 and len(r['taches_en_retard']) == 1, r)
    check('tableau : prospects à contacter (rappeler en tête)', r['prospects_a_contacter'][0]['id'] == E1, r['prospects_a_contacter'])
    check('tableau : montants à zéro', r['encaisse_mois'] == 0 and r['a_encaisser'] == 0, r)
    moteur = 'function crm_moteur' in open(os.path.join(RACINE, 'public/api/crm/_crm_auto.php'), encoding='utf-8').read()
    m1 = sql("SELECT valeur FROM crm_parametres WHERE cle = '_moteur_dernier'")
    if moteur:
        check('moteur lancé : heure notée', m1 and int(m1[0][0]) > 0, m1)
        admin.crm('GET', '/tableau-de-bord')
        check('moteur : pas relancé dans la minute', sql("SELECT valeur FROM crm_parametres WHERE cle = '_moteur_dernier'") == m1, m1)
        sql("UPDATE crm_parametres SET valeur = '1' WHERE cle = '_moteur_dernier'")
        admin.crm('GET', '/tableau-de-bord')
        check('moteur : relancé après une minute', int(sql("SELECT valeur FROM crm_parametres WHERE cle = '_moteur_dernier'")[0][0]) > 1)
    else:
        check('sans crm_moteur : rien noté', m1 == [], m1)
        print('(moteur non testé : crm_moteur() absent de _crm_auto.php)')

    # 7. Recherche
    s, r = admin.crm('GET', '/recherche', q='dupont'); check('recherche : entreprise et contact', [e['id'] for e in r['entreprises']] == [E1] and [c['id'] for c in r['contacts']] == [C1], r)
    s, r = admin.crm('GET', '/recherche', q='0611223344'); check('recherche : téléphone sans espaces', [c['id'] for c in r['contacts']] == [C1], r)
    s, r = admin.crm('GET', '/recherche', q=''); check('recherche vide', r == {'entreprises': [], 'contacts': []}, r)

    # 8. Compte de l'espace client depuis la fiche
    s, r = admin.crm('POST', f'/entreprises/{E2}/espace-client', {'envoyer': True}); check('espace client : e-mail manquant = 422', s == 422 and 'email' in r['fields'] and r.get('message'), r)
    s, r = admin.crm('POST', f'/entreprises/{E2}/espace-client', {'email': 'faux'}); check('espace client : e-mail invalide = 422', s == 422, r)
    s, r = admin.crm('POST', f'/entreprises/{E1}/espace-client', {'formule': 'Site + suivi', 'suivi': True, 'envoyer': True})
    check('espace client : compte créé et e-mail envoyé', r.get('ok') and r.get('mail_envoye') is True and r.get('client', {}).get('compte') == 'invite', r)
    CL = r.get('client', {}).get('id')
    mail = open(os.path.join(T, 'mails.txt'), encoding='utf-8').read().split('-----')[-2]
    check('espace client : invitation à l’adresse de la fiche', 'À : contact@garage.fr' in mail and 'Bonjour Paul Dupont' in mail, mail)
    s, r = admin.crm('GET', f'/entreprises/{E1}')
    check('fiche : client lié (id, compte, derniere_connexion)', r['client'] and r['client']['id'] == CL and r['client']['compte'] == 'invite'
          and r['client']['derniere_connexion'] is None and r['entreprise']['client_id'] == CL and r['entreprise']['type'] == 'client', r['client'])
    s, r = admin.crm('POST', f'/entreprises/{E1}/espace-client', {'email': 'autre@garage.fr'}); check('espace client : déjà relié = refus', s == 409, (s, r))
    s, r = admin.crm('POST', f'/entreprises/{E2}/espace-client', {'email': 'contact@garage.fr'}); check('espace client : adresse déjà prise = 422', s == 422 and 'email' in r['fields'], r)
    s, r = admin.req('/admin.php?action=tableau')
    check('espace client : visible dans l’administration', any(c['id'] == CL and c['entreprise'] == 'Garage Dupont' and c['formule'] == 'Site + suivi' for c in r.get('clients', [])), r)
    s, r = admin.crm('GET', '/entreprises', q='Garage'); check('espace client : pas de fiche en double', len(r) == 1, r)
    cl = Client()
    s, r = cl.req('/auth.php', {'action': 'activer', 'lien': last_link(), 'password': 'garage-dupont-2026'})
    s, r = admin.crm('GET', f'/entreprises/{E1}'); check('fiche : compte actif et dernière connexion', r['client']['compte'] == 'actif' and r['client']['derniere_connexion'], r['client'])
    s, r = cl.crm('GET', '/entreprises'); check('compte client refusé dans le CRM = 403', s == 403, (s, r))
    s, r = admin.crm('DELETE', f'/entreprises/{E1}')
    check('suppression refusée : compte de l’espace client lié', s == 409 and 'Supprimez d’abord le client depuis sa fiche' in r.get('message', ''), r)

    # 9. Suppression et factures émises
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Boulangerie Facturée'}); E3 = r['id']
    sql("INSERT INTO crm_factures (numero, entreprise_id, statut, total) VALUES ('FA-2026-0001', ?, 'émise', 100)", (E3,))
    s, r = admin.crm('DELETE', f'/entreprises/{E3}'); check('suppression refusée : facture émise', s == 409 and 'facture' in r.get('message', ''), r)
    s, r = admin.crm('POST', '/entreprises', {'nom': 'Prospect à effacer'}); E4 = r['id']
    sql("INSERT INTO crm_devis (entreprise_id) VALUES (?)", (E4,))
    sql("INSERT INTO crm_factures (entreprise_id) VALUES (?)", (E4,))
    admin.crm('POST', f'/entreprises/{E4}/contacts', {'nom': 'Effacé'})
    s, r = admin.crm('DELETE', f'/entreprises/{E4}'); check('suppression (brouillons et devis retirés)', r.get('ok'), (s, r))
    check('suppression : plus rien de l’entreprise', sql('SELECT (SELECT COUNT(*) FROM crm_devis WHERE entreprise_id = ?) + (SELECT COUNT(*) FROM crm_contacts WHERE entreprise_id = ?) + (SELECT COUNT(*) FROM crm_entreprises WHERE id = ?)', (E4, E4, E4))[0][0] == 0)
    s, r = admin.crm('DELETE', f'/affaires/{A2}'); check('affaire supprimée', r.get('ok'), r)

    # 10. Import : cas particuliers (guillemets, « ; » et retour à la ligne dans un champ, BOM, CRLF, statuts)
    ENTETE = 'siren;siret;nom;metier;naf;adresse;code_postal;commune;date_creation;presence_web;lien_presence;telephone_public;email_public;score;statut;date_dernier_contact;notes'
    def ligne(siren, nom, statut='à contacter', score='3', notes=''):
        return f'{siren};{siren}00011;{nom};plomberie;43.22A;"1 rue A; bât. B";95600;Eaubonne;2010-01-01;annuaires seuls;;01 02 03 04 05;;{score};{statut};;{notes}'
    csv1 = '﻿' + '\r\n'.join([ENTETE, ligne('111111111', '"Plomberie ""Martin"""', notes='"Note sur\ndeux lignes"'),
                                   ligne('222222222', 'Couvreur Petit'), ligne('333333333', 'Désinscrit Sarl', 'désinscrit'),
                                   ligne('12', 'Siren faux'), ligne('444444444', 'Statut CRM'), '']) + '\r\n'
    corps = {'csv': csv1, 'fiches': {'111111111': '# Analyse\nPas de site.', 'pas-un-siren': 'x'}, 'scripts': {'111111111.md': 'Bonjour, je suis Arthur…'}}
    s, r = admin.crm('POST', '/import/prospects', {'csv': ''}); check('import vide = 422', s == 422, r)
    s, r = admin.crm('POST', '/import/prospects', {'csv': 'a;b\n1;2'}); check('import : en-têtes inconnus = 422', s == 422 and 'csv' in r['fields'], r)
    s, r = admin.crm('POST', '/import/prospects', {'csv': csv1, 'fiches': 'texte'}); check('import : fiches mal formées = 422', s == 422 and 'fiches' in r['fields'], r)
    s, r = admin.crm('POST', '/import/prospects', {'csv': ENTETE + '\n' + 'x' * 2_000_001}); check('import : fichier trop gros = 422', s == 422, r)
    s, r = admin.crm('POST', '/import/prospects', {'csv': csv1, 'fiches': {'111111111': 'x' * 200_001}}); check('import : fiche trop grosse = 422', s == 422, r)
    s, r = admin.crm('POST', '/import/prospects', corps)
    check('import : bilan', r == {'ajoutes': 4, 'mis_a_jour': 0, 'inchanges': 0, 'ignores': 1}, r)
    s, liste = admin.crm('GET', '/entreprises', q='111111111')
    p1 = liste[0] if liste else {}
    check('import : guillemets doublés', p1.get('nom') == 'Plomberie "Martin"', p1)
    check('import : « ; » dans un champ', p1.get('adresse') == '1 rue A; bât. B' and p1.get('code_postal') == '95600', p1)
    check('import : note sur deux lignes et détails', 'Note sur\ndeux lignes' in p1.get('notes', '') and 'SIRET 11111111100011' in p1.get('notes', ''), p1.get('notes'))
    check('import : source et score', p1.get('source') == 'prospection sans site' and p1.get('score') == 3 and p1.get('type') == 'prospect', p1)
    s, f1 = admin.crm('GET', f"/entreprises/{p1.get('id')}")
    notes = {a['resume']: a['resultat'] for a in f1['activites'] if a['type'] == 'note'}
    check('import : notes Analyse et Script d’appel', notes == {'Analyse': '# Analyse\nPas de site.', "Script d'appel": 'Bonjour, je suis Arthur…'}, notes)
    ids = {x['siren']: x['id'] for x in admin.crm('GET', '/entreprises')[1] if x['siren']}
    admin.crm('PUT', f"/entreprises/{ids['444444444']}", {'statut_prospection': 'intéressé'})
    admin.crm('PUT', f"/entreprises/{ids['222222222']}", {'statut_prospection': 'désinscrit'})
    s, r = admin.crm('POST', '/import/prospects', corps); check('réimport identique : rien ne change', r == {'ajoutes': 0, 'mis_a_jour': 0, 'inchanges': 4, 'ignores': 1}, r)
    csv2 = '\n'.join([ENTETE, ligne('111111111', 'Plomberie Martin', 'désinscrit', '5'), ligne('222222222', 'Couvreur Petit', 'à contacter', '5'),
                      ligne('333333333', 'Désinscrit Sarl', 'à contacter'), ligne('444444444', 'Statut CRM', 'pas intéressé'), ligne('555555555', 'Nouveau')])
    s, r = admin.crm('POST', '/import/prospects', {'csv': csv2, 'fiches': {'444444444': 'Fiche ajoutée'}, 'scripts': {'111111111': 'Script modifié'}})
    check('réimport modifié : bilan', r == {'ajoutes': 1, 'mis_a_jour': 2, 'inchanges': 2, 'ignores': 0}, r)
    st = {x['siren']: (x['statut_prospection'], x['score'], x['nom']) for x in admin.crm('GET', '/entreprises')[1] if x['siren']}
    check('réimport : « désinscrit » du CSV appliqué', st['111111111'][0] == 'désinscrit' and st['111111111'][1] == 5, st['111111111'])
    check('réimport : nom posé dans le CRM gardé', st['111111111'][2] == 'Plomberie "Martin"', st['111111111'])
    check('réimport : jamais de sortie de « désinscrit »', st['222222222'] [0] == 'désinscrit' and st['222222222'][1] == 3 and st['333333333'][0] == 'désinscrit', (st['222222222'], st['333333333']))
    check('réimport : statut posé dans le CRM gardé', st['444444444'][0] == 'intéressé', st['444444444'])
    s, f1 = admin.crm('GET', f"/entreprises/{ids['111111111']}")
    scripts = [a['resultat'] for a in f1['activites'] if a['resume'] == "Script d'appel"]
    check('réimport : script d’une fiche passée « désinscrit » non réécrit', scripts == ['Bonjour, je suis Arthur…'], scripts)

    # 10 bis. Texte de l'e-mail (note « Script d'appel ») : remplacé par l'import seulement tant qu'aucun e-mail de prospection
    # n'est parti et que le statut est « à analyser » ou « à contacter »
    def script_de(siren):
        return [a_['resultat'] for a_ in admin.crm('GET', f"/entreprises/{ids_s[siren]}")[1]['activites'] if a_['resume'] == "Script d'appel"]
    def importer(statuts, texte):
        return admin.crm('POST', '/import/prospects', {'csv': '\n'.join([ENTETE] + [ligne(s_, f'Script {s_}', st_) for s_, st_ in statuts.items()]),
                                                       'scripts': {s_: f'{texte} {s_}' for s_ in statuts}})[1]
    S = {'666666666': 'à contacter', '677777777': 'à contacter', '688888888': 'à contacter', '699999999': 'à contacter', '611111111': 'à contacter'}
    r = importer(S, 'Texte 1'); check('script : 5 prospects ajoutés avec leur texte', r.get('ajoutes') == 5, r)
    ids_s = {x['siren']: x['id'] for x in admin.crm('GET', '/entreprises')[1] if x['siren'] in S}
    admin.crm('PUT', f"/entreprises/{ids_s['677777777']}", {'statut_prospection': 'appelé'})
    sql("INSERT INTO crm_activites (entreprise_id, type, resume, resultat) VALUES (?, 'email', 'E-mail de prospection envoyé', 'À : x')", (ids_s['688888888'],))
    sql("INSERT INTO crm_envois_file (entreprise_id, email, objet, message, statut, cree_le, maj_le) VALUES (?, 'a@b.fr', 'o', 'm', 'envoyé', 1, 1)", (ids_s['699999999'],))
    sql("INSERT INTO crm_envois_file (entreprise_id, email, objet, message, statut, cree_le, maj_le) VALUES (?, 'c@d.fr', 'o', 'm', 'en_attente', 1, 1)", (ids_s['611111111'],))
    r = importer(S, 'Texte 2')
    check('script : bilan (2 mis à jour, 3 inchangés)', r == {'ajoutes': 0, 'mis_a_jour': 2, 'inchanges': 3, 'ignores': 0}, r)
    check('script : « à contacter » sans e-mail parti, texte remplacé', script_de('666666666') == ['Texte 2 666666666'], script_de('666666666'))
    check('script : en file mais pas encore parti, texte remplacé', script_de('611111111') == ['Texte 2 611111111'], script_de('611111111'))
    check('script : statut « appelé » posé dans le CRM, texte gardé', script_de('677777777') == ['Texte 1 677777777'], script_de('677777777'))
    check('script : e-mail de prospection envoyé, texte gardé', script_de('688888888') == ['Texte 1 688888888'], script_de('688888888'))
    check('script : envoyé par la file, texte gardé', script_de('699999999') == ['Texte 1 699999999'], script_de('699999999'))
    r = importer({'666666666': 'à analyser'}, 'Texte 3')
    check('script : repassé « à analyser » par le CSV, texte remplacé', script_de('666666666') == ['Texte 3 666666666'] and r.get('mis_a_jour') == 1, (r, script_de('666666666')))
    sql("DELETE FROM crm_envois_file")
    s, r = admin.crm('GET', '/entreprises', statut='désinscrit'); check('filtre statut désinscrit', len(r) == 3, r)

    # 11. Import réel de ~/Documents/Axion-prospection (lecture seule)
    chemin_csv = os.path.join(PROSPECTION, 'prospects.csv')
    if os.path.exists(chemin_csv):
        texte = open(chemin_csv, encoding='utf-8').read()
        lire = lambda d: {os.path.basename(f)[:-3]: open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(PROSPECTION, d, '*.md'))}
        fiches, scripts = lire('fiches'), lire('contacts')
        lignes = list(csv.DictReader(io.StringIO(texte.lstrip('﻿')), delimiter=';'))
        valides = {re.sub(r'\s', '', l['siren']) for l in lignes if re.fullmatch(r'\d{9}', re.sub(r'\s', '', l['siren'] or '')) and (l['nom'] or '').strip()}
        nouveaux = valides - {'111111111', '222222222', '333333333', '444444444', '555555555', '666666666', '677777777', '688888888', '699999999', '611111111'}
        avant = len(admin.crm('GET', '/entreprises')[1])
        s, r = admin.crm('POST', '/import/prospects', {'csv': texte, 'fiches': fiches, 'scripts': scripts})
        check(f'import réel : {len(nouveaux)} entreprises ajoutées', s == 200 and r.get('ajoutes') == len(nouveaux), (s, r))
        s, tout = admin.crm('GET', '/entreprises')
        check('import réel : liste complète', len(tout) == avant + len(nouveaux), len(tout))
        nb_notes = sql("SELECT COUNT(*) FROM crm_activites a JOIN crm_entreprises e ON e.id = a.entreprise_id WHERE a.type = 'note' AND a.resume IN ('Analyse', 'Script d''appel') AND e.siren IN (%s)"
                       % ','.join('?' * len(nouveaux)), tuple(nouveaux))[0][0]
        attendues = sum(1 for s_ in nouveaux if fiches.get(s_, '').strip()) + sum(1 for s_ in nouveaux if scripts.get(s_, '').strip())
        check(f'import réel : {attendues} notes (fiches et scripts)', nb_notes == attendues, (nb_notes, attendues))
        exemple = next((x for x in tout if x['siren'] in fiches), None)
        if exemple:
            s, f = admin.crm('GET', f"/entreprises/{exemple['id']}")
            check('import réel : fiche lisible', any(a['resume'] == 'Analyse' and a['resultat'] == fiches[exemple['siren']].strip() for a in f['activites']), exemple['nom'])
        s, r = admin.crm('POST', '/import/prospects', {'csv': texte, 'fiches': fiches, 'scripts': scripts})
        check('import réel : réimport sans doublon', r.get('ajoutes') == 0 and r.get('mis_a_jour') == 0, r)
        s, r = admin.crm('GET', '/tableau-de-bord'); check('import réel : prospects dans le tableau de bord', len(r['prospects_a_contacter']) > 0, len(r['prospects_a_contacter']))
    else:
        print(f'(import réel non testé : {chemin_csv} absent)')

    s, r = admin.crm('GET', f'/entreprises/{E1}'); check('historique de l’entreprise toujours lisible', s == 200 and len(r['activites']) > 3, s)
    alertes = [l for l in open(os.path.join(T, 'php.log'), encoding='utf-8', errors='replace') if re.search(r'(Fatal|Warning|Deprecated|Notice)', l)]
    check('aucune alerte PHP dans _crm_relation.php', not [l for l in alertes if '_crm_relation.php' in l or 'Fatal' in l], alertes[:5])
    for l in alertes:
        if '_crm_relation.php' not in l:
            print('(alerte PHP hors de ce module)', l.strip()[:300])
finally:
    serveur.terminate()
    serveur.wait()

print(f'--- {ok} OK, {ko} échecs  (dossier de test : {T})')
sys.exit(1 if ko else 0)

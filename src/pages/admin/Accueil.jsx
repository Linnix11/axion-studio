// Accueil : la journée d'Arthur (tâches, prospects à appeler, argent, pipeline, activité récente)
// et, en tête, l'ancien « À traiter » de l'administration (erreurs des clients, accès en attente, n8n muet…).
import { useState } from 'react'
import { Link } from 'react-router'
import { textLink } from '../../components/ui'
import { api, messageErreur } from '../../espace/api'
import { dateCourte, ETAPES, euros, Pastille, TON_ETAPE } from '../../espace/crm'
import { SYNC_RETARD, card, depuis, n } from '../../espace/ui'
import { TON_PROSPECTION } from './Entreprises'
import { NoterAppel } from './FicheEntreprise'
import { N8N_URL, estProspection, petit } from './n8n'
import { EtatChargement, LigneTache, lienFiche, nomEntreprise, useDonnees } from './Taches'

// Prospects à appeler : les 5 premiers (rappels puis meilleur score), puis 10 de plus à chaque clic
const PROSPECTS_DEBUT = 5
const PROSPECTS_PAS = 10

function Bloc({ titre, lien, children, id }) {
  return (
    <section aria-labelledby={id} className={`${card} p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-xl">{titre}</h3>
        {lien && <Link to={lien[0]} className={`${textLink} inline-flex min-h-11 items-center text-sm`}>{lien[1]}</Link>}
      </div>
      {children}
    </section>
  )
}

/** Un montant : nombre, objet { montant, nb } ou liste de documents, selon ce que renvoie le serveur. */
function Montant({ titre, valeur, aide, ton = '' }) {
  const liste = Array.isArray(valeur) ? valeur : null
  const objet = !liste && valeur && typeof valeur === 'object' ? valeur : null
  const somme = liste ? liste.reduce((s, d) => s + (Number(d.total) || 0), 0) : objet ? Number(objet.montant ?? objet.total ?? 0) : Number(valeur) || 0
  const nb = liste ? liste.length : objet?.nb ?? null
  return (
    <div className={`${card} p-4`}>
      <p className="text-sm text-muted">{titre}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${ton}`}>{euros(somme)}</p>
      {(nb != null || aide) && <p className="mt-1 text-sm text-muted">{nb != null ? n(nb, 'document') : aide}</p>}
    </div>
  )
}

export default function Accueil({ tableau, rechargerTableau, reponses = 0 }) {
  const { donnees: d, erreur, chargement, recharger } = useDonnees('/tableau-de-bord')
  const [appel, setAppel] = useState(null)
  const [nbProspects, setNbProspects] = useState(PROSPECTS_DEBUT)

  const retard = d?.taches_en_retard || []
  const jour = (d?.taches_du_jour || []).filter(t => !retard.some(r => r.id === t.id))   // une tâche en retard n'apparaît qu'une fois
  const prospects = d?.prospects_a_contacter || []
  const activite = d?.activite_recente || []
  const pipeline = ETAPES.map(etape => (d?.pipeline || []).find(p => p.etape === etape) || { etape, nb: 0, montant: 0 })
  const totalEnCours = pipeline.filter(p => p.etape !== 'gagné' && p.etape !== 'perdu').reduce((s, p) => s + (Number(p.montant) || 0), 0)
  const aEncaisser = Number(d?.a_encaisser?.montant ?? d?.a_encaisser) || 0
  // Date du jour : calculée seulement une fois les données là (jamais pendant le rendu au build)
  const date = d ? new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()) : ''

  return (
    <div className="grid gap-10">
      <div>
        <h2 className="text-3xl">Ma journée</h2>
        {d && <p className="mt-1 text-muted">Nous sommes le {date}. {retard.length + jour.length ? `${n(retard.length + jour.length, 'tâche')} à traiter.` : 'Aucune tâche urgente.'}</p>}
      </div>

      {tableau ? <ATraiter data={tableau} onChange={rechargerTableau} reponses={reponses} /> : null}

      {!d ? <EtatChargement chargement={chargement} erreur={erreur} recharger={recharger} /> : (
        <>
          {erreur && <EtatChargement erreur={erreur} recharger={recharger} />}
          <div className="grid gap-3 sm:grid-cols-3">
            <Montant titre="Encaissé ce mois" valeur={d.encaisse_mois} ton="text-ok" />
            <Montant titre="À encaisser" valeur={d.a_encaisser} aide="Factures émises non payées" ton={aEncaisser > 0 ? 'text-error' : ''} />
            <Montant titre="Devis en attente" valeur={d.devis_en_attente} aide="Devis envoyés sans réponse" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Bloc id="jour-taches" titre="Mes tâches" lien={['?vue=taches', 'Toutes les tâches']}>
              {retard.length === 0 && jour.length === 0 ? <p className="text-muted">Rien de prévu aujourd’hui et aucun retard.</p> : (
                <>
                  {retard.length > 0 && <>
                    <p className="text-sm font-semibold text-error">En retard ({retard.length})</p>
                    <ul className="mb-3 divide-y divide-rule">{retard.map(t => <LigneTache key={t.id} tache={t} />)}</ul>
                  </>}
                  {jour.length > 0 && <>
                    <p className="text-sm font-semibold text-muted">Aujourd’hui ({jour.length})</p>
                    <ul className="divide-y divide-rule">{jour.map(t => <LigneTache key={t.id} tache={t} />)}</ul>
                  </>}
                </>
              )}
            </Bloc>

            <Bloc id="jour-prospects" titre={prospects.length ? `Prospects à appeler (${prospects.length})` : 'Prospects à appeler'} lien={['?vue=entreprises&type=prospect', 'Tous les prospects']}>
              {prospects.length === 0 ? <p className="text-muted">Aucun prospect à appeler. Importez de nouveaux prospects depuis l’onglet Paramètres.</p> : (
                <>
                <ul className="divide-y divide-rule">
                  {prospects.slice(0, nbProspects).map(p => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <Link to={lienFiche(p.id)} className="font-medium hover:text-pen hover:underline">{p.nom}</Link>
                        <p className="text-sm text-muted">
                          {[p.metier, p.commune].filter(Boolean).join(' · ')}
                          {p.telephone && <>{p.metier || p.commune ? ' · ' : ''}<a className="text-pen" href={`tel:${String(p.telephone).replace(/\s/g, '')}`}>{p.telephone}</a></>}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {p.statut_prospection && p.statut_prospection !== 'à contacter' && <Pastille ton={TON_PROSPECTION[p.statut_prospection]}>{p.statut_prospection}</Pastille>}
                        <button type="button" className={petit} onClick={() => setAppel(p)}>Noter un appel</button>
                      </div>
                    </li>
                  ))}
                </ul>
                {prospects.length > PROSPECTS_DEBUT && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-rule pt-3">
                    {nbProspects < prospects.length && (
                      <button type="button" className={petit} onClick={() => setNbProspects(v => v + PROSPECTS_PAS)}>
                        Afficher plus ({Math.min(PROSPECTS_PAS, prospects.length - nbProspects)})
                      </button>
                    )}
                    {nbProspects > PROSPECTS_DEBUT && (
                      <button type="button" className={`${textLink} min-h-11 cursor-pointer text-sm`} onClick={() => setNbProspects(PROSPECTS_DEBUT)}>Réduire la liste</button>
                    )}
                    <span className="text-sm text-muted tabular-nums">{Math.min(nbProspects, prospects.length)} sur {prospects.length}</span>
                  </div>
                )}
                </>
              )}
            </Bloc>

            <Bloc id="jour-pipeline" titre="Pipeline" lien={['?vue=pipeline', 'Ouvrir le pipeline']}>
              <p className="mb-3 text-muted">En cours : <span className="font-semibold text-ink tabular-nums">{euros(totalEnCours)}</span></p>
              <ul className="space-y-1.5">
                {pipeline.map(p => (
                  <li key={p.etape} className="flex items-center justify-between gap-2 text-sm">
                    <Pastille ton={TON_ETAPE[p.etape]}>{p.etape}</Pastille>
                    <span className="text-muted tabular-nums">{n(p.nb || 0, 'affaire')} · <span className="font-semibold text-ink">{euros(p.montant)}</span></span>
                  </li>
                ))}
              </ul>
            </Bloc>

            <Bloc id="jour-activite" titre="Activité récente">
              {activite.length === 0 ? <p className="text-muted">Aucune activité pour l’instant.</p> : (
                <ul className="divide-y divide-rule">
                  {activite.map(a => (
                    <li key={a.id} className="py-2 text-sm">
                      <p className="text-muted">
                        {dateCourte(a.date)}
                        {a.entreprise_id && <> · <Link to={lienFiche(a.entreprise_id)} className="text-pen hover:underline">{nomEntreprise(a) || 'Entreprise'}</Link></>}
                        {a.resultat && a.resultat.length <= 30 && <> · {a.resultat}</>}
                      </p>
                      <p className="line-clamp-2 break-words">{String(a.resume || '').replace(/^#+\s*/gm, '')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Bloc>
          </div>
        </>
      )}

      {appel && <NoterAppel entreprise={appel} onFermer={() => setAppel(null)} onFait={() => setAppel(null)} />}
    </div>
  )
}

/* ——— À traiter (repris de l'ancienne administration) : ce qui demande une action, avec le bouton qui la fait ——— */

/** Fiche CRM d'un client de l'espace client : l'administration retrouve l'entreprise liée (?client=…). */
const ficheClient = id => `?client=${id}#espace-client`

function ATraiter({ data, onChange, reponses = 0 }) {
  const [etat, setEtat] = useState({})
  const clients = data.clients || []
  const orphelins = (data.non_rattachees || []).filter(a => !estProspection(a))
  const emails = data.emails || []
  const renvoyer = async c => {
    setEtat(s => ({ ...s, [c.id]: 'Envoi…' }))
    try {
      const r = await api.admin.renvoyer(c.id)
      setEtat(s => ({ ...s, [c.id]: r.mail_envoye ? `Envoyé à ${c.email}` : 'Échec de l’envoi, voir le journal (Paramètres)' }))
      onChange()
    } catch (e) { setEtat(s => ({ ...s, [c.id]: messageErreur(e) })) }
  }

  const items = []
  const now = Date.now() / 1000
  if (reponses > 0) items.push(
    <Item key="r" texte={<>{reponses > 1 ? `${reponses} prospects ont répondu` : 'Un prospect a répondu'} à vos e-mails de prospection</>}>
      <Link to="?vue=reponses" className={petit}>Voir {reponses > 1 ? 'les réponses' : 'la réponse'}</Link>
    </Item>)
  ;(data.synchros || []).filter(s => now - s.recu_le > SYNC_RETARD).forEach(s => items.push(
    <Item key={`s${s.instance}`} tone="error" texte={<>n8n <b>{s.instance}</b> n’a rien envoyé depuis {depuis(s.recu_le).replace(/^il y a /, '')}{' '}: les états affichés aux clients ne sont plus à jour. Vérifiez que n8n tourne et que le workflow « Axion – Suivi des automatisations clients » est activé.</>}>
      {N8N_URL[s.instance] && <a href={N8N_URL[s.instance]} target="_blank" rel="noopener noreferrer" className={petit}>Ouvrir n8n<span className="sr-only"> (nouvel onglet)</span></a>}
    </Item>))
  clients.filter(c => c.erreurs > 0).forEach(c => items.push(
    <Item key={`e${c.id}`} tone="error" texte={<><b>{c.entreprise}</b>{' '}: {n(c.erreurs, 'automatisation')} en erreur</>}>
      <Link to={ficheClient(c.id)} className={petit}>Voir</Link>
    </Item>))
  clients.filter(c => c.compte === 'invite').forEach(c => items.push(
    <Item key={`i${c.id}`} texte={<><b>{c.entreprise}</b> n’a pas encore choisi son mot de passe</>}>
      {etat[c.id] ? <span role="status" className="text-sm text-muted">{etat[c.id]}</span>
        : <button type="button" className={petit} onClick={() => renvoyer(c)}>Renvoyer l’accès</button>}
    </Item>))
  clients.filter(c => c.sans_description > 0).forEach(c => items.push(
    <Item key={`d${c.id}`} texte={<><b>{c.entreprise}</b>{' '}: {n(c.sans_description, 'automatisation')} sans phrase d’explication, le client ne voit que le nom technique</>}>
      <Link to={ficheClient(c.id)} className={petit}>Écrire</Link>
    </Item>))
  if (orphelins.length) items.push(
    <Item key="o" texte={<>{n(orphelins.length, 'workflow')} sans client</>}>
      <Link to="?vue=automatisations#sans-client" className={petit}>Rattacher</Link>
    </Item>)
  const dernier = emails[0]   // le journal arrive du plus récent au plus ancien
  if (dernier && !dernier.ok) items.push(
    <Item key="m" tone="error" texte={<>Dernier e-mail en échec ({dernier.a}){dernier.erreur ? ` : ${dernier.erreur}` : ''}</>}>
      <Link to="?vue=parametres" className={petit}>Journal</Link>
    </Item>)

  return (
    <section aria-labelledby="todo-titre">
      <h3 id="todo-titre" className="text-2xl">À traiter</h3>
      {items.length === 0
        ? <p className="mt-3 text-muted">Rien à traiter : pas d’erreur, pas d’accès en attente, tous les workflows sont rattachés.</p>
        : <ul className={`${card} mt-4 divide-y divide-rule`}>{items}</ul>}
    </section>
  )
}

function Item({ tone, texte, children }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
      <span className={`min-w-0 ${tone === 'error' ? 'text-error' : ''}`}>{texte}</span>
      {children}
    </li>
  )
}


import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Container, btn } from '../components/ui'
import { api, messageErreur } from '../espace/api'
import { crm, Vide } from '../espace/crm'
import { Alert, card, input, usePrivateTitle } from '../espace/ui'
import Accueil from './admin/Accueil'
import Automatisations from './admin/Automatisations'
import EmailsProspection from './admin/EmailsProspection'
import Devis from './admin/Devis'
import EditionDevis from './admin/EditionDevis'
import EditionFacture from './admin/EditionFacture'
import Entreprises, { NouvelleEntreprise, idCree } from './admin/Entreprises'
import Factures from './admin/Factures'
import FicheEntreprise from './admin/FicheEntreprise'
import Impression from './admin/Impression'
import { Synchros } from './admin/n8n'
import Parametres from './admin/Parametres'
import Pipeline from './admin/Pipeline'
import ReponsesProspection from './admin/ReponsesProspection'
import Taches, { NouvelleAffaire, NouvelleTache, lienFiche, nomEntreprise } from './admin/Taches'

// Onglets, dans l'ordre de docs/crm-admin.md. La vue est dans l'adresse (?vue=entreprises&id=12) :
// le bouton Retour du navigateur fonctionne et le site reste statique (une seule page pré-rendue).
const ONGLETS = [
  ['accueil', 'Accueil'], ['entreprises', 'Entreprises'], ['pipeline', 'Pipeline'], ['taches', 'Tâches'], ['emails', 'E-mails'], ['reponses', 'Réponses'],
  ['devis', 'Devis'], ['factures', 'Factures'], ['automatisations', 'Automatisations'], ['parametres', 'Paramètres'],
]

/** /espace-client/admin/ : le CRM d'Axion Studio. ?vue=imprimer s'affiche seul, sans le cadre de l'administration. */
export default function EspaceAdmin() {
  const [params] = useSearchParams()
  return params.get('vue') === 'imprimer' ? <Impression /> : <Coquille />
}

function Coquille() {
  usePrivateTitle('Administration')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [data, setData] = useState(null)   // api.admin.tableau() : clients, workflows n8n, synchros, e-mails
  const [error, setError] = useState('')
  const [reponses, setReponses] = useState(0)   // réponses de prospects à traiter (compteur de l'onglet, rappel de l'Accueil)

  const charger = useCallback(() => {
    crm.get('/reponses-prospection/compte').then(r => setReponses(Number(r.a_traiter) || 0)).catch(() => {})
    return api.admin.tableau().then(d => { setData(d); setError('') }).catch(e => {
      if (e.code === 'auth' || e.code === 'forbidden') navigate('/espace-client/', { replace: true })
      else setError(messageErreur(e))
    })
  }, [navigate])
  useEffect(() => {
    charger()
    window.addEventListener('crm:maj', charger)   // une donnée a changé dans un écran du CRM
    return () => window.removeEventListener('crm:maj', charger)
  }, [charger])

  const logout = async () => { try { await api.deconnexion() } finally { navigate('/espace-client/', { replace: true }) } }

  // Rien d'autre tant que l'on ne sait pas si la personne est administrateur (et identique au rendu du build)
  if (!data && !error) return <Container className="py-16"><p className="text-lg text-muted" role="status">Chargement…</p></Container>

  // Anciennes adresses : ?client=… (fiche client) et ?vue=prospection
  if (params.has('client')) return <Cadre data={data} error={error} charger={charger} logout={logout} vue="entreprises"><VersFicheClient clientId={Number(params.get('client'))} /></Cadre>
  if (params.get('vue') === 'prospection') return <Navigate to="?vue=automatisations" replace />

  const vue = ONGLETS.some(([v]) => v === params.get('vue')) ? params.get('vue') : 'accueil'
  const id = Number(params.get('id')) || null
  const ecran = {
    accueil: () => <Accueil tableau={data} rechargerTableau={charger} reponses={reponses} />,
    entreprises: () => (id ? <FicheEntreprise key={id} id={id} tableau={data} /> : <Entreprises />),
    pipeline: () => <Pipeline />,
    taches: () => <Taches />,
    emails: () => <EmailsProspection />,
    reponses: () => <ReponsesProspection />,
    devis: () => (id ? <EditionDevis key={id} /> : <Devis />),
    factures: () => (id ? <EditionFacture key={id} /> : <Factures />),
    automatisations: () => <Automatisations />,
    parametres: () => <Parametres />,
  }[vue]
  return <Cadre data={data} error={error} charger={charger} logout={logout} vue={vue} compteurs={{ reponses }}>{ecran()}</Cadre>
}

function Cadre({ data, error, charger, logout, vue, compteurs = {}, children }) {
  const actif = useRef(null)
  // Sur téléphone, la barre d'onglets défile : l'onglet ouvert reste visible
  useEffect(() => { actif.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [vue])
  const onglet = oui => `inline-flex min-h-11 shrink-0 items-center border-b-2 px-1 text-base no-underline ${oui ? 'border-pen font-medium text-ink' : 'border-transparent text-muted hover:text-pen'}`

  return (
    <Container className="py-8 md:py-10">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-rule pb-5">
        <div className="min-w-0">
          <h1 className="text-3xl leading-tight">
            <Link to="?vue=accueil" className="text-ink no-underline hover:text-pen">Administration</Link>
          </h1>
          {data && <Synchros synchros={data.synchros} onChange={charger} />}
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <Recherche />
          <Nouveau />
          <button type="button" className={btn.ghost} onClick={logout}>Se déconnecter</button>
        </div>
      </header>

      <nav aria-label="Sections de l’administration" className="-mx-4 mt-4 overflow-x-auto border-b border-rule px-4 md:mx-0 md:px-0">
        <ul className="flex gap-6 whitespace-nowrap">
          {ONGLETS.map(([v, nom]) => (
            <li key={v} className="shrink-0">
              <Link to={`?vue=${v}`} ref={v === vue ? actif : undefined} className={onglet(v === vue)} aria-current={v === vue ? 'page' : undefined}>
                {nom}
                {compteurs[v] > 0 && <span className="ml-1.5 inline-flex min-w-6 items-center justify-center rounded-full bg-marker px-1.5 text-xs leading-6 font-semibold text-on-marker">
                  {compteurs[v]}<span className="sr-only"> à traiter</span>
                </span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-8">
        {error && <Alert>{error}</Alert>}
        {children}
      </div>
    </Container>
  )
}

/** Ancien lien vers une fiche client (?client=…) : ouvre la fiche CRM de l'entreprise liée à ce compte. */
function VersFicheClient({ clientId }) {
  const navigate = useNavigate()
  const { hash } = useLocation()
  const [erreur, setErreur] = useState('')
  const [absent, setAbsent] = useState(false)
  useEffect(() => {
    let actif = true
    crm.get('/entreprises').then(liste => {
      if (!actif) return
      const e = (Array.isArray(liste) ? liste : liste?.entreprises || []).find(x => Number(x.client_id) === clientId)
      if (e) navigate(`${lienFiche(e.id)}${hash}`, { replace: true })
      else setAbsent(true)
    }).catch(x => { if (actif) setErreur(x.message) })
    return () => { actif = false }
  }, [clientId, hash, navigate])
  if (erreur) return <Alert>{erreur}</Alert>
  if (absent) return <Vide titre="Ce client n’a pas de fiche dans le CRM">Il a peut-être été supprimé. <Link to="?vue=entreprises&type=client" className="text-pen underline">Voir les clients</Link></Vide>
  return <p className="text-muted" role="status">Ouverture de la fiche…</p>
}

/* ——— Recherche globale : entreprises et contacts ——— */

function Recherche() {
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [erreur, setErreur] = useState('')
  const [ouvert, setOuvert] = useState(false)
  const boite = useRef(null)
  const { search } = useLocation()

  useEffect(() => { setOuvert(false); setQ('') }, [search])
  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setRes(null); setErreur(''); return }
    let actif = true
    const minuteur = setTimeout(() => {
      crm.get('/recherche?q=' + encodeURIComponent(t))
        .then(r => { if (actif) { setRes(r); setErreur('') } })
        .catch(e => { if (actif) setErreur(e.message) })
    }, 250)
    return () => { actif = false; clearTimeout(minuteur) }
  }, [q])
  useEffect(() => {
    const f = e => { if (boite.current && !boite.current.contains(e.target)) setOuvert(false) }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])

  const entreprises = res?.entreprises || []
  const contacts = res?.contacts || []
  const lien = 'block rounded-md px-3 py-2 no-underline hover:bg-paper-2 focus-visible:bg-paper-2'
  return (
    <div ref={boite} role="search" className="relative w-full sm:w-72" onKeyDown={e => { if (e.key === 'Escape') setOuvert(false) }}>
      <input type="search" className={input} placeholder="Chercher une entreprise, un contact…" aria-label="Chercher une entreprise ou un contact"
             value={q} onChange={e => { setQ(e.target.value); setOuvert(true) }} onFocus={() => setOuvert(true)} />
      {ouvert && q.trim().length >= 2 && (
        <div className={`${card} absolute right-0 left-0 top-full z-40 mt-1 max-h-[70vh] overflow-y-auto p-2 shadow-lg sm:left-auto sm:w-96`}>
          {erreur && <p className="px-3 py-2 text-sm text-error">La recherche a échoué : {erreur}</p>}
          {!erreur && !res && <p className="px-3 py-2 text-sm text-muted" role="status">Recherche…</p>}
          {res && !entreprises.length && !contacts.length && <p className="px-3 py-2 text-sm text-muted">Aucun résultat pour « {q.trim()} ».</p>}
          {entreprises.length > 0 && <p className="px-3 pt-1 text-sm font-semibold text-muted">Entreprises</p>}
          <ul>{entreprises.map(e => (
            <li key={'e' + e.id}><Link className={lien} to={lienFiche(e.id)}>
              <span className="font-medium">{e.nom}</span>
              <span className="block text-sm text-muted">{[e.metier, e.commune].filter(Boolean).join(' · ')}</span>
            </Link></li>
          ))}</ul>
          {contacts.length > 0 && <p className="px-3 pt-2 text-sm font-semibold text-muted">Contacts</p>}
          <ul>{contacts.map(c => {
            const texte = <><span className="font-medium">{[c.prenom, c.nom].filter(Boolean).join(' ') || c.email || 'Contact'}</span>
              <span className="block text-sm text-muted">{[nomEntreprise(c), c.telephone, c.email].filter(Boolean).join(' · ')}</span></>
            return <li key={'c' + c.id}>{c.entreprise_id ? <Link className={lien} to={lienFiche(c.entreprise_id)}>{texte}</Link> : <div className={lien}>{texte}</div>}</li>
          })}</ul>
        </div>
      )}
    </div>
  )
}

/* ——— « + Nouveau » : entreprise, tâche, affaire ——— */

function Nouveau() {
  const [menu, setMenu] = useState(false)
  const [quoi, setQuoi] = useState(null)
  const navigate = useNavigate()
  const boite = useRef(null)
  useEffect(() => {
    const f = e => { if (boite.current && !boite.current.contains(e.target)) setMenu(false) }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])
  const choisir = q => { setMenu(false); setQuoi(q) }
  const option = 'block min-h-11 w-full cursor-pointer rounded-md px-3 py-2 text-left no-underline hover:bg-paper-2 focus-visible:bg-paper-2'
  return (
    <div ref={boite} className="relative" onKeyDown={e => { if (e.key === 'Escape') setMenu(false) }}>
      <button type="button" className={`${btn.primary} whitespace-nowrap`} onClick={() => setMenu(!menu)} aria-expanded={menu} aria-haspopup="true">+ Nouveau</button>
      {menu && (
        <div className={`${card} absolute left-0 top-full z-40 mt-1 w-56 p-1 shadow-lg sm:right-0 sm:left-auto`}>
          <button type="button" className={option} onClick={() => choisir('entreprise')} autoFocus>Entreprise</button>
          <button type="button" className={option} onClick={() => choisir('tache')}>Tâche</button>
          <button type="button" className={option} onClick={() => choisir('affaire')}>Affaire</button>
        </div>
      )}
      {quoi === 'entreprise' && <NouvelleEntreprise onFermer={() => setQuoi(null)} onCree={r => { setQuoi(null); const id = idCree(r, 'entreprise'); if (id) navigate(lienFiche(id)) }} />}
      {quoi === 'tache' && <NouvelleTache onFermer={() => setQuoi(null)} onCree={() => setQuoi(null)} />}
      {quoi === 'affaire' && <NouvelleAffaire onFermer={() => setQuoi(null)} onCree={() => setQuoi(null)} />}
    </div>
  )
}

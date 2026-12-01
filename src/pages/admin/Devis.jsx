// Devis : liste filtrable avec totaux, et création depuis une entreprise (?vue=devis&entreprise=ID l'ouvre directement).
// Exporte aussi les petits outils communs aux écrans « ventes » (Factures, éditions, impression, paramètres).
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { btn } from '../../components/ui'
import { Alert, card, input } from '../../espace/ui'
import { crm, euros, dateCourte, Modale, Pastille, Vide, TON_DEVIS } from '../../espace/crm'

// ---------- Outils communs aux écrans ventes ----------

/** Petit bouton secondaire (même forme que dans l'administration). */
export const petit = 'inline-flex min-h-11 items-center justify-center rounded-full border border-rule bg-paper px-4 text-sm font-semibold text-ink no-underline cursor-pointer hover:border-pen hover:text-pen active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60'
export const petitDanger = `${petit} border-error text-error hover:border-error hover:text-error`
export const boutonDanger = `${btn.primary} bg-error hover:bg-ink disabled:hover:bg-error`

/** Adresses de l'administration : lien({ vue: 'devis', id: 3 }) → « /espace-client/admin/?vue=devis&id=3 » ; aller(...) y va. */
export function useAdresse() {
  const { pathname } = useLocation()
  const [, setParams] = useSearchParams()
  const propre = p => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)]))
  return {
    lien: p => `${pathname}?${new URLSearchParams(propre(p))}`,
    aller: (p, opts) => { setParams(propre(p), opts); if (!opts?.replace) window.scrollTo(0, 0) },
  }
}

/** Date du jour au format « 2026-12-01 ». */
export const aujourdhui = () => new Date().toLocaleDateString('sv-SE')

/** « 2026-12-01 » + 30 jours → « 2026-12-31 ». */
export function ajouterJours(date, jours) {
  if (!date) return ''
  const d = new Date(String(date).slice(0, 10) + 'T12:00:00')
  if (Number.isNaN(d.getTime())) return ''
  d.setDate(d.getDate() + (Number(jours) || 0))
  return d.toLocaleDateString('sv-SE')
}

/** Nom du client d'un devis ou d'une facture, quelle que soit la forme renvoyée par le serveur. */
export function nomEntreprise(x) {
  return x?.entreprise_nom || x?.entreprise?.nom || x?.nom_entreprise
    || (x?.entreprise_id ? `Entreprise n° ${x.entreprise_id}` : '')
}

/** Lit un champ JSON qui peut arriver en texte ou déjà en objet. */
export function lireJson(v, defaut) {
  if (v == null || v === '') return defaut
  if (typeof v !== 'string') return v
  try { return JSON.parse(v) } catch { return defaut }
}
export const lireLignes = v => { const l = lireJson(v, []); return Array.isArray(l) ? l : [] }

/** « 1 234,5 » → 1234.5 */
export const nombre = v => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0
export const totalDe = lignes => Math.round(lignes.reduce((s, l) => s + nombre(l.quantite) * nombre(l.prix_unitaire), 0) * 100) / 100
export const somme = docs => docs.reduce((s, d) => s + (Number(d.total) || 0), 0)

/** Liste renvoyée par le serveur : tableau direct ou enveloppé ({ devis: [...] }). */
export function enTableau(r, cle) {
  if (Array.isArray(r)) return r
  if (Array.isArray(r?.[cle])) return r[cle]
  if (Array.isArray(r?.liste)) return r.liste
  return []
}

/** Fiche renvoyée par le serveur → { doc, entreprise, parametres }.
 *  Facture émise : émetteur et client figés (clés emetteur/client, ou champ instantane). */
export function deballer(r, cle) {
  const doc = r?.[cle] && typeof r[cle] === 'object' && !Array.isArray(r[cle]) ? r[cle] : r
  const fige = lireJson(doc?.instantane ?? r?.instantane, null)
  return {
    doc,
    entreprise: fige?.client ?? r?.client ?? doc?.client ?? r?.entreprise ?? doc?.entreprise ?? null,
    parametres: fige?.emetteur ?? r?.emetteur ?? doc?.emetteur ?? r?.parametres ?? doc?.parametres ?? null,
  }
}

export function Chargement({ texte = 'Chargement…' }) {
  return <p className="py-8 text-center text-muted" role="status">{texte}</p>
}

/** Erreur de chargement avec bouton « Réessayer ». */
export function ErreurChargement({ quoi, message, onReessayer }) {
  return (
    <Alert>
      <p>Impossible de charger {quoi} : {message}</p>
      {onReessayer && <button type="button" className={`${petit} mt-3`} onClick={onReessayer}>Réessayer</button>}
    </Alert>
  )
}

/** En-tête d'écran : titre, phrase d'aide, boutons. */
export function EnTete({ titre, aide, children }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 className="text-3xl leading-tight [overflow-wrap:anywhere]">{titre}</h2>
        {aide && <div className="mt-1 max-w-[70ch] text-muted">{aide}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  )
}

/** Fenêtre « Êtes-vous sûr ? » avant une action définitive. */
export function Confirmation({ titre, libelle = 'Confirmer', danger = false, enCours, erreur, onConfirmer, onFermer, children }) {
  return (
    <Modale titre={titre} onFermer={onFermer}>
      {erreur && <Alert>{erreur}</Alert>}
      <div className="space-y-2">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className={btn.ghost} onClick={onFermer}>Annuler</button>
        <button type="button" className={danger ? boutonDanger : btn.primary} onClick={onConfirmer} disabled={enCours}>{enCours ? 'Un instant…' : libelle}</button>
      </div>
    </Modale>
  )
}

/** Onglets de statut avec le nombre de documents et le total de chacun. */
export function FiltreStatuts({ statuts, documents, actif, onChoisir, tons }) {
  const onglets = [{ cle: '', libelle: 'Tous' }, ...statuts.map(s => ({ cle: s, libelle: s.charAt(0).toUpperCase() + s.slice(1) }))]
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
      {onglets.map(o => {
        const liste = o.cle ? documents.filter(d => d.statut === o.cle) : documents
        const choisi = actif === o.cle
        return (
          <button key={o.cle || 'tous'} type="button" aria-pressed={choisi} onClick={() => onChoisir(o.cle)}
            className={`min-h-11 cursor-pointer rounded-md border px-3 py-2 text-left ${choisi ? 'border-pen bg-paper-2' : 'border-rule bg-paper hover:border-pen'}`}>
            <span className="flex items-center gap-2 text-sm font-semibold">
              {o.cle && tons ? <Pastille ton={tons[o.cle]}>{o.libelle}</Pastille> : o.libelle}
              <span className="text-muted tabular-nums">{liste.length}</span>
            </span>
            <span className="mt-0.5 block text-xs text-muted tabular-nums">{euros(somme(liste))}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Choix d'une entreprise avec recherche. valeur = { id, nom } ou null. */
export function ChoixEntreprise({ valeur, onChoisir }) {
  const [q, setQ] = useState('')
  const [resultats, setResultats] = useState([])
  const [etat, setEtat] = useState('charge') // charge | pret | erreur
  useEffect(() => {
    if (valeur) return
    let annule = false
    setEtat('charge')
    const t = setTimeout(() => {
      crm.get('/entreprises?q=' + encodeURIComponent(q.trim()))
        .then(r => { if (!annule) { setResultats(enTableau(r, 'entreprises').slice(0, 8)); setEtat('pret') } })
        .catch(() => { if (!annule) setEtat('erreur') })
    }, 250)
    return () => { annule = true; clearTimeout(t) }
  }, [q, valeur])

  if (valeur) {
    return (
      <div className="flex min-h-12 items-center justify-between gap-3 rounded-md border border-pen bg-paper-2 px-3">
        <span className="font-medium">{valeur.nom}</span>
        <button type="button" className={`${petit} border-transparent`} onClick={() => onChoisir(null)}>Changer</button>
      </div>
    )
  }
  return (
    <div>
      <input type="search" className={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, commune ou métier…" autoFocus aria-label="Chercher une entreprise" />
      <div className="mt-2 max-h-64 overflow-y-auto rounded-md border border-rule" aria-live="polite">
        {etat === 'erreur' && <p className="p-3 text-sm text-error">Impossible de charger les entreprises. Vérifiez votre connexion et réessayez.</p>}
        {etat !== 'erreur' && resultats.length === 0 && <p className="p-3 text-sm text-muted">{etat === 'charge' ? 'Recherche…' : 'Aucune entreprise trouvée. Créez-la d’abord dans « Entreprises ».'}</p>}
        {resultats.map(e => (
          <button key={e.id} type="button" onClick={() => onChoisir({ id: e.id, nom: e.nom })}
            className="block min-h-11 w-full cursor-pointer border-b border-rule px-3 py-2 text-left last:border-b-0 hover:bg-paper-2">
            <span className="font-medium">{e.nom}</span>
            <span className="ml-2 text-sm text-muted">{[e.metier, e.commune].filter(Boolean).join(' · ')}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Choix facultatif d'une affaire en cours de l'entreprise choisie. */
function ChoixAffaire({ entrepriseId, valeur, onChoisir }) {
  const [affaires, setAffaires] = useState([])
  useEffect(() => {
    setAffaires([])
    if (!entrepriseId) return
    let annule = false
    crm.get('/entreprises/' + entrepriseId)
      .then(r => { if (!annule) setAffaires((r.affaires || []).filter(a => !['gagné', 'perdu'].includes(a.etape))) })
      .catch(() => {})
    return () => { annule = true }
  }, [entrepriseId])
  if (!affaires.length) return null
  return (
    <div className="mb-5">
      <label htmlFor="devis-affaire" className="mb-2 block font-medium">Affaire liée (facultatif)</label>
      <select id="devis-affaire" className={input} value={valeur ?? ''} onChange={e => onChoisir(e.target.value ? Number(e.target.value) : null)}>
        <option value="">Aucune</option>
        {affaires.map(a => <option key={a.id} value={a.id}>{a.titre} ({a.etape})</option>)}
      </select>
      <p className="mt-2 text-sm text-muted">L’affaire avancera toute seule dans le pipeline (devis envoyé, gagné ou perdu).</p>
    </div>
  )
}

export const idCree = (r, cle) => r?.id ?? r?.[cle]?.id

export function estExpire(d) {
  return d.statut === 'envoyé' && d.date && ajouterJours(d.date, d.validite_jours ?? 30) < aujourdhui()
}

// ---------- Écran « Devis » ----------

const STATUTS = ['brouillon', 'envoyé', 'accepté', 'refusé']

function NouveauDevis({ depart, onFermer, onCree }) {
  const [entreprise, setEntreprise] = useState(depart?.entreprise ?? null)
  const [affaire, setAffaire] = useState(depart?.affaire ?? null)
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)
  async function creer() {
    setEnCours(true); setErreur('')
    try {
      const r = await crm.post('/devis', { entreprise_id: entreprise.id, ...(affaire ? { affaire_id: affaire } : {}) })
      onCree(idCree(r, 'devis'))
    } catch (e) { setErreur(e.message); setEnCours(false) }
  }
  return (
    <Modale titre="Nouveau devis" onFermer={onFermer}>
      {erreur && <Alert>{erreur}</Alert>}
      <p className="mb-2 font-medium">Pour quelle entreprise ?</p>
      <div className="mb-5"><ChoixEntreprise valeur={entreprise} onChoisir={e => { setEntreprise(e); setAffaire(null) }} /></div>
      {entreprise && <ChoixAffaire entrepriseId={entreprise.id} valeur={affaire} onChoisir={setAffaire} />}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className={btn.ghost} onClick={onFermer}>Annuler</button>
        <button type="button" className={btn.primary} onClick={creer} disabled={!entreprise || enCours}>{enCours ? 'Création…' : 'Créer le devis'}</button>
      </div>
    </Modale>
  )
}

export default function Devis() {
  const [params] = useSearchParams()
  const { lien, aller } = useAdresse()
  const [devis, setDevis] = useState(null)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [nouveau, setNouveau] = useState(null) // null = fermé, sinon { entreprise?, affaire? }
  const statut = STATUTS.includes(params.get('statut')) ? params.get('statut') : ''
  const entrepriseDemandee = Number(params.get('entreprise')) || null

  function charger() {
    setErreur('')
    crm.get('/devis').then(r => setDevis(enTableau(r, 'devis'))).catch(e => setErreur(e.message))
  }
  useEffect(charger, [])

  // Ouverture directe depuis une fiche entreprise : ?vue=devis&entreprise=12(&affaire=3)
  useEffect(() => {
    if (!entrepriseDemandee) return
    let annule = false
    const affaire = Number(params.get('affaire')) || null
    crm.get('/entreprises/' + entrepriseDemandee)
      .then(r => { if (!annule) setNouveau({ entreprise: { id: entrepriseDemandee, nom: (r.entreprise ?? r).nom }, affaire }) })
      .catch(() => { if (!annule) setNouveau({}) })
    return () => { annule = true }
  }, [entrepriseDemandee]) // eslint-disable-line react-hooks/exhaustive-deps

  const fermer = () => { setNouveau(null); if (entrepriseDemandee) aller({ vue: 'devis', statut }, { replace: true }) }

  const visibles = useMemo(() => {
    if (!devis) return []
    const t = q.trim().toLowerCase()
    return devis
      .filter(d => !statut || d.statut === statut)
      .filter(d => !t || `${d.numero ?? ''} ${nomEntreprise(d)}`.toLowerCase().includes(t))
  }, [devis, statut, q])

  return (
    <div>
      <EnTete titre="Devis" aide="Vos propositions de prix : préparez-les en brouillon, envoyez-les, puis notez la réponse du client.">
        <button type="button" className={btn.primary} onClick={() => setNouveau({})}>Nouveau devis</button>
      </EnTete>
      {erreur && <ErreurChargement quoi="les devis" message={erreur} onReessayer={charger} />}
      {!devis && !erreur && <Chargement />}
      {devis && (
        <>
          <FiltreStatuts statuts={STATUTS} documents={devis} actif={statut} tons={TON_DEVIS}
            onChoisir={s => aller({ vue: 'devis', statut: s }, { replace: true })} />
          {devis.length > 5 && (
            <label className="mb-4 block max-w-sm">
              <span className="sr-only">Chercher un devis</span>
              <input type="search" className={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Client ou numéro…" />
            </label>
          )}
          {devis.length === 0 ? (
            <Vide titre="Aucun devis pour l’instant.">Cliquez sur « Nouveau devis » et choisissez l’entreprise concernée.</Vide>
          ) : visibles.length === 0 ? (
            <Vide titre="Aucun devis ne correspond à ce filtre." />
          ) : (
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full min-w-[36rem] text-sm">
                <thead className="border-b border-rule text-left text-muted">
                  <tr><th className="p-3 font-medium">Numéro</th><th className="p-3 font-medium">Client</th><th className="p-3 font-medium">Date</th><th className="p-3 font-medium">Statut</th><th className="p-3 text-right font-medium">Total</th></tr>
                </thead>
                <tbody>
                  {visibles.map(d => (
                    <tr key={d.id} className="border-b border-rule last:border-b-0 hover:bg-paper-2">
                      <td className="p-3"><Link to={lien({ vue: 'devis', id: d.id })} className="font-medium text-pen underline-offset-4 hover:underline">{d.numero || 'Brouillon'}</Link></td>
                      <td className="p-3">{nomEntreprise(d)}</td>
                      <td className="p-3 whitespace-nowrap text-muted">{dateCourte(d.date)}</td>
                      <td className="p-3"><span className="flex flex-wrap gap-1"><Pastille ton={TON_DEVIS[d.statut]}>{d.statut}</Pastille>{estExpire(d) && <Pastille ton="rouge">expiré</Pastille>}</span></td>
                      <td className="p-3 text-right font-medium whitespace-nowrap tabular-nums">{euros(d.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t border-rule bg-paper-2"><td colSpan={4} className="p-3 text-right text-muted">Total affiché ({visibles.length})</td><td className="p-3 text-right font-semibold whitespace-nowrap tabular-nums">{euros(somme(visibles))}</td></tr></tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {nouveau && <NouveauDevis depart={nouveau} onFermer={fermer} onCree={id => { setNouveau(null); if (id) aller({ vue: 'devis', id }); else { fermer(); charger() } }} />}
    </div>
  )
}

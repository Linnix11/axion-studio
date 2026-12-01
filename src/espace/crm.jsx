// CRM de l'administration : appels à public/api/crm/crm.php, formats et petits composants communs à ses écrans.
// Contrat de l'API : docs/crm-admin.md. Composants de base de l'espace : src/espace/ui.jsx (Alert, Badge, Field, card, input…).
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { card } from './ui'

export class CrmErreur extends Error {
  constructor(statut, corps) {
    super(corps?.message || (statut === 0 ? 'Le serveur ne répond pas. Vérifiez votre connexion.' : 'Une erreur est survenue. Réessayez.'))
    this.statut = statut
    this.code = corps?.error || ''
    this.champs = corps?.fields || {}
  }
}

async function appel(methode, chemin, corps) {
  const opts = { method: methode, credentials: 'same-origin', headers: { Accept: 'application/json' } }
  if (methode !== 'GET') {
    opts.headers['Content-Type'] = 'application/json'
    opts.headers['X-Requested-With'] = 'axion'
    opts.body = JSON.stringify(corps ?? {})
  }
  const [p, q] = chemin.split('?')
  let res
  try { res = await fetch(`/api/crm/crm.php?p=${encodeURIComponent(p)}${q ? '&' + q : ''}`, opts) } catch { throw new CrmErreur(0) }
  const donnees = await res.json().catch(() => ({}))
  if (!res.ok || donnees.ok === false) throw new CrmErreur(res.status, donnees)
  return donnees
}

/** crm.get('/entreprises?type=client'), crm.post('/devis', {...}), crm.put(...), crm.del(...) */
export const crm = {
  get: chemin => appel('GET', chemin),
  post: (chemin, corps) => appel('POST', chemin, corps),
  put: (chemin, corps) => appel('PUT', chemin, corps),
  del: chemin => appel('DELETE', chemin),
}

/** 1234.5 → « 1 234,50 € » */
export const euros = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0)
/** « 2026-12-01 » ou « 2026-12-01 10:00:00 » → « 1 déc. 2026 » */
export const dateCourte = d => (d ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(String(d).replace(' ', 'T'))) : '')

export const ETAPES = ['nouveau', 'contacté', 'audit planifié', 'audit fait', 'devis envoyé', 'gagné', 'perdu']
export const STATUTS_PROSPECTION = ['à analyser', 'à contacter', 'appelé', 'rappeler', 'intéressé', 'pas intéressé', 'désinscrit']
export const TYPES_ENTREPRISE = { prospect: 'Prospect', client: 'Client', ancien_client: 'Ancien client', partenaire: 'Partenaire' }

/** Pastille de statut, en mots simples. ton : neutre | bleu | vert | orange | rouge */
const TONS = { neutre: 'border border-rule bg-paper-2 text-ink', bleu: 'bg-pen text-on-pen', vert: 'bg-ok text-paper', orange: 'bg-marker text-on-marker', rouge: 'bg-error text-paper' }
export function Pastille({ ton = 'neutre', children }) {
  // max-w-full + truncate : une pastille ne peut jamais élargir la page, même avec un texte trop long
  return <span className={`inline-block max-w-full truncate rounded-full px-2.5 align-middle text-xs leading-6 font-semibold whitespace-nowrap ${TONS[ton] || TONS.neutre}`}>{children}</span>
}
export const TON_ETAPE = { nouveau: 'neutre', contacté: 'bleu', 'audit planifié': 'bleu', 'audit fait': 'bleu', 'devis envoyé': 'orange', gagné: 'vert', perdu: 'rouge' }
export const TON_DEVIS = { brouillon: 'neutre', envoyé: 'orange', accepté: 'vert', refusé: 'rouge' }
export const TON_FACTURE = { brouillon: 'neutre', émise: 'orange', payée: 'vert', annulée: 'rouge' }

/** Fenêtre par-dessus la page. Échap ou clic à côté ferme. */
export function Modale({ titre, onFermer, children, large = false }) {
  useEffect(() => {
    const f = e => { if (e.key === 'Escape') onFermer() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onFermer])
  // Rendue directement dans <body> : sinon une animation de la page la ferait passer sous l'en-tête du site
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/40 p-4 pt-[8vh]" onMouseDown={e => { if (e.target === e.currentTarget) onFermer() }}>
      <div role="dialog" aria-modal="true" aria-label={titre} className={`${card} w-full ${large ? 'max-w-3xl' : 'max-w-lg'} p-6 shadow-xl`}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl">{titre}</h2>
          <button type="button" onClick={onFermer} className="min-h-11 min-w-11 cursor-pointer text-2xl leading-none text-muted hover:text-ink" aria-label="Fermer">×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Bloc vide : rien à afficher, et quoi faire. */
export function Vide({ titre, children }) {
  return (
    <div className={`${card} p-6 text-center`}>
      <p className="font-medium">{titre}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

// Morceaux n8n de l'administration, repris tels quels de l'ancienne page (src/pages/EspaceAdmin.jsx) :
// synchronisations, workflows de démarchage, workflows sans client, journal des e-mails, aide.
// Leurs données viennent de api.admin.tableau() (src/espace/api.js). Contrat : docs/crm-admin.md.
import { useState } from 'react'
import { Link } from 'react-router'
import { textLink } from '../../components/ui'
import { api, messageErreur } from '../../espace/api'
import { Alert, Badge, SYNC_RETARD, card, depuis, input, n } from '../../espace/ui'

/** Petit bouton secondaire de l'administration. */
export const petit = 'inline-flex min-h-11 items-center justify-center rounded-full border border-rule bg-paper px-4 text-sm font-semibold text-ink cursor-pointer hover:border-pen hover:text-pen active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60'
/** Étiquette n8n d'un client de l'espace client. */
export const etiquette = c => `client-${c.slug}`
// Adresse de chaque n8n (nom d'instance envoyé par le workflow de suivi), pour ouvrir un workflow d'un clic
export const N8N_URL = { vps: 'https://n8n-ic2h.srv2151065.hstgr.cloud' }
// Workflows de démarchage : reconnus à leur nom (« Collecte de prospects », « … de prospection », « démarchage »)
export const estProspection = a => /prospect|d[ée]marchage/i.test(a.nom)

/** Une ligne par n8n : dernière synchronisation, retard en rouge (avec « Retirer »). */
export function Synchros({ synchros, onChange }) {
  const now = Date.now() / 1000
  const oublier = async s => {
    if (!window.confirm(`Retirer « ${s.instance} » ? Ses ${s.nb} workflows disparaissent de l’administration. S’il renvoie un jour des statuts, il réapparaîtra.`)) return
    try { await api.admin.oublier(s.instance); onChange() } catch { /* l'erreur réapparaîtra au prochain chargement */ }
  }
  if (!synchros.length) return <p className="mt-1 text-sm font-medium text-error">n8n n’a encore rien envoyé</p>
  return (
    <ul className="mt-1 text-sm text-muted">
      {synchros.map(s => {
        const retard = now - s.recu_le > SYNC_RETARD
        return (
          <li key={s.instance} className={`flex flex-wrap items-center gap-x-2 ${retard ? 'font-medium text-error' : ''}`}>
            n8n {s.instance}{' '}: {depuis(s.recu_le)}, {n(s.nb, 'workflow')}
            {retard && <button type="button" className={`${textLink} min-h-11 font-normal`} onClick={() => oublier(s)}>Retirer</button>}
          </li>
        )
      })}
    </ul>
  )
}

/** Les workflows de démarchage d'Axion Studio. `autos` : les workflows sans client (filtrés ici sur le nom). */
export function WorkflowsProspection({ autos }) {
  const liste = autos.filter(estProspection)
  const erreurs = liste.filter(a => a.etat === 'erreur').length
  return (
    <section aria-labelledby="prosp-titre">
      <h2 id="prosp-titre" className="text-2xl">Workflows de démarchage</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        Vos workflows de prospection dans n8n, avec leur état à la dernière synchronisation (toutes les 15 minutes).
        Ils apparaissent ici quand leur nom contient « prospect » ou « démarchage ». Rien n’est envoyé sans vous{' '}: les e-mails partent en brouillon.
      </p>
      {erreurs > 0 && <div className="mt-4"><Alert>{n(erreurs, 'workflow')} de démarchage en erreur{' '}: ouvrez-le dans n8n pour voir la cause.</Alert></div>}
      {liste.length === 0 ? (
        <p className="mt-6 text-muted">Aucun workflow de démarchage reçu de n8n pour l’instant.</p>
      ) : (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {liste.map(a => (
            <li key={a.id} className={`${card} flex flex-col p-5`}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 text-lg leading-tight font-medium">{a.nom}</h3>
                <Badge etat={a.etat} />
              </div>
              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">Dans n8n</dt><dd>{a.active ? 'Activé' : 'Désactivé (lancé à la main)'}</dd>
                <dt className="text-muted">Dernier passage</dt><dd>{depuis(a.derniere_execution)}</dd>
                <dt className="text-muted">7 derniers jours</dt><dd className="tabular-nums">{n(a.executions_7j, 'exécution')}, <span className={a.erreurs_7j ? 'font-medium text-error' : ''}>{n(a.erreurs_7j, 'erreur')}</span></dd>
              </dl>
              {N8N_URL[a.instance] && (
                <a href={`${N8N_URL[a.instance]}/workflow/${a.workflow_id}`} target="_blank" rel="noopener noreferrer" className={`${petit} mt-5 self-start`}>
                  Ouvrir dans n8n<span className="sr-only"> (nouvel onglet)</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Workflows envoyés par n8n sans étiquette client connue (hors démarchage), à rattacher à un client. */
export function WorkflowsSansClient({ orphelins, clients, onChange }) {
  const liste = orphelins.filter(a => !estProspection(a))   // la prospection a sa propre section
  return (
    <section id="sans-client" aria-labelledby="orph-titre" className="scroll-mt-6">
      <h2 id="orph-titre" className="text-2xl">Workflows sans client <span className="text-muted tabular-nums">({liste.length})</span></h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">Envoyés par n8n sans étiquette <code>client-…</code> connue. Rattachez-les à un client, ou laissez vos workflows internes ici.</p>
      {liste.length === 0
        ? <p className="mt-4 text-muted">Tous les workflows reçus de n8n sont rattachés à un client.</p>
        : <ul className={`${card} mt-4 divide-y divide-rule`}>{liste.map(a => <Rattacher key={a.id} a={a} clients={clients} onSaved={onChange} />)}</ul>}
    </section>
  )
}

function Rattacher({ a, clients, onSaved }) {
  const [state, setState] = useState('')
  const save = async v => {
    if (v === '') return
    setState('Rattachement…')
    try { await api.admin.automatisation({ id: a.id, client_id: Number(v) }); onSaved() } catch (e) { setState(messageErreur(e)) }
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
      <span className="min-w-0">
        <span className="block font-medium">{a.nom}</span>
        <span className="block text-sm text-muted">n8n {a.instance} · dernière exécution {depuis(a.derniere_execution)}</span>
      </span>
      <span className="flex items-center gap-3">
        {state && <span role="status" className="text-sm text-muted">{state}</span>}
        <select aria-label={`Rattacher ${a.nom} à un client`} className={`${input} min-h-11 w-auto py-2`} value="" onChange={e => save(e.target.value)} disabled={!clients.length}>
          <option value="">{clients.length ? 'Rattacher à…' : 'Aucun client'}</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.entreprise}</option>)}
        </select>
      </span>
    </li>
  )
}

/** Journal des derniers e-mails envoyés par le site (replié). */
export function JournalEmails({ emails }) {
  return (
    <details className={`${card} p-5`}>
      <summary className="cursor-pointer font-medium">Derniers e-mails envoyés</summary>
      {emails.length === 0 ? <p className="mt-2 text-sm text-muted">Aucun e-mail envoyé pour l’instant.</p> : (
        <>
          <p className="mt-2 text-sm text-muted">« Envoyé » : le serveur a accepté l’e-mail. S’il n’arrive pas, regardez les indésirables du destinataire.</p>
          <ul className="mt-3 divide-y divide-rule">
            {emails.map((m, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0"><span className="font-medium">{m.a}</span> <span className="text-muted">· {m.objet}</span></span>
                <span className={m.ok ? 'text-ok' : 'text-error'}>{m.ok ? 'Envoyé' : `Échec${m.erreur ? ` : ${m.erreur}` : ''}`} · {depuis(Date.parse(m.date) / 1000)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  )
}

/** Comment relier n8n à l'espace client (replié). */
export function AideN8n() {
  return (
    <details className={`${card} p-5`}>
      <summary className="cursor-pointer font-medium">Relier n8n</summary>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
        <li>Dans n8n, ajoutez à chaque workflow d’un client l’étiquette <code>client-</code> suivie de son identifiant (à copier sur sa fiche).</li>
        <li>Le workflow « Axion – Suivi des automatisations clients » envoie ici l’état des workflows étiquetés toutes les 15 minutes.</li>
        <li>Le détail (jeton, accès à l’API n8n) est dans <code>automatisations/n8n/README.md</code>. Voir aussi <Link to="/espace-client/" className={textLink}>la vue client</Link>.</li>
      </ol>
    </details>
  )
}

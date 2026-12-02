// Entreprises : prospects, clients et partenaires ; filtres (gardés dans l'adresse), création.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { btn, textLink } from '../../components/ui'
import { crm, dateCourte, Modale, Pastille, STATUTS_PROSPECTION, TYPES_ENTREPRISE, Vide } from '../../espace/crm'
import { Alert, Field, card, input } from '../../espace/ui'
import { Actions, EtatChargement, lienFiche, useDonnees, useEnvoi } from './Taches'

/** Couleur de la pastille d'un statut de prospection. */
export const TON_PROSPECTION = { 'à analyser': 'neutre', 'à contacter': 'bleu', appelé: 'neutre', rappeler: 'orange', intéressé: 'vert', 'pas intéressé': 'rouge', désinscrit: 'rouge' }

/** Modale de création d'une entreprise. onCree reçoit la réponse du serveur (l'entreprise créée). */
export function NouvelleEntreprise({ onFermer, onCree }) {
  const [f, setF] = useState({ nom: '', metier: '', commune: '', telephone: '', email: '', type: 'prospect' })
  const { erreur, champs, envoi, envoyer } = useEnvoi(onCree)
  const m = k => e => setF({ ...f, [k]: e.target.value })
  const champ = (k, label, props = {}) => (
    <Field id={`ne-${k}`} label={label} error={champs[k]}>
      <input id={`ne-${k}`} className={input} value={f[k]} onChange={m(k)} aria-invalid={champs[k] ? true : undefined} {...props} />
    </Field>
  )
  return (
    <Modale titre="Nouvelle entreprise" onFermer={onFermer}>
      <form onSubmit={e => { e.preventDefault(); envoyer(() => crm.post('/entreprises', { ...f, nom: f.nom.trim() })) }}>
        {erreur && <Alert>{erreur}</Alert>}
        {champ('nom', 'Nom', { required: true, autoFocus: true })}
        <div className="grid gap-x-4 sm:grid-cols-2">
          {champ('metier', 'Métier', { placeholder: 'ex. plombier' })}
          {champ('commune', 'Commune')}
          {champ('telephone', 'Téléphone', { type: 'tel' })}
          {champ('email', 'E-mail', { type: 'email' })}
        </div>
        <Field id="ne-type" label="Type" error={champs.type}>
          <select id="ne-type" className={input} value={f.type} onChange={m('type')}>
            {Object.entries(TYPES_ENTREPRISE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Actions onAnnuler={onFermer} envoi={envoi} libelle="Créer" desactive={!f.nom.trim()} />
      </form>
    </Modale>
  )
}

/** Identifiant de l'entité créée, que le serveur renvoie l'objet seul ou enveloppé. */
export const idCree = (r, cle) => r?.id ?? r?.[cle]?.id ?? null

/** prochaine_tache peut arriver en texte (date) ou en objet { titre, echeance }. */
function ProchaineTache({ t }) {
  if (!t) return <span className="text-muted">-</span>
  if (typeof t === 'string') return <span>{/^\d{4}-\d{2}-\d{2}/.test(t) ? dateCourte(t) : t}</span>
  return <span>{t.titre}{t.echeance && <span className="text-muted"> · {dateCourte(t.echeance)}</span>}</span>
}

/** Pastille « E-mail » : l'entreprise a une adresse e-mail (l'adresse complète au survol). */
function BadgeEmail({ email }) {
  return <span title={email}><Pastille ton="vert">E-mail</Pastille></span>
}

export default function Entreprises() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const type = params.get('type') || ''
  const statut = params.get('statut') || ''
  const q = params.get('q') || ''
  const avecEmail = params.get('email') || ''   // '' | 'oui' | 'non' : filtré ici, sans appel au serveur
  const [texte, setTexte] = useState(q)
  const [creation, setCreation] = useState(false)

  // Filtres dans l'adresse : le retour depuis une fiche les retrouve
  const filtrer = (k, v) => setParams(p => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })
  useEffect(() => {
    const t = texte.trim()
    if (t === q) return
    const m = setTimeout(() => filtrer('q', t), 300)
    return () => clearTimeout(m)
  }, [texte, q])   // filtrer change à chaque rendu : volontairement hors des dépendances

  const recherche = new URLSearchParams()
  if (q) recherche.set('q', q)
  if (type) recherche.set('type', type)
  if (statut) recherche.set('statut', statut)
  const { donnees, erreur, chargement, recharger } = useDonnees(`/entreprises${recherche.size ? '?' + recherche : ''}`)
  const filtre = !!(q || type || statut || avecEmail)
  const liste = (donnees || []).filter(e => !avecEmail || (avecEmail === 'oui') === !!e.email)
  const nbAvecEmail = (donnees || []).filter(e => e.email).length
  const toutAfficher = () => { setTexte(''); setParams({ vue: 'entreprises' }, { replace: true }) }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-3xl">Entreprises</h2>
          <p className="mt-1 max-w-[70ch] text-muted">Prospects, clients et partenaires. Choisissez une entreprise pour ouvrir sa fiche.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="?vue=parametres#import-titre" className={btn.ghost}>Importer des prospects</Link>
          <button type="button" className={btn.primary} onClick={() => setCreation(true)}>+ Nouvelle entreprise</button>
        </div>
      </div>

      <div className={`${card} mt-6 mb-5 grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]`}>
        <label>
          <span className="sr-only">Chercher une entreprise</span>
          <input type="search" className={input} value={texte} onChange={e => setTexte(e.target.value)} placeholder="Nom, métier, commune…" />
        </label>
        <label>
          <span className="sr-only">Type</span>
          <select className={input} value={type} onChange={e => filtrer('type', e.target.value)}>
            <option value="">Tous les types</option>
            {Object.entries(TYPES_ENTREPRISE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Statut de prospection</span>
          <select className={input} value={statut} onChange={e => filtrer('statut', e.target.value)}>
            <option value="">Tous les statuts</option>
            {STATUTS_PROSPECTION.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Adresse e-mail</span>
          <select className={input} value={avecEmail} onChange={e => filtrer('email', e.target.value)}>
            <option value="">Avec ou sans e-mail</option>
            <option value="oui">Avec e-mail{donnees ? ` (${nbAvecEmail})` : ''}</option>
            <option value="non">Sans e-mail</option>
          </select>
        </label>
      </div>

      <EtatChargement chargement={chargement && !donnees} erreur={erreur} recharger={recharger} />
      {donnees && liste.length === 0 && (filtre
        ? <Vide titre="Aucune entreprise ne correspond">
            Essayez d’autres filtres.{' '}
            <button type="button" className={`${textLink} cursor-pointer`} onClick={toutAfficher}>Tout afficher</button>
          </Vide>
        : <Vide titre="Aucune entreprise pour l’instant">Importez vos prospects ou créez une entreprise avec les boutons en haut.</Vide>)}

      {liste.length > 0 && (
        <>
          <p className="mb-2 text-sm text-muted">{liste.length} entreprise{liste.length > 1 ? 's' : ''}</p>
          {/* Tableau sur grand écran */}
          <div className={`${card} hidden overflow-x-auto md:block`}>
            <table className="w-full text-left">
              <thead className="border-b border-rule text-sm text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Entreprise</th><th className="px-4 py-3 font-medium">Commune</th>
                  <th className="px-4 py-3 font-medium">Statut</th><th className="px-4 py-3 font-medium">Affaires</th>
                  <th className="px-4 py-3 font-medium">Prochaine tâche</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {liste.map(e => (
                  <tr key={e.id} className="cursor-pointer hover:bg-paper-2" onClick={() => navigate(lienFiche(e.id))}>
                    <td className="px-4 py-3">
                      <Link to={lienFiche(e.id)} className="font-medium hover:text-pen hover:underline" onClick={ev => ev.stopPropagation()}>{e.nom}</Link>
                      <span className="block text-sm text-muted">{[TYPES_ENTREPRISE[e.type] || e.type, e.metier, e.client_id ? 'espace client' : ''].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td className="px-4 py-3">{e.commune}</td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap gap-1.5">
                        {e.statut_prospection && <Pastille ton={TON_PROSPECTION[e.statut_prospection]}>{e.statut_prospection}</Pastille>}
                        {e.email && <BadgeEmail email={e.email} />}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{e.nb_affaires || 0}</td>
                    <td className="px-4 py-3"><ProchaineTache t={e.prochaine_tache} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Cartes sur téléphone */}
          <ul className="space-y-2 md:hidden">
            {liste.map(e => (
              <li key={e.id}>
                <Link to={lienFiche(e.id)} className={`${card} block p-4 no-underline hover:border-pen`}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium break-words">{e.nom}</span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                      {e.statut_prospection && <Pastille ton={TON_PROSPECTION[e.statut_prospection]}>{e.statut_prospection}</Pastille>}
                      {e.email && <BadgeEmail email={e.email} />}
                    </span>
                  </span>
                  <span className="block text-sm text-muted">{[TYPES_ENTREPRISE[e.type] || e.type, e.metier, e.commune].filter(Boolean).join(' · ')}</span>
                  {e.prochaine_tache && <span className="mt-1 block text-sm">Prochaine tâche : <ProchaineTache t={e.prochaine_tache} /></span>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {creation && <NouvelleEntreprise onFermer={() => setCreation(false)} onCree={r => { setCreation(false); const id = idCree(r, 'entreprise'); if (id) navigate(lienFiche(id)) }} />}
    </div>
  )
}

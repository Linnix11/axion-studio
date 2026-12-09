// Fiche d'une entreprise : coordonnées, contacts, tâches, affaires, devis et factures, historique, « Noter un appel ».
// Si l'entreprise a un compte de l'espace client (`client`), la fiche montre aussi tout ce que montrait l'ancienne fiche client :
// accès au compte, étiquette n8n, contrat, automatisations n8n (phrase et visibilité), accès demandés (coffre), suppression.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { btn, textLink } from '../../components/ui'
import { offers } from '../../data'
import { api, messageErreur } from '../../espace/api'
import {
  crm, dateCourte, euros, Modale, Pastille, STATUTS_PROSPECTION, TON_DEVIS, TON_ETAPE, TON_FACTURE, TYPES_ENTREPRISE, Vide,
} from '../../espace/crm'
import { Alert, Badge, ETATS, Field, Legende, activite, card, dateLongue, depuis, input } from '../../espace/ui'
import { TON_PROSPECTION } from './Entreprises'
import { N8N_URL, etiquette, petit } from './n8n'
import { Actions, EtatChargement, LigneTache, NouvelleAffaire, NouvelleTache, discret, jourIso, signalerMaj, useDonnees, useEnvoi } from './Taches'

// ---------- Noter un appel (aussi utilisé par l'accueil) ----------

const RESULTATS_APPEL = [
  { valeur: 'pas répondu', statut: 'appelé', rappel: 2, tache: 'Rappeler (pas de réponse)' },
  { valeur: 'rappeler', statut: 'rappeler', rappel: 1, tache: 'Rappeler' },
  { valeur: 'intéressé', statut: 'intéressé', rappel: 3, tache: 'Relancer : envoyer une proposition' },
  { valeur: 'pas intéressé', statut: 'pas intéressé', rappel: null, tache: '' },
  { valeur: 'désinscrit', statut: 'désinscrit', rappel: null, tache: '' },
]
const tel = t => `tel:${String(t).replace(/\s/g, '')}`

/** Modale « Noter un appel » : résultat, résumé, rappel facultatif ; met à jour le statut de prospection.
 *  Le rappel passe par `rappel_le` : le serveur crée la tâche (docs/crm-admin.md). */
export function NoterAppel({ entreprise, onFermer, onFait }) {
  const [resultat, setResultat] = useState('')
  const [resume, setResume] = useState('')
  const [rappel, setRappel] = useState(false)
  const [echeance, setEcheance] = useState(() => jourIso(1))
  const { erreur, envoi, envoyer } = useEnvoi(onFait)
  const [manque, setManque] = useState('')

  const choisir = r => {
    setResultat(r.valeur); setManque('')
    setRappel(r.rappel != null)
    if (r.rappel != null) setEcheance(jourIso(r.rappel))
  }
  const enregistrer = e => {
    e.preventDefault()
    if (!resultat) { setManque('Choisissez le résultat de l’appel.'); return }
    const r = RESULTATS_APPEL.find(x => x.valeur === resultat)
    envoyer(() => crm.post(`/entreprises/${entreprise.id}/activites`, {
      type: 'appel', resultat, resume: resume.trim() || `Appel : ${resultat}`, statut_prospection: r.statut,
      ...(rappel && echeance ? { rappel_le: echeance } : {}),
    }))
  }
  return (
    <Modale titre={`Appel : ${entreprise.nom}`} onFermer={onFermer}>
      <form onSubmit={enregistrer}>
        {entreprise.telephone && <p className="mb-4">Téléphone : <a className="font-semibold text-pen" href={tel(entreprise.telephone)}>{entreprise.telephone}</a></p>}
        {(erreur || manque) && <Alert>{erreur || manque}</Alert>}
        <fieldset className="mb-5">
          <legend className="mb-2 font-medium">Résultat de l’appel</legend>
          <div className="flex flex-wrap gap-2">
            {RESULTATS_APPEL.map(r => (
              <label key={r.valeur} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm has-focus-visible:outline-3 has-focus-visible:outline-pen ${resultat === r.valeur ? 'border-pen bg-pen font-semibold text-on-pen' : 'border-rule bg-paper hover:border-pen'}`}>
                <input type="radio" name="resultat" className="sr-only" checked={resultat === r.valeur} onChange={() => choisir(r)} />
                {r.valeur}
              </label>
            ))}
          </div>
          {resultat === 'désinscrit' && <p className="mt-2 text-sm text-error">L’entreprise ne veut plus être contactée : elle ne sera plus proposée.</p>}
        </fieldset>
        <Field id="appel-resume" label="Résumé (facultatif)">
          <textarea id="appel-resume" className={`${input} resize-y`} rows={3} value={resume} onChange={e => setResume(e.target.value)} placeholder="Ce qui a été dit, avec qui…" />
        </Field>
        <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-3 font-medium">
          <input type="checkbox" className="size-5 accent-pen" checked={rappel} onChange={e => setRappel(e.target.checked)} />
          Créer une tâche de rappel
        </label>
        {rappel && (
          <Field id="appel-rappel" label="Rappeler le">
            <input id="appel-rappel" type="date" className={input} value={echeance} onChange={e => setEcheance(e.target.value)} />
          </Field>
        )}
        <Actions onAnnuler={onFermer} envoi={envoi} libelle="Enregistrer l’appel" />
      </form>
    </Modale>
  )
}

// ---------- Morceaux de la fiche ----------

function Bloc({ titre, action, children, id }) {
  return (
    <section aria-labelledby={id} className={`${card} p-4 sm:p-5`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-lg font-medium">{titre}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

const CHAMPS_ENTREPRISE = [
  ['nom', 'Nom'], ['metier', 'Métier'], ['telephone', 'Téléphone', 'tel'], ['email', 'E-mail', 'email'],
  ['adresse', 'Adresse'], ['code_postal', 'Code postal'], ['commune', 'Commune'], ['site', 'Site internet'],
  ['siren', 'SIREN'], ['source', 'Source'], ['tags', 'Étiquettes'],
]

function Coordonnees({ e }) {
  const [edition, setEdition] = useState(false)
  const [f, setF] = useState(e)
  const { erreur, champs, envoi, envoyer } = useEnvoi(() => setEdition(false))
  const ouvrir = () => { setF(e); setEdition(true) }
  const enregistrer = ev => {
    ev.preventDefault()
    const corps = {}
    for (const [k] of CHAMPS_ENTREPRISE) corps[k] = f[k] ?? ''
    if (!corps.siren) corps.siren = null
    Object.assign(corps, { type: f.type, statut_prospection: f.statut_prospection, notes: f.notes ?? '', score: f.score === '' ? null : f.score })
    envoyer(() => crm.put(`/entreprises/${e.id}`, corps))
  }
  if (!edition) {
    const lignes = [
      ['Téléphone', e.telephone && <a className="text-pen hover:underline" href={tel(e.telephone)}>{e.telephone}</a>],
      ['E-mail', e.email && <a className="break-all text-pen hover:underline" href={`mailto:${e.email}`}>{e.email}</a>],
      ['Adresse', [e.adresse, [e.code_postal, e.commune].filter(Boolean).join(' ')].filter(Boolean).join(', ')],
      ['Site', e.site && <a className="break-all text-pen hover:underline" href={/^https?:/.test(e.site) ? e.site : `https://${e.site}`} target="_blank" rel="noopener noreferrer">{e.site}<span className="sr-only"> (nouvel onglet)</span></a>],
      ['SIREN', e.siren], ['Source', e.source], ['Étiquettes', e.tags], ['Score', e.score != null && e.score !== '' ? String(e.score) : ''],
    ].filter(([, v]) => v)
    return (
      <Bloc id="coord-titre" titre="Coordonnées" action={<button type="button" className={discret} onClick={ouvrir}>Modifier</button>}>
        {lignes.length ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            {lignes.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0">{v}</dd></div>)}
          </dl>
        ) : <p className="text-sm text-muted">Aucune coordonnée. Choisissez « Modifier » pour en ajouter.</p>}
        {e.notes && <p className="mt-3 border-t border-rule pt-3 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">{e.notes}</p>}
      </Bloc>
    )
  }
  const m = k => ev => setF({ ...f, [k]: ev.target.value })
  return (
    <Bloc id="coord-titre" titre="Modifier les coordonnées">
      <form onSubmit={enregistrer}>
        {erreur && <Alert>{erreur}</Alert>}
        <div className="grid gap-x-4 sm:grid-cols-2">
          {CHAMPS_ENTREPRISE.map(([k, l, t]) => (
            <Field key={k} id={`co-${k}`} label={l} error={champs[k]}>
              <input id={`co-${k}`} className={input} type={t || 'text'} value={f[k] ?? ''} onChange={m(k)} required={k === 'nom'} />
            </Field>
          ))}
          <Field id="co-type" label="Type" error={champs.type}>
            <select id="co-type" className={input} value={f.type} onChange={m('type')}>{Object.entries(TYPES_ENTREPRISE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </Field>
          <Field id="co-statut" label="Statut de prospection" error={champs.statut_prospection}>
            <select id="co-statut" className={input} value={f.statut_prospection} onChange={m('statut_prospection')}>{STATUTS_PROSPECTION.map(s => <option key={s}>{s}</option>)}</select>
          </Field>
        </div>
        <Field id="co-notes" label="Notes" error={champs.notes}>
          <textarea id="co-notes" className={`${input} resize-y`} rows={4} value={f.notes ?? ''} onChange={m('notes')} />
        </Field>
        <Actions onAnnuler={() => setEdition(false)} envoi={envoi} libelle="Enregistrer" />
      </form>
    </Bloc>
  )
}

function ModaleContact({ entrepriseId, contact, onFermer }) {
  const [f, setF] = useState(contact || { prenom: '', nom: '', role: '', telephone: '', email: '', notes: '' })
  const [confirmer, setConfirmer] = useState(false)
  const { erreur, champs, envoi, envoyer } = useEnvoi(onFermer)
  const m = k => e => setF({ ...f, [k]: e.target.value })
  const enregistrer = e => {
    e.preventDefault()
    const corps = { prenom: f.prenom, nom: f.nom, role: f.role, telephone: f.telephone, email: f.email, notes: f.notes ?? '' }
    envoyer(() => (contact ? crm.put(`/contacts/${contact.id}`, corps) : crm.post(`/entreprises/${entrepriseId}/contacts`, corps)))
  }
  const champ = (k, label, props = {}) => (
    <Field id={`ct-${k}`} label={label} error={champs[k]}>
      <input id={`ct-${k}`} className={input} value={f[k] ?? ''} onChange={m(k)} {...props} />
    </Field>
  )
  const suppression = contact && (confirmer
    ? <span className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${petit} border-error text-error hover:border-error hover:text-error`} onClick={() => envoyer(() => crm.del(`/contacts/${contact.id}`))}>Oui, supprimer</button>
        <button type="button" className={petit} onClick={() => setConfirmer(false)}>Non</button>
      </span>
    : <button type="button" className={`${petit} text-error hover:border-error hover:text-error`} onClick={() => setConfirmer(true)}>Supprimer</button>)
  return (
    <Modale titre={contact ? 'Modifier le contact' : 'Nouveau contact'} onFermer={onFermer}>
      <form onSubmit={enregistrer}>
        {erreur && <Alert>{erreur}</Alert>}
        <div className="grid gap-x-4 sm:grid-cols-2">
          {champ('prenom', 'Prénom', { autoFocus: true })}
          {champ('nom', 'Nom')}
          {champ('role', 'Rôle', { placeholder: 'ex. gérant' })}
          {champ('telephone', 'Téléphone', { type: 'tel' })}
        </div>
        {champ('email', 'E-mail', { type: 'email' })}
        <Actions onAnnuler={onFermer} envoi={envoi} libelle="Enregistrer" gauche={suppression} />
      </form>
    </Modale>
  )
}

const LIBELLE_ACTIVITE = { appel: 'Appel', email: 'E-mail', rdv: 'Rendez-vous', note: 'Note', courrier: 'Courrier', systeme: 'Suivi' }

/** Une activité de l'historique. Les longs textes (analyse, script d'appel) sont repliés et gardent leurs retours à la ligne. */
function Activite({ a }) {
  // Un résultat court (« intéressé », « rappeler »…) s'affiche en pastille ; un long texte importé (analyse, script d'appel)
  // arrive dans « resultat » avec un titre dans « resume » : il se lit replié, sous ce titre.
  const resultatCourt = a.resultat && a.resultat.length <= 30 ? a.resultat : ''
  const titre = a.resultat && !resultatCourt ? String(a.resume || '') : ''
  const texte = titre ? String(a.resultat) : String(a.resume || '')
  const long = !!titre || texte.length > 280 || texte.split('\n').length > 5
  const premiereLigne = titre || texte.split('\n').find(l => l.trim())?.replace(/^#+\s*/, '') || ''
  return (
    <li className="min-w-0 py-3">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Pastille ton={a.type === 'appel' ? 'bleu' : 'neutre'}>{LIBELLE_ACTIVITE[a.type] || a.type}</Pastille>
        <span>{dateCourte(a.date)}{a.date?.length > 10 ? ` à ${a.date.slice(11, 16)}` : ''}</span>
        {resultatCourt && <Pastille ton={resultatCourt === 'intéressé' ? 'vert' : resultatCourt === 'pas intéressé' || resultatCourt === 'désinscrit' ? 'rouge' : 'orange'}>{resultatCourt}</Pastille>}
      </div>
      {long ? (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-2 font-medium">{premiereLigne.slice(0, 120) || 'Voir le texte'} <span className="font-normal text-pen">(lire)</span></summary>
          <div className="mt-2 max-h-[60vh] overflow-y-auto rounded-md bg-paper-2 p-3 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap">{texte}</div>
        </details>
      ) : <p className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">{texte}</p>}
    </li>
  )
}

function NouvelleNote({ entrepriseId }) {
  const [texte, setTexte] = useState('')
  const [type, setType] = useState('note')
  const { erreur, envoi, envoyer } = useEnvoi(() => setTexte(''))
  const ajouter = e => {
    e.preventDefault()
    if (texte.trim()) envoyer(() => crm.post(`/entreprises/${entrepriseId}/activites`, { type, resume: texte.trim(), resultat: '' }))
  }
  return (
    <form onSubmit={ajouter} className="mb-2 flex flex-wrap gap-2">
      <select className={`${input} w-auto`} value={type} onChange={e => setType(e.target.value)} aria-label="Type de note">
        <option value="note">Note</option><option value="email">E-mail</option><option value="rdv">Rendez-vous</option><option value="courrier">Courrier</option>
      </select>
      <input className={`${input} min-w-40 flex-1`} value={texte} onChange={e => setTexte(e.target.value)} placeholder="Ajouter une note à l’historique" aria-label="Note" />
      <button type="submit" className={petit} disabled={envoi || !texte.trim()}>{envoi ? 'Ajout…' : 'Ajouter'}</button>
      {erreur && <p className="w-full text-sm text-error">Note non enregistrée : {erreur}</p>}
    </form>
  )
}

// ---------- Page ----------

/** « 2026-12-12 10:05:00 » → « 12/12 à 10 h 05 » */
const jourHeure = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)} à ${Number(d.slice(11, 13))} h ${d.slice(14, 16)}` : '')

/** Maquette personnalisée : ouvertures par le prospect (celles faites depuis l'administration ne comptent pas). */
function LigneMaquette({ m }) {
  return (
    <p className="mt-2 text-sm text-muted">
      Maquette{' '}: {m.vues > 0 ? `ouverte ${m.vues} fois, dernière le ${jourHeure(m.derniere_vue)}` : 'pas encore ouverte'}
      {' · '}
      <a href={m.url} target="_blank" rel="noopener" className={textLink}>Voir<span className="sr-only"> la maquette (nouvel onglet)</span></a>
    </p>
  )
}

export default function FicheEntreprise({ id, tableau }) {
  const navigate = useNavigate()
  const { donnees, erreur, introuvable, chargement, recharger } = useDonnees(`/entreprises/${id}`)
  const [modale, setModale] = useState(null)
  const [message, setMessage] = useState({ ton: 'ok', texte: '' })
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)

  const retour = <p className="mb-4"><Link to="?vue=entreprises" className={`${textLink} inline-flex min-h-11 items-center`}>← Entreprises</Link></p>
  if (!donnees) return (
    <div>
      {retour}
      {introuvable ? <Vide titre="Cette entreprise n’existe plus">Elle a peut-être été supprimée. Revenez à la liste des entreprises.</Vide>
        : <EtatChargement chargement={chargement} erreur={erreur} recharger={recharger} />}
    </div>
  )
  const { entreprise: e, contacts = [], affaires = [], activites = [], taches = [], devis = [], factures = [], client = null, maquette = null } = donnees
  const historique = [...activites].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id)
  const tachesTriees = [...taches].sort((a, b) => (a.fait - b.fait) || String(a.echeance || '9').localeCompare(String(b.echeance || '9')))
  const dire = (texte, ton = 'ok') => setMessage({ ton, texte })

  const supprimer = async () => {
    dire('')
    try { await crm.del(`/entreprises/${e.id}`); signalerMaj(); navigate('?vue=entreprises') }
    catch (x) { setConfirmerSuppression(false); dire(`Suppression refusée : ${x.message}`, 'error') }
  }

  return (
    <div>
      {retour}
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl [overflow-wrap:anywhere] md:text-4xl">{e.nom}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-muted">
            <Pastille ton={e.type === 'client' ? 'vert' : 'neutre'}>{TYPES_ENTREPRISE[e.type] || e.type}</Pastille>
            {e.statut_prospection && <Pastille ton={TON_PROSPECTION[e.statut_prospection]}>{e.statut_prospection}</Pastille>}
            {client && <a href="#espace-client" className={`${textLink} text-sm`}>Espace client</a>}
            <span>{[e.metier, e.commune].filter(Boolean).join(' · ')}</span>
          </div>
          {maquette && <LigneMaquette m={maquette} />}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={btn.primary} onClick={() => setModale({ type: 'appel' })}>Noter un appel</button>
          <Link to={`?vue=devis&entreprise=${e.id}`} className={btn.ghost}>Nouveau devis</Link>
        </div>
      </header>
      {message.texte && <Alert tone={message.ton}>{message.texte}</Alert>}

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-4">
          <Coordonnees key={e.maj_le || e.id} e={e} />

          <Bloc id="contacts-titre" titre="Contacts" action={<button type="button" className={discret} onClick={() => setModale({ type: 'contact' })}>+ Ajouter</button>}>
            {contacts.length === 0 ? <p className="text-sm text-muted">Aucun contact enregistré.</p> : (
              <ul className="divide-y divide-rule">
                {contacts.map(c => (
                  <li key={c.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{[c.prenom, c.nom].filter(Boolean).join(' ') || 'Sans nom'}{c.role && <span className="font-normal text-muted"> · {c.role}</span>}</p>
                      <p className="break-all text-muted">
                        {c.telephone && <a className="text-pen hover:underline" href={tel(c.telephone)}>{c.telephone}</a>}
                        {c.telephone && c.email && ' · '}
                        {c.email && <a className="text-pen hover:underline" href={`mailto:${c.email}`}>{c.email}</a>}
                      </p>
                    </div>
                    <button type="button" className={discret} onClick={() => setModale({ type: 'contact', contact: c })}>Modifier</button>
                  </li>
                ))}
              </ul>
            )}
          </Bloc>

          <Bloc id="taches-titre" titre="Tâches" action={<button type="button" className={discret} onClick={() => setModale({ type: 'tache' })}>+ Ajouter</button>}>
            {tachesTriees.length === 0 ? <p className="text-sm text-muted">Aucune tâche pour cette entreprise.</p>
              : <ul className="divide-y divide-rule">{tachesTriees.map(t => <LigneTache key={t.id} tache={t} masquerEntreprise />)}</ul>}
          </Bloc>

          <Bloc id="affaires-titre" titre="Affaires" action={<button type="button" className={discret} onClick={() => setModale({ type: 'affaire' })}>+ Ajouter</button>}>
            {affaires.length === 0 ? <p className="text-sm text-muted">Aucune affaire en cours.</p> : (
              <ul className="divide-y divide-rule">
                {affaires.map(a => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium">{a.titre}</span>
                    <span className="flex items-center gap-2"><span className="tabular-nums">{euros(a.montant)}</span><Pastille ton={TON_ETAPE[a.etape]}>{a.etape}</Pastille></span>
                    {a.etape === 'perdu' && a.raison_perte && <p className="w-full text-muted">Raison : {a.raison_perte}</p>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1"><Link to="?vue=pipeline" className={`${textLink} inline-flex min-h-11 items-center text-sm`}>Voir le pipeline</Link></p>
          </Bloc>

          <Bloc id="ventes-titre" titre="Devis et factures" action={<Link to={`?vue=factures&entreprise=${e.id}`} className={discret}>+ Facture</Link>}>
            {devis.length === 0 && factures.length === 0 ? <p className="text-sm text-muted">Aucun devis ni facture.</p> : (
              <ul className="divide-y divide-rule text-sm">
                {devis.map(d => (
                  <li key={'d' + d.id}><Link to={`?vue=devis&id=${d.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 no-underline hover:text-pen">
                    <span>Devis {d.numero || '(brouillon)'} · {dateCourte(d.date)}</span>
                    <span className="flex items-center gap-2 tabular-nums">{euros(d.total)}<Pastille ton={TON_DEVIS[d.statut]}>{d.statut}</Pastille></span>
                  </Link></li>
                ))}
                {factures.map(f => (
                  <li key={'f' + f.id}><Link to={`?vue=factures&id=${f.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 no-underline hover:text-pen">
                    <span>{f.nature === 'avoir' ? 'Avoir' : 'Facture'} {f.numero || '(brouillon)'} · {dateCourte(f.date)}</span>
                    <span className="flex items-center gap-2 tabular-nums">{euros(f.total)}<Pastille ton={TON_FACTURE[f.statut]}>{f.statut}</Pastille></span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Bloc>
        </div>

        <Bloc id="historique-titre" titre="Historique">
          <NouvelleNote entrepriseId={e.id} />
          {historique.length === 0 ? <Vide titre="Rien dans l’historique">Notez un appel ou ajoutez une note pour garder une trace.</Vide>
            : <ul className="divide-y divide-rule">{historique.map(a => <Activite key={a.id} a={a} />)}</ul>}
        </Bloc>
      </div>

      {client
        ? <CompteClient key={client.id} clientId={client.id} clients={tableau?.clients || []} onSupprime={texte => dire(texte)} />
        : <SansCompte entreprise={e} contacts={contacts} onCree={texte => dire(texte)} />}

      <div className="mt-12 border-t border-rule pt-4">
        {client ? (
          <p className="text-sm text-muted">Pour supprimer cette entreprise, supprimez d’abord son espace client (ci-dessus).</p>
        ) : confirmerSuppression ? (
          <div className="flex flex-wrap items-center gap-3">
            <span>Supprimer « {e.nom} » et tout son historique{' '}? C’est définitif.</span>
            <button type="button" className={`${btn.primary} bg-error hover:bg-ink`} onClick={supprimer}>Oui, supprimer</button>
            <button type="button" className={btn.ghost} onClick={() => setConfirmerSuppression(false)}>Annuler</button>
          </div>
        ) : (
          <button type="button" className="inline-flex min-h-11 cursor-pointer items-center text-sm text-muted hover:text-error" onClick={() => setConfirmerSuppression(true)}>Supprimer l’entreprise…</button>
        )}
      </div>

      {modale?.type === 'appel' && <NoterAppel entreprise={e} onFermer={() => setModale(null)} onFait={() => { setModale(null); dire('Appel noté dans l’historique.') }} />}
      {modale?.type === 'contact' && <ModaleContact entrepriseId={e.id} contact={modale.contact} onFermer={() => setModale(null)} />}
      {modale?.type === 'tache' && <NouvelleTache entrepriseId={e.id} titreInitial={`Rappeler ${e.nom}`} onFermer={() => setModale(null)} onCree={() => setModale(null)} />}
      {modale?.type === 'affaire' && <NouvelleAffaire entrepriseId={e.id} onFermer={() => setModale(null)} onCree={() => setModale(null)} />}
    </div>
  )
}

// ---------- Espace client : pas encore de compte ----------

const STATUTS = { actif: 'En cours', pause: 'En pause', termine: 'Terminé' }
const COMPTES = { invite: 'Invité', actif: 'Compte actif', suspendu: 'Accès suspendu', 'sans-compte': 'Sans compte' }
const FORMULES = offers.filter(o => o.name !== 'Audit').map(o => o.name).concat('Projet + suivi mensuel')

function SansCompte({ entreprise: e, contacts, onCree }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <section id="espace-client" aria-labelledby="ec-titre" className={`${card} mt-10 scroll-mt-6 p-5`}>
      <h3 id="ec-titre" className="text-xl">Espace client</h3>
      <p className="mt-1 max-w-[70ch] text-muted">Pas encore de compte. À la signature, créez son espace{' '}: il y suit ses automatisations et vous fournit ses accès de façon chiffrée.</p>
      <button type="button" className={`${btn.primary} mt-4`} onClick={() => setOuvert(true)}>Créer l’espace client</button>
      {ouvert && <CreerEspaceClient entreprise={e} contacts={contacts} onFermer={() => setOuvert(false)} onCree={texte => { setOuvert(false); onCree(texte) }} />}
    </section>
  )
}

function CreerEspaceClient({ entreprise: e, contacts, onFermer, onCree }) {
  const premier = contacts[0]
  const [v, set] = useState(() => ({
    contact: premier ? [premier.prenom, premier.nom].filter(Boolean).join(' ') : '',
    email: e.email || premier?.email || '', telephone: e.telephone || premier?.telephone || '',
    formule: 'Projet', date_contrat: jourIso(), suivi: false, envoyer: true,
  }))
  const fini = r => {
    const tag = r?.client?.slug ? ` Posez l’étiquette ${etiquette(r.client)} sur ses workflows n8n.` : ''
    onCree(r?.mail_envoye === false || !v.envoyer ? `Espace client créé, sans e-mail envoyé.${tag}` : `Espace client créé : l’e-mail d’accès est parti à ${v.email}.${tag}`)
  }
  const { erreur, champs, envoi, envoyer } = useEnvoi(fini)
  const [errEmail, setErrEmail] = useState('')
  const champ = (k, label, props = {}) => (
    <Field id={`ec-${k}`} label={label} error={k === 'email' ? errEmail || champs.email : champs[k]}>
      <input id={`ec-${k}`} className={input} value={v[k] ?? ''} onChange={x => set({ ...v, [k]: x.target.value })} {...props} />
    </Field>
  )
  const valider = x => {
    x.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { setErrEmail('Indiquez une adresse e-mail valide, par ex. nom@exemple.fr.'); return }
    setErrEmail('')
    envoyer(() => crm.post(`/entreprises/${e.id}/espace-client`, { ...v, entreprise: e.nom }))
  }
  return (
    <Modale titre={`Espace client de ${e.nom}`} onFermer={onFermer}>
      <form noValidate onSubmit={valider} aria-busy={envoi}>
        <p className="mb-5 text-muted">Le client reçoit l’adresse de son espace, son identifiant et un lien pour choisir son mot de passe (valable 7 jours).</p>
        {erreur && <Alert>{erreur}</Alert>}
        <div className="grid gap-x-4 sm:grid-cols-2">
          {champ('contact', 'Nom du contact', { autoComplete: 'off' })}
          {champ('email', 'E-mail (identifiant de connexion)', { type: 'email', autoComplete: 'off' })}
          {champ('telephone', 'Téléphone (facultatif)', { type: 'tel' })}
          <Field id="ec-formule" label="Formule" error={champs.formule}>
            <input id="ec-formule" list="ec-formules" className={input} value={v.formule} onChange={x => set({ ...v, formule: x.target.value })} />
            <datalist id="ec-formules">{FORMULES.map(x => <option key={x} value={x} />)}</datalist>
          </Field>
          {champ('date_contrat', 'Date du contrat', { type: 'date' })}
          <label className="mb-5 flex min-h-12 items-center gap-3 self-end">
            <input type="checkbox" className="size-5" checked={v.suivi} onChange={x => set({ ...v, suivi: x.target.checked })} />
            Suivi mensuel souscrit
          </label>
        </div>
        <label className="mb-5 flex min-h-12 items-center gap-3 font-medium">
          <input type="checkbox" className="size-5" checked={v.envoyer} onChange={x => set({ ...v, envoyer: x.target.checked })} />
          Envoyer l’e-mail d’accès maintenant
        </label>
        <Actions onAnnuler={onFermer} envoi={envoi} enCours="Création…" libelle={v.envoyer ? 'Créer et envoyer l’accès' : 'Créer l’espace client'} />
      </form>
    </Modale>
  )
}

// ---------- Espace client : compte existant (ancienne fiche client) ----------

function CompteClient({ clientId, clients, onSupprime }) {
  const [d, setD] = useState(null)
  const [msg, setMsg] = useState({ tone: 'ok', text: '' })
  const [edition, setEdition] = useState(false)
  const defile = useRef(false)

  const charger = useCallback(() => api.admin.client(clientId).then(setD).catch(e => setMsg({ tone: 'error', text: messageErreur(e) })), [clientId])
  useEffect(() => { charger() }, [charger])
  const recharger = () => { charger(); signalerMaj() }
  // Arrivée depuis l'accueil (« Voir », « Écrire ») : on descend jusqu'à l'espace client une fois chargé
  useEffect(() => {
    if (d && !defile.current && window.location.hash === '#espace-client') { defile.current = true; document.getElementById('espace-client')?.scrollIntoView() }
  }, [d])

  const titre = <h3 id="ec-titre" className="text-2xl">Espace client</h3>
  if (!d) return (
    <section id="espace-client" aria-labelledby="ec-titre" className="mt-12 scroll-mt-6 border-t border-rule pt-8">
      {titre}
      <div className="mt-4">{msg.text ? <Alert>{msg.text} <button type="button" className="min-h-11 cursor-pointer font-semibold underline" onClick={charger}>Réessayer</button></Alert> : <p className="text-muted" role="status">Chargement…</p>}</div>
    </section>
  )
  const c = d.client
  const rang = { erreur: 0, ok: 1, attente: 2, demande: 3, pause: 4, retiree: 5 }   // les problèmes d'abord, comme chez le client
  const autos = [...d.automatisations].sort((a, b) => (rang[a.etat] ?? 9) - (rang[b.etat] ?? 9))
  const presentes = autos.filter(a => a.etat !== 'retiree')

  return (
    <section id="espace-client" aria-labelledby="ec-titre" className="mt-12 scroll-mt-6 border-t border-rule pt-8">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {titre}
        {c.statut !== 'actif' && <span className="text-muted">{STATUTS[c.statut]}</span>}
      </div>
      <p className="mt-1 text-muted">{[c.entreprise, c.contact, c.email, c.telephone].filter(Boolean).join(' · ')}</p>
      {msg.text && <div className="mt-5"><Alert tone={msg.tone}>{msg.text}</Alert></div>}

      <div className="mt-6 grid min-w-0 grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section aria-labelledby="autos-titre" className="min-w-0">
          <h4 id="autos-titre" className="text-xl">Automatisations n8n <span className="text-muted tabular-nums">({presentes.length})</span></h4>
          {presentes.length > 0 && <p className="mt-1 text-sm text-muted">Le client en voit {presentes.filter(a => a.visible).length} sur {presentes.length}, avec la phrase « Ce que le client lit » sous le nom.</p>}
          {autos.length === 0 ? (
            <div className={`${card} mt-4 p-5`}>
              <p>Aucune pour l’instant.</p>
              <p className="mt-1 text-muted">Dans n8n, ajoutez l’étiquette <code>{etiquette(c)}</code> à ses workflows : ils apparaissent ici au plus tard 15 minutes après.</p>
            </div>
          ) : (
            <ul className={`${card} mt-4 divide-y divide-rule`}>
              {autos.map(a => <LigneAutomatisation key={a.id} a={a} clients={clients} onSaved={recharger} />)}
            </ul>
          )}
          <div className="mt-4"><Legende pour="admin" /></div>
        </section>

        <AccesClient acces={d.acces || []} client={c} onChange={recharger} />

        <aside className="order-first grid gap-4 lg:order-none lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Acces c={c} onDone={(tone, text) => { setMsg({ tone, text }); recharger() }} />
          <section aria-labelledby="n8n-titre" className={`${card} p-5`}>
            <h4 id="n8n-titre" className="font-medium">Étiquette n8n</h4>
            <Copier texte={etiquette(c)} />
          </section>
          <section aria-labelledby="contrat-titre" className={`${card} p-5`}>
            <div className="flex items-center justify-between gap-3">
              <h4 id="contrat-titre" className="font-medium">Contrat</h4>
              {!edition && <button type="button" className={petit} onClick={() => setEdition(true)}>Modifier</button>}
            </div>
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Formule</dt><dd>{c.formule || '-'}</dd>
              <dt className="text-muted">Signé le</dt><dd>{dateLongue(c.date_contrat) || '-'}</dd>
              <dt className="text-muted">Suivi</dt><dd>{c.suivi ? 'Mensuel' : 'Non'}</dd>
            </dl>
            {c.notes && <p className="mt-3 border-t border-rule pt-3 text-sm [overflow-wrap:anywhere] whitespace-pre-line">{c.notes}</p>}
          </section>
        </aside>
      </div>

      {edition && <Edition client={c} onFin={text => { setEdition(false); if (text) { setMsg({ tone: 'ok', text }); recharger() } }} />}
      <Suppression client={c} onDone={() => { signalerMaj(); onSupprime(`L’espace client de ${c.entreprise} a été supprimé : compte et liens d’accès effacés. La fiche et son historique restent.`) }} />
    </section>
  )
}

function ChampsClient({ v, set, errors }) {
  const f = (k, label, props = {}, hint) => (
    <Field id={`cc-${k}`} label={label} error={errors[k]} hint={hint}>
      <input id={`cc-${k}`} className={input} value={v[k] ?? ''} onChange={e => set({ ...v, [k]: e.target.value })}
             aria-invalid={errors[k] ? true : undefined} {...props} />
    </Field>
  )
  return (
    <>
      <div className="grid gap-x-5 sm:grid-cols-2">
        {f('entreprise', 'Entreprise')}
        {f('contact', 'Nom du contact', { autoComplete: 'off' })}
        <Field id="cc-email" label="E-mail (identifiant)" hint="L’identifiant ne se modifie pas.">
          <input id="cc-email" className={`${input} text-muted`} value={v.email} readOnly />
        </Field>
        {f('telephone', 'Téléphone (facultatif)', { type: 'tel' })}
        <Field id="cc-formule" label="Formule">
          <input id="cc-formule" list="cc-formules" className={input} value={v.formule ?? ''} onChange={e => set({ ...v, formule: e.target.value })} />
          <datalist id="cc-formules">{FORMULES.map(x => <option key={x} value={x} />)}</datalist>
        </Field>
        {f('date_contrat', 'Date du contrat', { type: 'date' })}
        <Field id="cc-statut" label="Statut du client">
          <select id="cc-statut" className={input} value={v.statut} onChange={e => set({ ...v, statut: e.target.value })}>
            {Object.entries(STATUTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <label className="mb-5 flex min-h-12 items-center gap-3 self-end text-base">
          <input type="checkbox" className="size-5" checked={!!v.suivi} onChange={e => set({ ...v, suivi: e.target.checked })} />
          Suivi mensuel souscrit
        </label>
      </div>
      <Field id="cc-notes" label="Notes internes (jamais visibles par le client)">
        <textarea id="cc-notes" rows={3} className={`${input} resize-y`} value={v.notes ?? ''} onChange={e => set({ ...v, notes: e.target.value })} />
      </Field>
    </>
  )
}

function Copier({ texte }) {
  const [ok, setOk] = useState(false)
  const copier = async () => { try { await navigator.clipboard.writeText(texte); setOk(true); setTimeout(() => setOk(false), 2000) } catch { /* sélection manuelle possible */ } }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <code className="min-w-0 [overflow-wrap:anywhere]">{texte}</code>
      <button type="button" className={petit} onClick={copier}>{ok ? 'Copié' : 'Copier'}</button>
    </div>
  )
}

function Acces({ c, onDone }) {
  const [busy, setBusy] = useState('')
  const [confirmer, setConfirmer] = useState(false)
  const go = async (nom, fn, ok) => {
    setBusy(nom)
    try { const r = await fn(); onDone(r?.mail_envoye === false ? 'error' : 'ok', r?.mail_envoye === false ? 'L’e-mail n’est pas parti : voir le journal des e-mails (Paramètres).' : ok) }
    catch (e) { onDone('error', messageErreur(e)) }
    finally { setBusy(''); setConfirmer(false) }
  }
  const etat = c.compte === 'invite' ? 'Mot de passe pas encore choisi.'
    : c.compte === 'suspendu' ? 'Le client ne peut plus se connecter.'
    : c.compte === 'actif' ? (c.derniere_connexion ? `Dernière connexion ${depuis(c.derniere_connexion)}.` : 'Jamais connecté.') : 'Aucun compte.'
  return (
    <section aria-labelledby="acces-titre" className={`${card} p-5`}>
      <h4 id="acces-titre" className="font-medium">Accès : {COMPTES[c.compte]}</h4>
      <p className="mt-1 text-sm text-muted">{etat}</p>
      {c.compte !== 'sans-compte' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {c.compte === 'suspendu' ? (
            <button type="button" disabled={!!busy} className={petit} onClick={() => go('acces', () => api.admin.acces(c.id, true), 'Accès rétabli.')}>Rétablir l’accès</button>
          ) : confirmer ? (
            <>
              <button type="button" disabled={!!busy} className={`${petit} border-error text-error hover:border-error hover:text-error`}
                      onClick={() => go('acces', () => api.admin.acces(c.id, false), 'Accès suspendu : le client est déconnecté.')}>Oui, suspendre</button>
              <button type="button" className={petit} onClick={() => setConfirmer(false)}>Annuler</button>
            </>
          ) : (
            <>
              <button type="button" disabled={!!busy} className={petit}
                      onClick={() => go('renvoyer', () => api.admin.renvoyer(c.id), `Nouvel e-mail d’accès envoyé à ${c.email}. Le lien précédent ne fonctionne plus.`)}>
                {busy === 'renvoyer' ? 'Envoi…' : 'Renvoyer l’accès'}
              </button>
              <button type="button" className={petit} onClick={() => setConfirmer(true)}>Suspendre</button>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function Edition({ client, onFin }) {
  const [v, set] = useState(client)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const formRef = useRef(null)
  // Le formulaire s'ouvre sous la liste des automatisations : on l'amène à l'écran
  useEffect(() => { formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); formRef.current?.querySelector('input')?.focus({ preventScroll: true }) }, [])
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError('')
    try { await api.admin.modifier(v); onFin('Contrat enregistré.') }
    catch (err) { setErrors(err.fields || {}); setError(messageErreur(err)) } finally { setBusy(false) }
  }
  return (
    <form ref={formRef} noValidate onSubmit={submit} className={`${card} mt-10 max-w-3xl scroll-mt-6 p-6`} aria-labelledby="edit-titre">
      <h4 id="edit-titre" className="mb-5 text-2xl">Modifier le contrat</h4>
      {error && <Alert>{error}</Alert>}
      <ChampsClient v={v} set={set} errors={errors} />
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={btn.primary}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        <button type="button" className={btn.ghost} onClick={() => onFin('')}>Annuler</button>
      </div>
    </form>
  )
}

function Suppression({ client, onDone }) {
  const [saisie, setSaisie] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async e => {
    e.preventDefault()
    if (saisie.trim() !== client.entreprise) { setError('Recopiez exactement le nom de l’entreprise.'); return }
    setBusy(true)
    try { await api.admin.supprimer(client.id, saisie.trim()); onDone() } catch (err) { setError(err.fields?.confirmation || messageErreur(err)) } finally { setBusy(false) }
  }
  return (
    <details className="mt-12 max-w-3xl border-t border-rule pt-4">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-muted hover:text-error">Supprimer l’espace client…</summary>
      <p className="mt-2 max-w-[62ch] text-sm text-muted">Efface définitivement le compte du client, son contrat et ses liens d’accès. La fiche de l’entreprise et son historique restent. Les workflows n8n ne sont pas touchés : ils repassent dans « Workflows sans client » (onglet Automatisations). Impossible à annuler.</p>
      <form noValidate onSubmit={go} className="mt-4 max-w-md">
        <Field id="confirmation" label={`Pour confirmer, recopiez « ${client.entreprise} »`} error={error}>
          <input id="confirmation" className={input} value={saisie} autoComplete="off" onChange={e => { setSaisie(e.target.value); setError('') }} aria-invalid={error ? true : undefined} />
        </Field>
        <button type="submit" disabled={busy} className={`${btn.primary} bg-error hover:bg-ink`}>{busy ? 'Suppression…' : `Supprimer l’espace de ${client.entreprise}`}</button>
      </form>
    </details>
  )
}

function LigneAutomatisation({ a, clients, onSaved }) {
  const [desc, setDesc] = useState(a.description)
  const [state, setState] = useState('')
  const save = async patch => {
    setState('Enregistrement…')
    try { await api.admin.automatisation({ id: a.id, ...patch }); setState('Enregistré'); onSaved?.() }
    catch (e) { setState(messageErreur(e)) }
  }
  return (
    <li className={`p-5 ${a.etat === 'retiree' ? 'opacity-70' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{a.nom}</p>
          <p className="text-sm text-muted">{activite(a)}</p>
        </div>
        <Badge etat={a.etat} />
      </div>
      {ETATS[a.etat]?.admin && a.etat !== 'attente' && <p className={`mt-2 text-sm ${a.etat === 'erreur' ? 'text-error' : 'text-muted'}`}>{ETATS[a.etat].admin}</p>}
      {N8N_URL[a.instance] && a.etat !== 'retiree' && (
        <a href={`${N8N_URL[a.instance]}/workflow/${a.workflow_id}${a.etat === 'erreur' ? '/executions' : ''}`} target="_blank" rel="noopener noreferrer" className={`${petit} mt-3`}>
          {a.etat === 'erreur' ? 'Voir l’erreur dans n8n' : 'Ouvrir dans n8n'}<span className="sr-only"> (nouvel onglet)</span>
        </a>
      )}
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (desc !== a.description) save({ description: desc }) }}>
        <label className="min-w-0 flex-1 basis-64">
          <span className="mb-1 block text-sm text-muted">Ce que le client lit</span>
          <input className={input} value={desc} maxLength={500} placeholder="Une phrase simple : ce qu’elle fait pour lui" onChange={e => setDesc(e.target.value)} />
        </label>
        {desc !== a.description && <button type="submit" className={`${petit} min-h-12`}>Enregistrer</button>}
      </form>
      {a.visible && !a.description.trim() && a.etat !== 'retiree' && <p className="mt-1 text-sm text-error">Sans cette phrase, le client ne voit que le nom technique «{' '}{a.nom}{' '}».</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5" checked={a.visible} onChange={e => save({ visible: e.target.checked, ...(desc !== a.description && { description: desc }) })} />
          Visible par le client
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <span className="text-muted">Client</span>
          <select className={`${input} min-h-11 w-auto py-1 text-sm`} value={a.client_id ?? ''} onChange={e => save({ client_id: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Aucun (détacher)</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.entreprise}</option>)}
          </select>
        </label>
        <span className="text-muted">n8n {a.instance} · #{a.workflow_id}</span>
        {state && <span role="status" className="text-muted">{state}</span>}
      </div>
    </li>
  )
}

// ---------- Accès que le client fournit chiffrés (coffre) ----------

const ETAT_ACCES_ADMIN = { demande: 'Demandé au client', recu: 'Reçu chiffré, installation en cours', installe: 'Installé dans n8n', erreur: 'Échec de l’installation' }
// Modèles : le type et les noms de champs exacts de n8n (vérifiés dans n8n 2.47)
const MODELES = {
  jeton: { titre: 'Clé API ou jeton (en-tête Authorization: Bearer)', type: 'httpBearerAuth', champs: [{ cle: 'token', libelle: 'Clé API' }] },
  entete: { titre: 'Clé API dans un en-tête précis', type: 'httpHeaderAuth', champs: [{ cle: 'value', libelle: 'Clé API' }], entete: true },
  identifiant: { titre: 'Identifiant et mot de passe', type: 'httpBasicAuth', champs: [{ cle: 'user', libelle: 'Identifiant' }, { cle: 'password', libelle: 'Mot de passe' }] },
  autre: { titre: 'Autre type d’accès n8n', type: '', champs: [] },
}

function AccesClient({ acces, client, onChange }) {
  const [state, setState] = useState({})
  const [retrait, setRetrait] = useState(null)
  const agir = async (id, fn, texte) => {
    setState(s => ({ ...s, [id]: 'Un instant…' }))
    try { await fn(); setState(s => ({ ...s, [id]: texte })); onChange() } catch (e) { setState(s => ({ ...s, [id]: messageErreur(e) })) }
  }
  return (
    <section aria-labelledby="coffre-titre" className="min-w-0 lg:col-start-1">
      <h4 id="coffre-titre" className="text-xl">Accès fournis par le client <span className="text-muted tabular-nums">({acces.length})</span></h4>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">Le client saisit ses clés et mots de passe dans son espace{' '}: ils sont chiffrés dans son navigateur et installés directement dans n8n par le serveur. Vous ne voyez jamais leur valeur, ici comme dans n8n.</p>
      {acces.length > 0 && (
        <ul className={`${card} mt-4 divide-y divide-rule`}>
          {acces.map(a => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-5">
              <span className="min-w-0">
                <span className="block font-medium">{a.libelle}</span>
                <span className={`block text-sm ${a.statut === 'erreur' ? 'text-error' : a.statut === 'installe' ? 'text-ok' : 'text-muted'}`}>
                  {ETAT_ACCES_ADMIN[a.statut]}{a.statut === 'installe' && a.installe_le ? ` ${depuis(a.installe_le)}` : ''}{a.statut === 'erreur' && a.erreur ? ` : ${a.erreur}` : ''}
                </span>
                <span className="block text-sm text-muted">n8n{' '}: <code>{a.type}</code>{a.n8n_id ? <> · accès <code>{a.n8n_id}</code></> : null}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {state[a.id] && <span role="status" className="text-sm text-muted">{state[a.id]}</span>}
                {retrait === a.id ? (
                  <>
                    <span className="w-full text-sm text-muted">Un accès déjà installé reste dans n8n : supprimez-le aussi là-bas s’il ne sert plus.</span>
                    <button type="button" className={`${petit} border-error text-error hover:border-error hover:text-error`} onClick={() => { setRetrait(null); agir(a.id, () => api.admin.accesSupprimer(a.id), 'Retiré.') }}>Oui, retirer</button>
                    <button type="button" className={petit} onClick={() => setRetrait(null)}>Annuler</button>
                  </>
                ) : (
                  <>
                    {(a.statut === 'installe' || a.statut === 'erreur') && <button type="button" className={petit} onClick={() => agir(a.id, () => api.admin.accesRedemander(a.id), 'Redemandé au client.')}>Redemander</button>}
                    <button type="button" className={petit} onClick={() => setRetrait(a.id)}>Retirer</button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <NouvelAcces client={client} onCree={onChange} />
    </section>
  )
}

function NouvelAcces({ client, onCree }) {
  const [modele, setModele] = useState('jeton')
  const [v, set] = useState({ libelle: '', aide: '', entete: 'X-API-Key', type: '', champs: '', fixes: '' })
  const [errors, setErrors] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const m = MODELES[modele]

  const lignes = t => t.split('\n').map(l => l.trim()).filter(Boolean)
  const submit = async e => {
    e.preventDefault(); setErrors({}); setMsg('')
    const data = { client_id: client.id, libelle: v.libelle, aide: v.aide, type: m.type, champs: m.champs, fixes: {} }
    if (m.entete) data.fixes = { name: v.entete }
    if (modele === 'autre') {
      data.type = v.type.trim()
      data.champs = lignes(v.champs).map(l => { const [cle, ...lib] = l.split('|'); return { cle: cle.trim(), libelle: lib.join('|').trim() } })
      data.fixes = Object.fromEntries(lignes(v.fixes).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }))
    }
    setBusy(true)
    try {
      await api.admin.accesCreer(data)
      set(x => ({ ...x, libelle: '', aide: '' })); setMsg(`Demande créée : ${client.entreprise} la voit dans son espace client, rubrique « Accès à fournir ».`); onCree()
    } catch (err) { setErrors(err.fields || {}); setMsg(messageErreur(err)) } finally { setBusy(false) }
  }

  return (
    <details className={`${card} mt-4 p-5`}>
      <summary className="cursor-pointer font-medium">Demander un accès au client</summary>
      <form noValidate onSubmit={submit} className="mt-4 max-w-2xl" aria-busy={busy}>
        {msg && <Alert tone={Object.keys(errors).length ? 'error' : 'ok'}>{msg}</Alert>}
        <Field id="acces-modele" label="Type d’accès">
          <select id="acces-modele" className={input} value={modele} onChange={e => setModele(e.target.value)}>
            {Object.entries(MODELES).map(([k, x]) => <option key={k} value={k}>{x.titre}</option>)}
          </select>
        </Field>
        <Field id="acces-libelle" label="Ce que le client doit fournir" error={errors.libelle} hint="Exemple : « Clé API de votre logiciel de facturation »">
          <input id="acces-libelle" className={input} value={v.libelle} onChange={e => set({ ...v, libelle: e.target.value })} />
        </Field>
        <Field id="acces-aide" label="Où la trouver (facultatif)" hint="Le chemin dans son logiciel, en mots simples. Le client le lit au-dessus du champ.">
          <textarea id="acces-aide" rows={3} className={`${input} resize-y`} value={v.aide} onChange={e => set({ ...v, aide: e.target.value })} />
        </Field>
        {m.entete && (
          <Field id="acces-entete" label="Nom de l’en-tête (non secret)" error={errors.fixes} hint="Indiqué dans la documentation de l’API du logiciel, par ex. X-API-Key.">
            <input id="acces-entete" className={input} value={v.entete} onChange={e => set({ ...v, entete: e.target.value })} />
          </Field>
        )}
        {modele === 'autre' && (
          <>
            <Field id="acces-type" label="Type d’accès n8n" error={errors.type} hint="Le nom technique, par ex. pipedriveApi (visible dans l’adresse de la page de création d’accès de n8n).">
              <input id="acces-type" className={`${input} font-mono`} value={v.type} onChange={e => set({ ...v, type: e.target.value })} />
            </Field>
            <Field id="acces-champs" label="Champs saisis par le client (un par ligne : nom n8n | libellé)" error={errors.champs} hint="Exemple : apiToken | Clé API Pipedrive">
              <textarea id="acces-champs" rows={3} className={`${input} resize-y font-mono`} value={v.champs} onChange={e => set({ ...v, champs: e.target.value })} />
            </Field>
            <Field id="acces-fixes" label="Réglages fixes, non secrets (un par ligne : nom n8n = valeur)" error={errors.fixes} hint="Facultatif, par ex. domain = monentreprise">
              <textarea id="acces-fixes" rows={2} className={`${input} resize-y font-mono`} value={v.fixes} onChange={e => set({ ...v, fixes: e.target.value })} />
            </Field>
          </>
        )}
        {modele !== 'autre' && <p className="mb-5 text-sm text-muted">Le client remplira{' '}: {m.champs.map(f => f.libelle).join(', ')}. Accès n8n créé{' '}: <code>{m.type}</code>.</p>}
        <button type="submit" disabled={busy} className={btn.primary}>{busy ? 'Création…' : 'Demander cet accès'}</button>
      </form>
    </details>
  )
}

// Tâches : vues Aujourd'hui / En retard / À venir / Faites, ajout rapide, cocher.
// Exporte aussi les outils communs des écrans « relation » (chargement, tâche cochable, créations).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { btn } from '../../components/ui'
import { crm, dateCourte, ETAPES, Modale, Pastille, Vide } from '../../espace/crm'
import { Alert, Field, card, input } from '../../espace/ui'

// ---------- Outils communs ----------

const deux = x => String(x).padStart(2, '0')
/** Date du jour « 2026-12-01 » (heure locale), décalée de quelques jours si besoin. À n'appeler que dans le navigateur. */
export function jourIso(decalage = 0) {
  const d = new Date()
  d.setDate(d.getDate() + decalage)
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}
/** « 2026-12-01 10:30:00 », heure locale. */
export function maintenantIso() {
  const d = new Date()
  return `${jourIso()} ${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`
}

/** Prévient tous les écrans ouverts qu'une donnée a changé : ils se rechargent. */
export function signalerMaj() { window.dispatchEvent(new Event('crm:maj')) }

/** Charge une adresse de l'API du CRM ; se recharge quand une donnée change ailleurs. */
export function useDonnees(chemin) {
  const [etat, setEtat] = useState({ donnees: null, erreur: '', chargement: true, chemin })
  const dernier = useRef(0)
  const recharger = useCallback(() => {
    if (!chemin) return
    const k = ++dernier.current
    setEtat(e => ({ ...e, chargement: true }))
    crm.get(chemin)
      .then(donnees => { if (k === dernier.current) setEtat({ donnees, erreur: '', chargement: false, chemin }) })
      .catch(e => { if (k === dernier.current) setEtat(x => ({ ...x, erreur: e.message || 'Impossible de charger les données.', statut: e.statut, chargement: false, chemin })) })
  }, [chemin])
  useEffect(() => {
    recharger()
    window.addEventListener('crm:maj', recharger)
    return () => window.removeEventListener('crm:maj', recharger)
  }, [recharger])
  // Données d'une autre adresse (filtre changé) : on ne les montre pas, le temps de charger les bonnes
  const aJour = etat.chemin === chemin
  return { donnees: aJour ? etat.donnees : null, erreur: aJour ? etat.erreur : '', introuvable: aJour && etat.statut === 404, chargement: etat.chargement || !aJour, recharger }
}

/** « Chargement… » ou l'erreur (avec « Réessayer ») tant que les données ne sont pas là. */
export function EtatChargement({ chargement, erreur, recharger }) {
  if (erreur) return (
    <Alert>
      {erreur}{' '}
      {recharger && <button type="button" className="min-h-11 cursor-pointer font-semibold underline" onClick={recharger}>Réessayer</button>}
    </Alert>
  )
  if (chargement) return <p className="py-6 text-muted" role="status">Chargement…</p>
  return null
}

/** Nom de l'entreprise d'une ligne (tâche, affaire, activité), quel que soit le nom de colonne renvoyé. */
export const nomEntreprise = x => x?.entreprise_nom || x?.nom_entreprise || (typeof x?.entreprise === 'string' ? x.entreprise : '') || ''

/** Lien vers la fiche d'une entreprise (navigation par ?vue=). */
export const lienFiche = id => `?vue=entreprises&id=${id}`

/** Bouton texte discret (« Modifier », « + Ajouter »). */
export const discret = 'inline-flex min-h-11 cursor-pointer items-center px-1 text-sm font-semibold text-pen hover:underline disabled:cursor-not-allowed disabled:opacity-60'

/** Envoi d'un formulaire : erreur générale, erreurs par champ, état « en cours ». */
export function useEnvoi(onFait) {
  const [erreur, setErreur] = useState('')
  const [champs, setChamps] = useState({})
  const [envoi, setEnvoi] = useState(false)
  const envoyer = async action => {
    setEnvoi(true); setErreur(''); setChamps({})
    try { const r = await action(); signalerMaj(); onFait?.(r) }
    catch (e) {
      const parChamp = Object.keys(e.champs || {}).length > 0
      // Erreur sans message (ancienne API) mais avec des champs : chaque champ porte déjà son explication
      setErreur(parChamp && (!e.message || e.message.startsWith('Une erreur est survenue')) ? 'Un champ est à corriger.' : e.message || 'Enregistrement impossible.')
      setChamps(e.champs || {})
    }
    finally { setEnvoi(false) }
  }
  return { erreur, champs, envoi, envoyer }
}

/** Boutons en bas d'une modale. */
export function Actions({ onAnnuler, envoi, libelle, enCours = 'Enregistrement…', desactive = false, gauche = null }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
      {gauche || <span />}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={btn.ghost} onClick={onAnnuler}>Annuler</button>
        <button type="submit" className={btn.primary} disabled={envoi || desactive}>{envoi ? enCours : libelle}</button>
      </div>
    </div>
  )
}

/** Liste déroulante des entreprises (formulaire d'une tâche ou d'une affaire). */
export function ChoixEntreprise({ id, valeur, onChange, obligatoire, erreur }) {
  const { donnees, erreur: erreurListe } = useDonnees('/entreprises')
  return (
    <Field id={id} label={obligatoire ? 'Entreprise' : 'Entreprise (facultatif)'} error={erreur || (erreurListe && `Liste indisponible : ${erreurListe}`)}>
      <select id={id} className={input} value={valeur ?? ''} onChange={e => onChange(e.target.value ? Number(e.target.value) : null)} required={obligatoire}>
        <option value="">{donnees ? '- Choisir -' : 'Chargement…'}</option>
        {(donnees || []).map(e => <option key={e.id} value={e.id}>{e.nom}{e.commune ? ` (${e.commune})` : ''}</option>)}
      </select>
    </Field>
  )
}

/** Modale de création d'une tâche (entreprise facultative, ou imposée). */
export function NouvelleTache({ onFermer, onCree, entrepriseId, titreInitial = '' }) {
  const [f, setF] = useState(() => ({ titre: titreInitial, echeance: jourIso(), entreprise_id: entrepriseId ?? null }))
  const { erreur, champs, envoi, envoyer } = useEnvoi(onCree)
  return (
    <Modale titre="Nouvelle tâche" onFermer={onFermer}>
      <form onSubmit={e => { e.preventDefault(); envoyer(() => crm.post('/taches', { ...f, titre: f.titre.trim(), origine: 'manuel' })) }}>
        {erreur && <Alert>{erreur}</Alert>}
        <Field id="nt-titre" label="À faire" error={champs.titre}>
          <input id="nt-titre" className={input} value={f.titre} onChange={e => setF({ ...f, titre: e.target.value })} required autoFocus placeholder="ex. Rappeler pour le devis" />
        </Field>
        <Field id="nt-echeance" label="Pour le" error={champs.echeance}>
          <input id="nt-echeance" className={input} type="date" value={f.echeance} onChange={e => setF({ ...f, echeance: e.target.value })} />
        </Field>
        {entrepriseId == null && <ChoixEntreprise id="nt-entreprise" valeur={f.entreprise_id} onChange={v => setF({ ...f, entreprise_id: v })} erreur={champs.entreprise_id} />}
        <Actions onAnnuler={onFermer} envoi={envoi} libelle="Créer la tâche" desactive={!f.titre.trim()} />
      </form>
    </Modale>
  )
}

/** Modale de création d'une affaire (opportunité de vente). */
export function NouvelleAffaire({ onFermer, onCree, entrepriseId }) {
  const [f, setF] = useState({ titre: '', entreprise_id: entrepriseId ?? null, montant: '', etape: 'nouveau', offre: '', date_prevue: '' })
  const { erreur, champs, envoi, envoyer } = useEnvoi(onCree)
  const m = k => e => setF({ ...f, [k]: e.target.value })
  return (
    <Modale titre="Nouvelle affaire" onFermer={onFermer}>
      <form onSubmit={e => {
        e.preventDefault()
        envoyer(() => crm.post('/affaires', { ...f, titre: f.titre.trim(), montant: Number(String(f.montant).replace(/\s/g, '').replace(',', '.')) || 0 }))
      }}>
        {erreur && <Alert>{erreur}</Alert>}
        <Field id="na-titre" label="Titre" error={champs.titre}>
          <input id="na-titre" className={input} value={f.titre} onChange={m('titre')} required autoFocus placeholder="ex. Site vitrine" />
        </Field>
        {entrepriseId == null && <ChoixEntreprise id="na-entreprise" obligatoire valeur={f.entreprise_id} onChange={v => setF({ ...f, entreprise_id: v })} erreur={champs.entreprise_id} />}
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field id="na-montant" label="Montant estimé (€)" error={champs.montant}>
            <input id="na-montant" className={input} inputMode="decimal" value={f.montant} onChange={m('montant')} placeholder="0" />
          </Field>
          <Field id="na-etape" label="Étape" error={champs.etape}>
            <select id="na-etape" className={input} value={f.etape} onChange={m('etape')}>{ETAPES.filter(x => x !== 'perdu').map(x => <option key={x}>{x}</option>)}</select>
          </Field>
        </div>
        <Field id="na-offre" label="Offre (facultatif)" error={champs.offre}>
          <input id="na-offre" className={input} value={f.offre} onChange={m('offre')} />
        </Field>
        <Actions onAnnuler={onFermer} envoi={envoi} libelle="Créer l’affaire" desactive={!f.titre.trim() || !f.entreprise_id} />
      </form>
    </Modale>
  )
}

// ---------- Tâche cochable ----------

/** Coche ou décoche une tâche (renvoie la promesse). */
export function basculerTache(t) {
  const fait = t.fait ? 0 : 1
  return crm.put(`/taches/${t.id}`, {
    titre: t.titre, echeance: t.echeance, priorite: t.priorite, entreprise_id: t.entreprise_id ?? null, affaire_id: t.affaire_id ?? null,
    fait, fait_le: fait ? maintenantIso() : null,
  })
}

/** Une tâche cochable sur place, avec échéance, entreprise et origine. */
export function LigneTache({ tache: t, masquerEntreprise = false }) {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const auto = String(t.origine || '').startsWith('auto:')
  const enRetard = !t.fait && t.echeance && t.echeance.slice(0, 10) < jourIso()
  const cocher = async () => {
    setEnvoi(true); setErreur('')
    try { await basculerTache(t); signalerMaj() } catch (e) { setErreur(e.message) } finally { setEnvoi(false) }
  }
  const entreprise = nomEntreprise(t)
  return (
    <li className="flex items-start gap-3 py-2.5">
      <input type="checkbox" className="mt-0.5 size-6 shrink-0 cursor-pointer accent-pen" checked={!!t.fait} disabled={envoi} onChange={cocher}
             aria-label={t.fait ? `Remettre « ${t.titre} » à faire` : `Marquer « ${t.titre} » comme faite`} />
      <div className="min-w-0 flex-1">
        <p className={`break-words ${t.fait ? 'text-muted line-through' : ''}`}>{t.titre}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          {t.echeance && <span className={enRetard ? 'font-semibold text-error' : ''}>{enRetard ? 'En retard : ' : ''}{dateCourte(t.echeance)}</span>}
          {!!t.fait && t.fait_le && <span>faite le {dateCourte(t.fait_le)}</span>}
          {!masquerEntreprise && !!t.entreprise_id && <Link className="text-pen hover:underline" to={lienFiche(t.entreprise_id)}>{entreprise || 'Voir l’entreprise'}</Link>}
          {auto && <Pastille ton="bleu">automatique</Pastille>}
        </p>
        {erreur && <p className="mt-1 text-sm text-error">Impossible d’enregistrer : {erreur}</p>}
      </div>
    </li>
  )
}

// ---------- Écran ----------

const VUES = [
  ['aujourdhui', 'Aujourd’hui', 'Rien à faire aujourd’hui.'],
  ['retard', 'En retard', 'Aucune tâche en retard.'],
  ['avenir', 'À venir', 'Aucune tâche prévue plus tard.'],
  ['faites', 'Faites', 'Aucune tâche faite pour l’instant.'],
]

export default function Taches() {
  const [vue, setVue] = useState('aujourdhui')
  const { donnees, erreur, chargement, recharger } = useDonnees(`/taches?vue=${vue}`)
  const [f, setF] = useState({ titre: '', echeance: '' })
  const [envoi, setEnvoi] = useState(false)
  const [erreurAjout, setErreurAjout] = useState('')
  // Date du jour posée dans le navigateur seulement (la page est aussi rendue au build)
  useEffect(() => { setF(x => (x.echeance ? x : { ...x, echeance: jourIso() })) }, [])

  const ajouter = async e => {
    e.preventDefault()
    if (!f.titre.trim()) return
    setEnvoi(true); setErreurAjout('')
    try {
      await crm.post('/taches', { titre: f.titre.trim(), echeance: f.echeance, origine: 'manuel' })
      setF({ titre: '', echeance: f.echeance })
      signalerMaj()
    } catch (x) { setErreurAjout(x.message) } finally { setEnvoi(false) }
  }
  const taches = donnees || []
  const vide = VUES.find(v => v[0] === vue)[2]
  return (
    <div>
      <h2 className="text-3xl">Tâches</h2>
      <p className="mt-1 mb-6 text-muted">Ce qu’il y a à faire, jour par jour. Cochez une tâche dès qu’elle est faite.</p>

      <form onSubmit={ajouter} className={`${card} mb-5 flex flex-wrap items-end gap-3 p-4`}>
        <label className="min-w-0 flex-1 basis-60">
          <span className="sr-only">Nouvelle tâche</span>
          <input className={input} value={f.titre} onChange={e => setF({ ...f, titre: e.target.value })} placeholder="Ajouter une tâche (ex. Rappeler la boulangerie)" />
        </label>
        <label className="w-full sm:w-auto">
          <span className="sr-only">Pour le</span>
          <input type="date" className={input} value={f.echeance} onChange={e => setF({ ...f, echeance: e.target.value })} />
        </label>
        <button type="submit" className={btn.primary} disabled={envoi || !f.titre.trim()}>{envoi ? 'Ajout…' : 'Ajouter'}</button>
      </form>
      {erreurAjout && <Alert>La tâche n’a pas été ajoutée : {erreurAjout}</Alert>}

      <div role="tablist" aria-label="Vues des tâches" className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {VUES.map(([v, nom]) => (
          <button key={v} type="button" role="tab" aria-selected={vue === v} onClick={() => setVue(v)}
                  className={`min-h-11 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold ${vue === v ? 'bg-ink text-paper' : 'border border-rule bg-paper hover:border-pen hover:text-pen'}`}>{nom}</button>
        ))}
      </div>

      <EtatChargement chargement={chargement && !donnees} erreur={erreur} recharger={recharger} />
      {donnees && (taches.length === 0
        ? <Vide titre={vide}>Ajoutez une tâche avec le champ ci-dessus.</Vide>
        : <ul className={`${card} divide-y divide-rule px-4`}>{taches.map(t => <LigneTache key={t.id} tache={t} />)}</ul>)}
    </div>
  )
}

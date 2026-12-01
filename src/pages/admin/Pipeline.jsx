// Pipeline : une colonne par étape ; on déplace une affaire en la glissant, ou au clavier avec le menu « Étape » de la carte.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { btn } from '../../components/ui'
import { crm, ETAPES, euros, Modale, Pastille, TON_ETAPE, Vide } from '../../espace/crm'
import { Alert, Field, card, input } from '../../espace/ui'
import { Actions, EtatChargement, NouvelleAffaire, lienFiche, nomEntreprise, signalerMaj, useDonnees } from './Taches'

const RAISONS = ['Trop cher', 'Pas le bon moment', 'A choisi un concurrent', 'Pas de réponse', 'Plus besoin']

/** Change l'étape d'une affaire (le serveur met etape_depuis à jour et l'inscrit dans l'historique). */
function changerEtape(a, etape, raison_perte = '') {
  return crm.put(`/affaires/${a.id}`, {
    titre: a.titre, entreprise_id: a.entreprise_id, montant: a.montant, offre: a.offre ?? '', date_prevue: a.date_prevue ?? '',
    etape, raison_perte: etape === 'perdu' ? raison_perte : (a.raison_perte ?? ''),
  })
}

function joursDepuis(d) {
  if (!d) return null
  const k = Math.floor((Date.now() - new Date(String(d).replace(' ', 'T')).getTime()) / 86400000)
  return Number.isFinite(k) && k >= 0 ? k : null
}

function Carte({ a, onDeplacer, enCours }) {
  const j = joursDepuis(a.etape_depuis)
  return (
    <li draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(a.id)); e.dataTransfer.effectAllowed = 'move' }}
        className={`${card} cursor-grab p-3 shadow-sm active:cursor-grabbing ${enCours ? 'opacity-50' : ''}`}>
      {a.entreprise_id
        ? <Link to={lienFiche(a.entreprise_id)} className="text-sm font-semibold text-muted hover:text-pen hover:underline">{nomEntreprise(a) || 'Entreprise'}</Link>
        : <p className="text-sm font-semibold text-muted">{nomEntreprise(a)}</p>}
      <p className="mt-0.5 font-medium break-words">{a.titre}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums">{euros(a.montant)}</p>
      {a.etape === 'perdu' && a.raison_perte && <p className="mt-1 text-sm text-muted">Raison : {a.raison_perte}</p>}
      {j != null && j > 0 && <p className="mt-1 text-sm text-muted">Depuis {j} jour{j > 1 ? 's' : ''}</p>}
      <select aria-label={`Changer l’étape de « ${a.titre} »`} className={`${input} mt-2 min-h-11 py-1 text-sm`} value={a.etape} disabled={enCours}
              onChange={e => onDeplacer(a, e.target.value)}>
        {ETAPES.map(x => <option key={x} value={x}>{x === a.etape ? `Étape : ${x}` : `→ ${x}`}</option>)}
      </select>
    </li>
  )
}

export default function Pipeline() {
  const { donnees, erreur, chargement, recharger } = useDonnees('/affaires')
  const [survol, setSurvol] = useState(null)
  const [enCours, setEnCours] = useState(null)
  const [erreurAction, setErreurAction] = useState('')
  const [perte, setPerte] = useState(null)
  const [nouvelle, setNouvelle] = useState(false)
  const [local, setLocal] = useState({})

  // Déplacement affiché tout de suite ; oublié dès que les données rechargées arrivent
  useEffect(() => setLocal({}), [donnees])
  const affaires = (donnees || []).map(a => (local[a.id] ? { ...a, etape: local[a.id] } : a))

  const appliquer = async (a, etape, raison) => {
    setEnCours(a.id); setErreurAction('')
    setLocal(l => ({ ...l, [a.id]: etape }))
    try { await changerEtape(a, etape, raison); signalerMaj() }
    catch (e) {
      setErreurAction(`« ${a.titre} » n’a pas pu changer d’étape : ${e.message}`)
      setLocal(l => { const c = { ...l }; delete c[a.id]; return c })
    } finally { setEnCours(null) }
  }
  const deplacer = (a, etape) => {
    if (!a || etape === a.etape) return
    if (etape === 'perdu') { setPerte(a); return }
    appliquer(a, etape)
  }
  const deposer = (e, etape) => {
    e.preventDefault(); setSurvol(null)
    const id = Number(e.dataTransfer.getData('text/plain'))
    deplacer(affaires.find(x => x.id === id), etape)
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-3xl">Pipeline</h2>
          <p className="mt-1 max-w-[70ch] text-muted">Vos affaires par étape. Glissez une carte dans une autre colonne, ou choisissez l’étape dans le menu de la carte.</p>
        </div>
        <button type="button" className={btn.primary} onClick={() => setNouvelle(true)}>+ Nouvelle affaire</button>
      </div>
      <div className="mt-6">
        {erreurAction && <Alert>{erreurAction}</Alert>}
        <EtatChargement chargement={chargement && !donnees} erreur={erreur} recharger={recharger} />
        {donnees && donnees.length === 0 && (
          <div className="mb-4"><Vide titre="Aucune affaire pour l’instant">Créez une affaire quand un prospect montre de l’intérêt.</Vide></div>
        )}
      </div>
      {donnees && (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
          <div className="flex gap-3">
            {ETAPES.map(etape => {
              const liste = affaires.filter(a => a.etape === etape)
              const total = liste.reduce((s, a) => s + (Number(a.montant) || 0), 0)
              return (
                <section key={etape} aria-label={`Étape ${etape}`}
                         onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (survol !== etape) setSurvol(etape) }}
                         onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSurvol(null) }}
                         onDrop={e => deposer(e, etape)}
                         className={`flex w-64 shrink-0 flex-col rounded-xl border-2 p-2 ${survol === etape ? 'border-pen bg-paper' : 'border-transparent bg-paper-2'}`}>
                  <div className="mb-2 px-1">
                    <div className="flex items-center justify-between gap-2">
                      <Pastille ton={TON_ETAPE[etape]}>{etape}</Pastille>
                      <span className="text-sm text-muted tabular-nums">{liste.length}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{euros(total)}</p>
                  </div>
                  <ul className="min-h-24 flex-1 space-y-2">
                    {liste.map(a => <Carte key={a.id} a={a} onDeplacer={deplacer} enCours={enCours === a.id} />)}
                    {liste.length === 0 && <li className="rounded-lg border border-dashed border-rule p-3 text-center text-sm text-muted">Déposez une carte ici</li>}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
      )}

      {perte && <AffairePerdue affaire={perte} onFermer={() => setPerte(null)} onValider={raison => { const a = perte; setPerte(null); appliquer(a, 'perdu', raison) }} />}
      {nouvelle && <NouvelleAffaire onFermer={() => setNouvelle(false)} onCree={() => setNouvelle(false)} />}
    </div>
  )
}

/** Pourquoi l'affaire est perdue : obligatoire, cela aide à mieux vendre la prochaine fois. */
function AffairePerdue({ affaire, onFermer, onValider }) {
  const [choix, setChoix] = useState('')
  const [autre, setAutre] = useState('')
  const raison = (choix === 'autre' ? autre : choix).trim()
  return (
    <Modale titre="Affaire perdue" onFermer={onFermer}>
      <form onSubmit={e => { e.preventDefault(); if (raison) onValider(raison) }}>
        <p className="mb-5">« {affaire.titre} »{nomEntreprise(affaire) ? ` (${nomEntreprise(affaire)})` : ''} passe en « perdu ». Pourquoi{' '}? Cela aide à mieux vendre la prochaine fois.</p>
        <Field id="perte-raison" label="Raison">
          <select id="perte-raison" className={input} value={choix} onChange={e => setChoix(e.target.value)} autoFocus>
            <option value="">- Choisir -</option>
            {RAISONS.map(r => <option key={r}>{r}</option>)}
            <option value="autre">Autre raison…</option>
          </select>
        </Field>
        {choix === 'autre' && (
          <Field id="perte-autre" label="Précisez">
            <input id="perte-autre" className={input} value={autre} onChange={e => setAutre(e.target.value)} autoFocus />
          </Field>
        )}
        <Actions onAnnuler={onFermer} libelle="Marquer comme perdue" desactive={!raison} />
      </form>
    </Modale>
  )
}

// Automatisations (?vue=automatisations) : 1) règles « Quand… alors… » que le CRM applique tout seul, avec leur journal ;
// 2) workflows n8n : liste complète, démarchage, workflows à rattacher, synchronisations.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { btn } from '../../components/ui'
import { api, messageErreur } from '../../espace/api'
import { Alert, Badge, Field, Legende, activite, card, input, n } from '../../espace/ui'
import { crm, dateCourte, Modale, Pastille, Vide } from '../../espace/crm'
import { N8N_URL, Synchros, WorkflowsProspection, WorkflowsSansClient, petit as petitN8n } from './n8n'
import { Chargement, Confirmation, EnTete, ErreurChargement, enTableau, lireJson, petit, petitDanger, useAdresse } from './Devis'

// ---------- Catalogue GET /automatisations/modeles ----------
// { declencheurs: [{ code, libelle, description, champs: [{ nom, libelle, type: choix|nombre|texte|heure|url, choix, defaut, requis, min }] }], actions: [...] }

const enOptions = choix => (Array.isArray(choix) ? choix : []).map(x => typeof x === 'object' ? { valeur: x.valeur ?? x.value, libelle: x.libelle ?? String(x.valeur) } : { valeur: x, libelle: String(x) })
const normChamp = c => ({ cle: c.nom ?? c.cle, libelle: c.libelle ?? c.nom, type: c.type ?? 'texte', options: enOptions(c.choix ?? c.options), defaut: c.defaut, aide: c.aide ?? c.description, requis: !!c.requis, min: c.min })
const normModele = m => ({ cle: m.code ?? m.cle, libelle: m.libelle ?? m.code, aide: m.description ?? m.aide, champs: (m.champs ?? m.parametres ?? []).map(normChamp) })
const normCatalogue = r => ({ declencheurs: (r?.declencheurs ?? []).map(normModele), actions: (r?.actions ?? []).map(normModele) })
const valeursParDefaut = m => Object.fromEntries((m?.champs || []).map(c => [c.cle, c.defaut ?? (c.options[0]?.valeur ?? '')]))
const objet = v => { const o = lireJson(v, {}); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} }

/** « Depuis combien de jours : 7 · Étape : audit fait » */
function resume(modele, valeurs) {
  if (!modele) return ''
  return modele.champs
    .filter(c => valeurs?.[c.cle] !== undefined && valeurs[c.cle] !== '')
    .map(c => `${c.libelle} : ${c.options.find(o => String(o.valeur) === String(valeurs[c.cle]))?.libelle ?? valeurs[c.cle]}`)
    .join(' · ')
}
const heureDe = d => String(d ?? '').slice(11, 16)
const quand = d => d ? `${dateCourte(d)}${heureDe(d) ? ` à ${heureDe(d)}` : ''}` : 'jamais'

function ChampModele({ id, c, valeur, onChange, erreur }) {
  let saisie
  if (c.type === 'choix' || c.options.length) {
    saisie = (
      <select id={id} className={input} value={valeur ?? ''} onChange={e => onChange(e.target.value)}>
        {!c.requis && <option value="">Choisir…</option>}
        {c.options.map(o => <option key={String(o.valeur)} value={o.valeur}>{o.libelle}</option>)}
      </select>
    )
  } else {
    const type = c.type === 'nombre' ? 'number' : c.type === 'heure' ? 'time' : c.type === 'url' ? 'url' : 'text'
    saisie = <input id={id} className={input} type={type} min={c.type === 'nombre' ? (c.min ?? 0) : undefined} value={valeur ?? ''}
      onChange={e => onChange(c.type === 'nombre' && e.target.value !== '' ? Number(e.target.value) : e.target.value)} aria-invalid={erreur ? true : undefined} />
  }
  return <Field id={id} label={c.libelle} hint={c.aide} error={erreur}>{saisie}</Field>
}

function FormulaireRegle({ regle, catalogue, onFermer, onEnregistree }) {
  const [nom, setNom] = useState(regle?.nom ?? '')
  const [declencheur, setDeclencheur] = useState(regle?.declencheur ?? '')
  const [parametres, setParametres] = useState(objet(regle?.parametres))
  const [action, setAction] = useState(regle?.action ?? '')
  const [actionParametres, setActionParametres] = useState(objet(regle?.action_parametres))
  const [erreurs, setErreurs] = useState({})
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)
  const mQuand = catalogue.declencheurs.find(d => d.cle === declencheur)
  const mAlors = catalogue.actions.find(a => a.cle === action)

  async function enregistrer(e) {
    e.preventDefault()
    setEnCours(true); setErreur(''); setErreurs({})
    const corps = {
      nom: nom.trim() || `${mQuand?.libelle ?? declencheur} : ${(mAlors?.libelle ?? action).toLowerCase()}`,
      declencheur, parametres, action, action_parametres: actionParametres, actif: regle ? (Number(regle.actif) ? 1 : 0) : 1,
    }
    try {
      if (regle?.id) await crm.put('/automatisations/' + regle.id, corps)
      else await crm.post('/automatisations', corps)
      onEnregistree()
    } catch (err) { setErreur(err.message); setErreurs(err.champs || {}); setEnCours(false) }
  }

  const etape = k => <span className="mr-2 inline-flex size-7 items-center justify-center rounded-full bg-pen text-sm font-bold text-on-pen">{k}</span>
  const err = (groupe, cle) => erreurs[`${groupe}.${cle}`] ?? erreurs[cle]
  return (
    <Modale titre={regle ? 'Modifier la règle' : 'Nouvelle règle'} onFermer={onFermer} large>
      <form noValidate onSubmit={enregistrer}>
        {erreur && <Alert>{erreur}</Alert>}
        <section aria-label="Quand">
          <h3 className="mb-3 flex items-center text-lg">{etape(1)}Quand…</h3>
          <Field id="regle-quand" label="La situation qui déclenche la règle" hint={mQuand?.aide} error={erreurs.declencheur}>
            <select id="regle-quand" className={input} value={declencheur} onChange={e => { setDeclencheur(e.target.value); setParametres(valeursParDefaut(catalogue.declencheurs.find(d => d.cle === e.target.value))) }}>
              <option value="" disabled>Choisir une situation…</option>
              {catalogue.declencheurs.map(d => <option key={d.cle} value={d.cle}>{d.libelle}</option>)}
            </select>
          </Field>
          {mQuand?.champs.map(c => (
            <ChampModele key={c.cle} id={`quand-${c.cle}`} c={c} valeur={parametres[c.cle]} erreur={err('parametres', c.cle)} onChange={v => setParametres(x => ({ ...x, [c.cle]: v }))} />
          ))}
        </section>
        <section aria-label="Alors" className="border-t border-rule pt-5">
          <h3 className="mb-3 flex items-center text-lg">{etape(2)}Alors…</h3>
          <Field id="regle-alors" label="Ce que le CRM fait" hint={mAlors?.aide} error={erreurs.action}>
            <select id="regle-alors" className={input} value={action} onChange={e => { setAction(e.target.value); setActionParametres(valeursParDefaut(catalogue.actions.find(a => a.cle === e.target.value))) }}>
              <option value="" disabled>Choisir une action…</option>
              {catalogue.actions.map(a => <option key={a.cle} value={a.cle}>{a.libelle}</option>)}
            </select>
          </Field>
          {mAlors?.champs.map(c => (
            <ChampModele key={c.cle} id={`alors-${c.cle}`} c={c} valeur={actionParametres[c.cle]} erreur={err('action_parametres', c.cle)} onChange={v => setActionParametres(x => ({ ...x, [c.cle]: v }))} />
          ))}
        </section>
        <section aria-label="Nom" className="border-t border-rule pt-5">
          <Field id="regle-nom" label="Nom de la règle (facultatif)" hint="Pour la retrouver facilement. Vide : un nom est choisi pour vous." error={erreurs.nom}>
            <input id="regle-nom" className={input} value={nom} onChange={e => setNom(e.target.value)} placeholder="Par exemple : Relancer les devis sans réponse" />
          </Field>
        </section>
        <div className="mt-2 flex flex-wrap justify-end gap-3">
          <button type="button" className={btn.ghost} onClick={onFermer}>Annuler</button>
          <button type="submit" className={btn.primary} disabled={enCours || !declencheur || !action}>{enCours ? 'Enregistrement…' : 'Enregistrer la règle'}</button>
        </div>
      </form>
    </Modale>
  )
}

function Interrupteur({ actif, onChange, libelle, desactive }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={libelle} disabled={desactive} onClick={() => onChange(!actif)}
      className="inline-flex min-h-11 min-w-14 shrink-0 cursor-pointer items-center disabled:cursor-wait disabled:opacity-60">
      <span className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${actif ? 'border-ok bg-ok' : 'border-rule bg-paper-2'}`}>
        <span className={`inline-block size-5 rounded-full shadow transition-transform ${actif ? 'translate-x-6 bg-paper' : 'translate-x-1 bg-muted'}`} />
      </span>
    </button>
  )
}

// ---------- 1) Règles du CRM ----------

function Regles() {
  const [regles, setRegles] = useState(null)
  const [catalogue, setCatalogue] = useState(null)
  const [journal, setJournal] = useState(null)
  const [erreur, setErreur] = useState('')
  const [erreurJournal, setErreurJournal] = useState('')
  const [message, setMessage] = useState(null)
  const [formulaire, setFormulaire] = useState(null) // null | {} (nouvelle) | règle
  const [test, setTest] = useState(null)             // { regle, cibles?, erreur? }
  const [aSupprimer, setASupprimer] = useState(null)
  const [enCours, setEnCours] = useState(null)
  const [erreurSuppression, setErreurSuppression] = useState('')

  function chargerJournal() {
    setErreurJournal('')
    crm.get('/automatisations/journal?limite=30').then(r => setJournal(enTableau(r, 'journal'))).catch(e => setErreurJournal(e.message))
  }
  function charger() {
    setErreur('')
    Promise.all([crm.get('/automatisations'), crm.get('/automatisations/modeles')])
      .then(([r, m]) => { setRegles(enTableau(r, 'automatisations')); setCatalogue(normCatalogue(m)) })
      .catch(e => setErreur(e.message))
    chargerJournal()
  }
  useEffect(charger, [])

  const modele = (liste, cle) => catalogue?.[liste].find(x => x.cle === cle)

  async function basculer(regle, actif) {
    setEnCours(regle.id); setMessage(null)
    try {
      await crm.put('/automatisations/' + regle.id, {
        nom: regle.nom, declencheur: regle.declencheur, parametres: objet(regle.parametres),
        action: regle.action, action_parametres: objet(regle.action_parametres), actif: actif ? 1 : 0,
      })
      setRegles(rs => rs.map(r => r.id === regle.id ? { ...r, actif: actif ? 1 : 0 } : r))
    } catch (e) { setMessage({ tone: 'error', texte: `Impossible de ${actif ? 'mettre en marche' : 'mettre en pause'} « ${regle.nom} » : ${e.message}` }) }
    finally { setEnCours(null) }
  }

  async function tester(regle) {
    setTest({ regle })
    try {
      const r = await crm.post(`/automatisations/${regle.id}/tester`)
      setTest({ regle, cibles: enTableau(r, 'cibles') })
    } catch (e) { setTest({ regle, erreur: e.message }) }
  }

  async function supprimer() {
    setErreurSuppression('')
    try {
      await crm.del('/automatisations/' + aSupprimer.id)
      setRegles(rs => rs.filter(r => r.id !== aSupprimer.id))
      setASupprimer(null)
    } catch (e) { setErreurSuppression(e.message) }
  }

  return (
    <section aria-labelledby="regles-titre">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="regles-titre" className="text-2xl">Règles du CRM</h3>
          <p className="mt-1 max-w-[70ch] text-sm text-muted">
            Quand une situation arrive (un devis sans réponse depuis 7 jours, une facture en retard…), le CRM crée une tâche, change une étape ou vous prévient.
            Vérifiées à chaque ouverture de l’accueil et toutes les 15 minutes par n8n ; une règle n’agit qu’une fois sur la même chose.
          </p>
        </div>
        <button type="button" className={btn.primary} onClick={() => setFormulaire({})} disabled={!catalogue}>Nouvelle règle</button>
      </div>

      {erreur && <ErreurChargement quoi="les règles" message={erreur} onReessayer={charger} />}
      {message && <Alert tone={message.tone}>{message.texte}</Alert>}
      {!regles && !erreur && <Chargement />}

      {regles && (regles.length === 0 ? (
        <Vide titre="Aucune règle pour l’instant.">Cliquez sur « Nouvelle règle » : choisissez une situation (« Quand… »), puis ce que le CRM doit faire (« Alors… »).</Vide>
      ) : (
        <ul className={`${card} divide-y divide-rule`}>
          {regles.map(r => {
            const actif = !!Number(r.actif)
            const mQ = modele('declencheurs', r.declencheur)
            const mA = modele('actions', r.action)
            const dQ = resume(mQ, objet(r.parametres))
            const dA = resume(mA, objet(r.action_parametres))
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
                <Interrupteur actif={actif} libelle={`Règle « ${r.nom} »`} desactive={enCours === r.id} onChange={v => basculer(r, v)} />
                <div className={`min-w-0 flex-1 basis-64 ${actif ? '' : 'opacity-70'}`}>
                  <p className="flex flex-wrap items-center gap-2 font-medium">{r.nom}<Pastille ton={actif ? 'vert' : 'neutre'}>{actif ? 'en marche' : 'en pause'}</Pastille></p>
                  <p className="mt-1 text-sm"><span className="font-semibold text-muted">Quand </span>{mQ?.libelle ?? r.declencheur}{dQ && <span className="text-muted"> ({dQ})</span>}</p>
                  <p className="text-sm"><span className="font-semibold text-muted">Alors </span>{mA?.libelle ?? r.action}{dA && <span className="text-muted"> ({dA})</span>}</p>
                  <p className="mt-1 text-sm text-muted">Dernière exécution : {quand(r.derniere_execution)}{r.nb_declenchements > 0 && ` · ${n(Number(r.nb_declenchements), 'fois', 'fois')} en tout`}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={petit} onClick={() => tester(r)}>Tester</button>
                  <button type="button" className={petit} onClick={() => setFormulaire(r)} disabled={!catalogue}>Modifier</button>
                  <button type="button" className={petitDanger} onClick={() => { setErreurSuppression(''); setASupprimer(r) }}>Supprimer</button>
                </div>
              </li>
            )
          })}
        </ul>
      ))}

      <details className={`${card} mt-4 p-5`}>
        <summary className="cursor-pointer font-medium">Journal des règles (30 dernières actions)</summary>
        <div className="mt-3">
          {erreurJournal && <ErreurChargement quoi="le journal" message={erreurJournal} onReessayer={chargerJournal} />}
          {!journal && !erreurJournal && <Chargement />}
          {journal && (journal.length === 0 ? <p className="text-sm text-muted">Rien pour l’instant : les actions des règles apparaîtront ici.</p> : (
            <ul className="divide-y divide-rule">
              {journal.map((j, i) => (
                <li key={j.id ?? i} className="grid gap-1 py-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
                  <span className="text-muted">{quand(j.date)}</span>
                  <span className="min-w-0"><span className="font-medium">{j.automatisation_nom ?? `Règle n° ${j.automatisation_id}`}</span>{j.resultat && <span className="block [overflow-wrap:anywhere]">{j.resultat}</span>}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </details>

      {formulaire && catalogue && (
        <FormulaireRegle regle={formulaire.id ? formulaire : null} catalogue={catalogue} onFermer={() => setFormulaire(null)}
          onEnregistree={() => { setFormulaire(null); setMessage({ tone: 'ok', texte: 'Règle enregistrée.' }); charger() }} />
      )}

      {test && (
        <Modale titre={`Tester « ${test.regle.nom} »`} onFermer={() => setTest(null)}>
          <p className="mb-3 text-sm text-muted">Le test ne fait rien : il montre ce que la règle toucherait si elle s’appliquait maintenant.</p>
          {test.erreur && <Alert>Le test a échoué : {test.erreur}</Alert>}
          {!test.erreur && !test.cibles && <Chargement texte="Test en cours…" />}
          {test.cibles && (test.cibles.length === 0
            ? <Alert tone="info">Rien de concerné en ce moment : la règle ne ferait rien.</Alert>
            : (
              <>
                <p className="mb-2 font-medium">{n(test.cibles.length, 'élément concerné', 'éléments concernés')} :</p>
                <ul className="max-h-72 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                  {test.cibles.map((c, i) => <li key={i} className={c?.deja_fait ? 'text-muted' : ''}>{c?.libelle ?? c?.cible ?? String(c)}{c?.deja_fait && ' (déjà traité : ne sera pas refait)'}</li>)}
                </ul>
              </>
            ))}
          <div className="mt-6 flex justify-end"><button type="button" className={btn.ghost} onClick={() => setTest(null)}>Fermer</button></div>
        </Modale>
      )}

      {aSupprimer && (
        <Confirmation titre="Supprimer cette règle ?" libelle="Supprimer" danger erreur={erreurSuppression} onConfirmer={supprimer} onFermer={() => setASupprimer(null)}>
          <p>La règle « {aSupprimer.nom} » et son journal seront effacés définitivement. Pour l’arrêter sans la perdre, mettez plutôt l’interrupteur sur « en pause ».</p>
        </Confirmation>
      )}
    </section>
  )
}

// ---------- 2) Workflows n8n ----------

const retire = w => w.absent || w.etat === 'retiree'
const FILTRES = [
  { cle: 'tous', libelle: 'Tous', garde: () => true },
  { cle: 'erreur', libelle: 'En erreur', garde: w => w.etat === 'erreur' && !retire(w) },
  { cle: 'clients', libelle: 'Clients', garde: w => w.client_id && !retire(w) },
  { cle: 'internes', libelle: 'Internes', garde: w => !w.client_id && !retire(w) },
  { cle: 'retires', libelle: 'Retirés', garde: retire },
]

function TousLesWorkflows({ workflows }) {
  const { lien } = useAdresse()
  const [filtre, setFiltre] = useState('tous')
  const f = FILTRES.find(x => x.cle === filtre)
  const liste = workflows.filter(f.garde)
  return (
    <section aria-labelledby="wf-titre">
      <h3 id="wf-titre" className="text-2xl">Tous les workflows <span className="text-muted tabular-nums">({workflows.length})</span></h3>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">Tout ce que n8n a envoyé, avec l’état vu à la dernière synchronisation. Les erreurs d’abord.</p>
      <div className="mt-4 mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer les workflows">
        {FILTRES.map(x => {
          const nb = workflows.filter(x.garde).length
          return (
            <button key={x.cle} type="button" aria-pressed={filtre === x.cle} onClick={() => setFiltre(x.cle)}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${filtre === x.cle ? 'border-pen bg-paper-2 text-ink' : 'border-rule bg-paper text-muted hover:border-pen hover:text-pen'} ${x.cle === 'erreur' && nb ? 'text-error' : ''}`}>
              {x.libelle}<span className="tabular-nums">{nb}</span>
            </button>
          )
        })}
      </div>
      {workflows.length === 0 ? (
        <Vide titre="n8n n’a encore envoyé aucun workflow.">Vérifiez que le workflow « Axion – Suivi des automatisations clients » est activé dans n8n (voir « Relier n8n » dans Paramètres).</Vide>
      ) : liste.length === 0 ? (
        <Vide titre="Aucun workflow dans ce filtre." />
      ) : (
        <ul className={`${card} divide-y divide-rule`}>
          {liste.map(w => {
            const parti = retire(w)
            const url = N8N_URL[w.instance]
            return (
              <li key={w.id} className={`grid gap-2 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-4 ${parti ? 'opacity-70' : ''}`}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2"><span className="font-medium [overflow-wrap:anywhere]">{w.nom}</span><Badge etat={parti ? 'retiree' : w.etat} /></p>
                  <p className="mt-1 text-sm">
                    {w.client_id
                      ? (w.crm_entreprise_id
                        ? <Link to={lien({ vue: 'entreprises', id: w.crm_entreprise_id })} className="text-pen underline underline-offset-4">{w.client_entreprise || 'Client'}</Link>
                        : <span>{w.client_entreprise || 'Client'}</span>)
                      : <span className="text-muted">Axion Studio (interne)</span>}
                    <span className="text-muted"> · n8n {w.instance}{w.active ? '' : ' · désactivé dans n8n'}</span>
                  </p>
                  <p className="text-sm text-muted">{activite(w)}</p>
                </div>
                {url && !parti && (
                  <a href={`${url}/workflow/${w.workflow_id}${w.etat === 'erreur' ? '/executions' : ''}`} target="_blank" rel="noopener noreferrer" className={`${petitN8n} justify-self-start`}>
                    {w.etat === 'erreur' ? 'Voir l’erreur dans n8n' : 'Ouvrir dans n8n'}<span className="sr-only"> (nouvel onglet)</span>
                  </a>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function WorkflowsN8n() {
  const [liste, setListe] = useState(null)   // GET /automatisations/n8n
  const [admin, setAdmin] = useState(null)   // api.admin.tableau()
  const [erreur, setErreur] = useState('')
  const [erreurAdmin, setErreurAdmin] = useState('')

  const charger = () => {
    setErreur(''); setErreurAdmin('')
    crm.get('/automatisations/n8n').then(setListe).catch(e => setErreur(e.message))
    api.admin.tableau().then(setAdmin).catch(e => setErreurAdmin(messageErreur(e)))
  }
  useEffect(charger, [])

  const synchros = admin?.synchros ?? liste?.synchros ?? null
  return (
    <div className="grid gap-12">
      <div>
        {synchros && (
          <div className={`${card} mb-6 p-4`}>
            <p className="font-medium">Dernières nouvelles de n8n</p>
            <Synchros synchros={synchros} onChange={charger} />
          </div>
        )}
        {erreur ? <ErreurChargement quoi="les workflows n8n" message={erreur} onReessayer={charger} />
          : !liste ? <Chargement />
          : <TousLesWorkflows workflows={enTableau(liste, 'workflows')} />}
        <div className="mt-4"><Legende pour="admin" /></div>
      </div>
      {erreurAdmin ? <ErreurChargement quoi="le démarchage et les workflows à rattacher" message={erreurAdmin} onReessayer={charger} />
        : !admin ? <Chargement />
        : (
          <>
            <WorkflowsProspection autos={admin.non_rattachees || []} />
            <WorkflowsSansClient orphelins={admin.non_rattachees || []} clients={admin.clients || []} onChange={charger} />
          </>
        )}
    </div>
  )
}

export default function Automatisations() {
  return (
    <div>
      <EnTete titre="Automatisations" aide="Ce qui tourne tout seul : les règles du CRM, puis vos workflows n8n (clients, démarchage, internes)." />
      <nav aria-label="Parties de la page" className="mb-8 flex flex-wrap gap-3">
        <a href="#regles-titre" className={petit}>Règles du CRM</a>
        <a href="#wf-titre" className={petit}>Workflows n8n</a>
      </nav>
      <div className="grid gap-14">
        <Regles />
        <section aria-label="Workflows n8n" className="border-t border-rule pt-10">
          <WorkflowsN8n />
        </section>
      </div>
    </div>
  )
}

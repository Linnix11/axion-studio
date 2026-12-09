// Paramètres (?vue=parametres) : facturation et mentions, alertes, webhook n8n, import des prospects, journal des e-mails, aide n8n.
import { useEffect, useState } from 'react'
import { btn } from '../../components/ui'
import { api, messageErreur } from '../../espace/api'
import { Alert, Field, card, input } from '../../espace/ui'
import { crm } from '../../espace/crm'
import { AideN8n, JournalEmails } from './n8n'
import { Chargement, ErreurChargement, EnTete, petit } from './Devis'

/** Tous les réglages, avec une aide simple pour chacun. Sert aussi à nommer ce qui manque quand une facture ne peut pas être émise. */
export const CHAMPS_PARAMETRES = [
  { groupe: 'Votre entreprise', cle: 'nom_entreprise', libelle: 'Nom de l’entreprise', obligatoire: true, large: true,
    aide: 'Le nom affiché en haut des devis et factures, par exemple « Axion Studio ».' },
  { groupe: 'Votre entreprise', cle: 'dirigeant', libelle: 'Votre prénom et nom', obligatoire: true,
    aide: 'Obligatoire pour un entrepreneur individuel : imprimé sous le nom de l’entreprise, suivi de « EI ».' },
  { groupe: 'Votre entreprise', cle: 'forme_juridique', libelle: 'Forme juridique', defaut: 'EI',
    aide: '« EI » pour un entrepreneur individuel (micro-entreprise) : la loi impose de l’écrire à côté de votre nom.' },
  { groupe: 'Votre entreprise', cle: 'adresse', libelle: 'Adresse', obligatoire: true, long: true,
    aide: 'Adresse complète : numéro, rue, code postal et ville. Obligatoire sur les factures.' },
  { groupe: 'Votre entreprise', cle: 'siret', libelle: 'SIRET', obligatoire: true,
    aide: '14 chiffres, sur votre avis de situation INSEE ou sur annuaire-entreprises.data.gouv.fr. Obligatoire sur les factures.' },
  { groupe: 'Votre entreprise', cle: 'email', libelle: 'E-mail', type: 'email', aide: 'Imprimé sur les documents pour que le client puisse vous répondre.' },
  { groupe: 'Votre entreprise', cle: 'telephone', libelle: 'Téléphone', type: 'tel', aide: 'Imprimé sur les documents. Facultatif.' },
  { groupe: 'Mentions des factures', cle: 'mention_tva', libelle: 'Mention TVA', defaut: 'TVA non applicable, art. 293 B du CGI', large: true,
    aide: 'Pour une micro-entreprise qui ne facture pas la TVA : « TVA non applicable, art. 293 B du CGI ».' },
  { groupe: 'Mentions des factures', cle: 'delai_paiement_jours', libelle: 'Délai de paiement (jours)', type: 'number', defaut: '30',
    aide: 'Jours laissés au client pour payer après la date de la facture. 30 jours est l’usage ; la loi fixe un maximum de 60 jours.' },
  { groupe: 'Mentions des factures', cle: 'iban', libelle: 'IBAN', aide: 'Facultatif. S’il est rempli, il est imprimé sur les factures pour être payé par virement.' },
  { groupe: 'Mentions des factures', cle: 'penalites_retard', libelle: 'Pénalités de retard', long: true, defaut: 'Pénalités de retard : trois fois le taux d’intérêt légal',
    aide: 'Phrase imprimée telle quelle sur les factures. Le minimum fixé par la loi est trois fois le taux d’intérêt légal.' },
  { groupe: 'Mentions des factures', cle: 'indemnite_recouvrement', libelle: 'Indemnité de recouvrement', long: true, defaut: 'Indemnité forfaitaire pour frais de recouvrement : 40 €',
    aide: 'Phrase imprimée telle quelle. Montant fixé par la loi pour les clients professionnels : 40 €. À laisser tel quel.' },
  { groupe: 'Mentions des factures', cle: 'escompte', libelle: 'Escompte', defaut: 'Pas d’escompte pour paiement anticipé.', large: true,
    aide: 'Ce que vous accordez si le client paie en avance. Le plus simple : « Pas d’escompte pour paiement anticipé. »' },
  { groupe: 'Alertes et n8n', cle: 'email_alertes', libelle: 'E-mail des alertes', type: 'email',
    aide: 'Adresse qui reçoit les e-mails des automatisations (relances, erreurs, résumé). Vide : l’adresse de l’administrateur.' },
  { groupe: 'Alertes et n8n', cle: 'resume_quotidien', libelle: 'Résumé quotidien par e-mail', choix: ['oui', 'non'], defaut: 'oui',
    aide: '« oui » : chaque matin vers 8 h, un e-mail avec les tâches du jour, les retards et les devis en attente.' },
  { groupe: 'E-mails de prospection', cle: 'emails_par_jour', libelle: 'E-mails envoyés par jour, au plus', type: 'number', defaut: '15',
    aide: 'Pour l’envoi des e-mails de l’onglet E-mails, en semaine de 9\u00a0h à 18\u00a0h. Montez progressivement pour ne pas être classé comme spam\u00a0: 15 par jour les deux premières semaines, puis 25 à 30. Maximum 40.' },
  { groupe: 'E-mails de prospection', cle: 'ecart_minutes', libelle: 'Minutes entre deux e-mails', type: 'number', defaut: '8',
    aide: 'De 3 à 60 minutes\u202f; l’écart réel varie un peu (de 70\u00a0% à 130\u00a0%). Un écart trop court et un gros volume d’un coup font plus facilement classer en spam\u00a0: 8 à 10 minutes est un bon compromis. n8n passant toutes les 5 minutes, en dessous de 5 il part un e-mail toutes les 5 minutes au plus vite.' },
  { groupe: 'E-mails de prospection', cle: 'envoi_auto', libelle: 'Envoi automatique des e-mails de prospection', choix: ['non', 'oui'], defaut: 'non', large: true,
    aide: 'Chaque e-mail prêt (prospect à contacter, adresse publiée, e-mail rédigé, démo vérifiée) part tout seul, au rythme réglé, sans passer par la relecture. « non »\u00a0: chaque e-mail attend votre clic dans l’onglet E-mails.' },
  { groupe: 'Alertes et n8n', cle: 'webhook_n8n', libelle: 'Webhook n8n (facultatif)', type: 'url', large: true,
    aide: 'Adresse d’un webhook n8n (https://…) qui reçoit les événements des règles « webhook ». Laissez vide si vous ne vous en servez pas.' },
]
export const libelleParametre = cle => CHAMPS_PARAMETRES.find(c => c.cle === cle)?.libelle ?? cle

function Facturation() {
  const [form, setForm] = useState(null)
  const [erreurChargement, setErreurChargement] = useState('')
  const [erreurs, setErreurs] = useState({})
  const [message, setMessage] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [modifie, setModifie] = useState(false)

  function charger() {
    setErreurChargement('')
    crm.get('/parametres').then(p => {
      const v = p?.parametres ?? p
      setForm(Object.fromEntries(CHAMPS_PARAMETRES.map(c => [c.cle, v?.[c.cle] != null && v[c.cle] !== '' ? String(v[c.cle]) : (c.defaut ?? '')])))
      setModifie(false)
    }).catch(e => setErreurChargement(e.message))
  }
  useEffect(charger, [])

  // Lien direct vers un réglage (?vue=parametres#param-envoi_auto, depuis l'onglet E-mails) : on l'amène à l'écran une fois chargé
  const charge = !!form
  useEffect(() => {
    if (!charge) return
    const cible = window.location.hash.startsWith('#param-') && document.getElementById(window.location.hash.slice(1))
    if (cible) { cible.scrollIntoView({ block: 'center' }); cible.focus({ preventScroll: true }) }
  }, [charge])

  const changer = (cle, v) => { setForm(f => ({ ...f, [cle]: v })); setModifie(true); setMessage(null) }

  async function enregistrer(e) {
    e.preventDefault()
    setEnCours(true); setErreurs({}); setMessage(null)
    try {
      await crm.put('/parametres', form)
      setModifie(false)
      setMessage({ tone: 'ok', texte: 'Paramètres enregistrés.' })
    } catch (err) {
      setErreurs(err.champs || {})
      setMessage({ tone: 'error', texte: `Enregistrement impossible : ${err.message}` })
    } finally { setEnCours(false) }
  }

  if (erreurChargement) return <ErreurChargement quoi="les paramètres" message={erreurChargement} onReessayer={charger} />
  if (!form) return <Chargement />

  const manquants = CHAMPS_PARAMETRES.filter(c => c.obligatoire && !String(form[c.cle] ?? '').trim())
  const groupes = [...new Set(CHAMPS_PARAMETRES.map(c => c.groupe))]

  return (
    <form noValidate onSubmit={enregistrer}>
      {manquants.length > 0 && (
        <Alert tone="info">Pour pouvoir émettre une facture, il manque : {manquants.map(c => c.libelle.toLowerCase()).join(', ')}.</Alert>
      )}
      {groupes.map(g => (
        <section key={g} aria-label={g} className={`${card} mb-4 p-5`}>
          <h3 className="mb-4 text-xl">{g}</h3>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {CHAMPS_PARAMETRES.filter(c => c.groupe === g).map(c => {
              const id = `param-${c.cle}`
              return (
                <div key={c.cle} className={c.long || c.large ? 'sm:col-span-2' : ''}>
                  <Field id={id} label={<>{c.libelle}{c.obligatoire && <span className="text-error"> (obligatoire)</span>}</>} hint={c.aide} error={erreurs[c.cle]}>
                    {c.choix ? (
                      <select id={id} className={input} value={form[c.cle]} onChange={e => changer(c.cle, e.target.value)} aria-describedby={erreurs[c.cle] ? `${id}-err` : `${id}-hint`}>
                        {c.choix.map(v => <option key={v} value={v}>{v}</option>)}
                      </select>
                    ) : c.long ? (
                      <textarea id={id} rows={3} className={`${input} resize-y`} value={form[c.cle]} onChange={e => changer(c.cle, e.target.value)} aria-describedby={erreurs[c.cle] ? `${id}-err` : `${id}-hint`} />
                    ) : (
                      <input id={id} className={input} type={c.type === 'number' ? 'text' : (c.type || 'text')} inputMode={c.type === 'number' ? 'numeric' : undefined}
                        value={form[c.cle]} onChange={e => changer(c.cle, e.target.value)} placeholder={c.defaut} aria-describedby={erreurs[c.cle] ? `${id}-err` : `${id}-hint`}
                        aria-invalid={erreurs[c.cle] ? true : undefined} autoComplete="off" />
                    )}
                  </Field>
                </div>
              )
            })}
          </div>
        </section>
      ))}
      {message && <Alert tone={message.tone}>{message.texte}</Alert>}
      <div className="sticky bottom-0 z-10 -mx-1 mb-10 flex flex-wrap items-center gap-3 bg-paper-2/95 px-1 py-3">
        <button type="submit" className={btn.primary} disabled={enCours || !modifie}>{enCours ? 'Enregistrement…' : 'Enregistrer les paramètres'}</button>
        {modifie && <span className="text-sm font-medium text-error">Modifications non enregistrées</span>}
      </div>
    </form>
  )
}

/* ——— Import des prospects : fichiers choisis sur le Mac, lus dans le navigateur ——— */

const lire = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => ko(r.error); r.readAsText(f, 'utf-8') })
/** « 123456789.md » → « 123456789 » (le siren). Les autres noms sont ignorés. */
const sirenDe = nom => nom.match(/^(\d{9})\.md$/i)?.[1]

async function lireMd(fichiers) {
  const r = {}
  for (const f of fichiers) { const s = sirenDe(f.name); if (s) r[s] = await lire(f) }
  return r
}

function ImportProspects() {
  const [choix, setChoix] = useState({ csv: null, fiches: [], scripts: [] })
  const [etat, setEtat] = useState(null) // { tone, texte } | { enCours: true }

  // Dossier entier (Axion-prospection) : chaque fichier porte son chemin, on le range d'après son dossier.
  const dossier = liste => {
    const fichiers = [...liste]
    const dans = d => fichiers.filter(f => (f.webkitRelativePath || '').split('/').slice(-2, -1)[0] === d && sirenDe(f.name))
    setChoix({ csv: fichiers.find(f => f.name === 'prospects.csv') ?? null, fiches: dans('fiches'), scripts: dans('contacts') })
    setEtat(null)
  }
  const pret = choix.csv || choix.fiches.length || choix.scripts.length

  async function importer() {
    setEtat({ enCours: true })
    try {
      const corps = { csv: choix.csv ? await lire(choix.csv) : '', fiches: await lireMd(choix.fiches), scripts: await lireMd(choix.scripts) }
      const r = await crm.post('/import/prospects', corps)
      setEtat({ tone: 'ok', texte: `Import terminé : ${r?.ajoutes ?? 0} ajoutée(s), ${r?.mis_a_jour ?? 0} mise(s) à jour, ${r?.inchanges ?? 0} sans changement.` })
    } catch (e) {
      setEtat({ tone: 'error', texte: e instanceof DOMException ? 'Un fichier n’a pas pu être lu. Choisissez-le de nouveau.' : `Import impossible : ${e.message}` })
    }
  }

  const ligne = (titre, n, aide) => (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
      <span>{titre} <span className="text-muted">{aide}</span></span>
      <span className={n ? 'font-medium text-ok' : 'text-muted'}>{n || 'aucun'}</span>
    </li>
  )

  return (
    <section aria-labelledby="import-titre" className={`${card} mb-4 p-5`}>
      <h3 id="import-titre" className="text-xl">Importer les prospects</h3>
      <p className="mt-1 mb-4 max-w-[70ch] text-sm text-muted">
        Ajoute les entreprises de votre fichier de prospection (Documents › Axion-prospection), avec leur fiche d’analyse et leur script d’appel.
        Celles déjà présentes sont mises à jour, jamais en double ; celles qui ont refusé la prospection restent écartées.
      </p>
      <label className={`${btn.ghost} relative`}>
        Choisir le dossier Axion-prospection
        <input type="file" className="absolute inset-0 cursor-pointer opacity-0" webkitdirectory="" directory="" multiple onChange={e => dossier(e.target.files)} />
      </label>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-pen">Ou choisir les fichiers un par un</summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <Field id="import-csv" label="prospects.csv">
            <input id="import-csv" type="file" accept=".csv,text/csv" className="text-sm" onChange={e => { setChoix(c => ({ ...c, csv: e.target.files[0] ?? null })); setEtat(null) }} />
          </Field>
          <Field id="import-fiches" label="Fichiers .md de « fiches »" hint="Ouvrez le dossier, puis ⌘ A pour tout prendre.">
            <input id="import-fiches" type="file" accept=".md,text/markdown" multiple className="text-sm" onChange={e => { setChoix(c => ({ ...c, fiches: [...e.target.files].filter(f => sirenDe(f.name)) })); setEtat(null) }} />
          </Field>
          <Field id="import-scripts" label="Fichiers .md de « contacts »" hint="Les scripts d’appel, nommés par siren.">
            <input id="import-scripts" type="file" accept=".md,text/markdown" multiple className="text-sm" onChange={e => { setChoix(c => ({ ...c, scripts: [...e.target.files].filter(f => sirenDe(f.name)) })); setEtat(null) }} />
          </Field>
        </div>
      </details>
      <ul className="mt-3 max-w-xl divide-y divide-rule border-y border-rule">
        {ligne('Fichier des prospects', choix.csv ? 1 : 0, '(prospects.csv)')}
        {ligne('Fiches d’analyse', choix.fiches.length, '(fiches/…md)')}
        {ligne('Scripts d’appel', choix.scripts.length, '(contacts/…md)')}
      </ul>
      {etat?.texte && <div className="mt-4"><Alert tone={etat.tone}>{etat.texte}</Alert></div>}
      <button type="button" className={`${btn.primary} mt-4`} disabled={!pret || etat?.enCours} onClick={importer}>{etat?.enCours ? 'Import en cours…' : 'Importer'}</button>
    </section>
  )
}

/* ——— Journal des e-mails et aide n8n (données de l'administration) ——— */

function EmailsEtAide() {
  const [emails, setEmails] = useState(null)
  const [erreur, setErreur] = useState('')
  const charger = () => { setErreur(''); api.admin.tableau().then(d => setEmails(d.emails || [])).catch(e => setErreur(messageErreur(e))) }
  useEffect(charger, [])
  return (
    <div className="grid gap-3">
      {erreur ? <Alert><p>Journal des e-mails indisponible : {erreur}</p><button type="button" className={`${petit} mt-3`} onClick={charger}>Réessayer</button></Alert>
        : !emails ? <Chargement texte="Chargement du journal des e-mails…" />
        : <JournalEmails emails={emails} />}
      <AideN8n />
    </div>
  )
}

export default function Parametres() {
  return (
    <div className="max-w-3xl">
      <EnTete titre="Paramètres" aide="Vos coordonnées et les mentions imprimées sur les devis et factures, les alertes, et l’import des prospects. À remplir une fois : ils servent partout." />
      <Facturation />
      <ImportProspects />
      <EmailsEtAide />
    </div>
  )
}

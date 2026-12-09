// E-mails de prospection : les e-mails rédigés par les agents, à relire (et corriger) puis à envoyer d'un clic,
// depuis la boîte d'Arthur, par l'API Mail de Hostinger. Un seul e-mail par entreprise et par adresse.
// Envoi groupé : les e-mails cochés entrent dans une file d'envoi espacé (écart et plafond par jour réglables dans les Paramètres,
// jours ouvrés de 8 h à 20 h), traitée par n8n toutes les 2 minutes et, en secours, par cet onglet tant qu'il est ouvert.
// Envoi automatique (Paramètres, non par défaut) : les e-mails prêts entrent seuls dans la file, sans relecture ; bouton pour le couper ici.
// Serveur : public/api/crm/_crm_emails.php, _crm_brouillons.php et _crm_envoi_file.php.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { btn, textLink } from '../../components/ui'
import { crm, Modale, Pastille, Vide } from '../../espace/crm'
import { Alert, Field, card, depuis, input, n } from '../../espace/ui'
import { petit } from './n8n'
import { Actions, EtatChargement, lienFiche, signalerMaj, useDonnees, useEnvoi } from './Taches'

const NB = '\u00a0'
const NNB = '\u202f'
/** Passage de secours depuis l'onglet ouvert (le serveur ne fait rien si ce n'est pas l'heure). */
const SECOURS_MS = 60_000
/** Réglages de l'envoi, dans les Paramètres (le champ « Envoi automatique » reçoit le focus). */
const LIEN_REGLAGE = '?vue=parametres#param-envoi_auto'

/** Ce qu'il faut faire pour brancher la clé d'API Hostinger (affiché tant que l'envoi n'est pas possible). */
export function Branchement({ boite, message, titre = 'L’envoi n’est pas encore possible', suite = 'Vous pouvez déjà relire les e-mails ci-dessous.' }) {
  return (
    <Alert tone="info">
      <p className="font-semibold">{titre}{message ? ` : ${message}` : '.'}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Dans hPanel, ouvrez <strong>Agentic Mail</strong> puis <strong>API access</strong>, et créez une clé autorisée pour <strong>{boite}</strong>, avec les actions SMTP/IMAP.</li>
        <li>Dans le gestionnaire de fichiers, ouvrez <code>domains/axionstudio.fr/axion-config.php</code> et ajoutez dans le tableau la ligne <code>{"'hostinger_mail_token' => 'la-clé-copiée',"}</code>, puis enregistrez.</li>
        <li>Revenez ici et rechargez la page.</li>
      </ol>
      {suite && <p className="mt-2">{suite}</p>}
    </Alert>
  )
}

/** Aperçu de la signature ajoutée par le site à chaque e-mail (logo + coordonnées), et place de la phrase « STOP ». */
function ApercuSignature({ signature, logo }) {
  if (!signature) return null
  const [nom, ...lignes] = signature.split('\n')
  return (
    <div className="mb-5 rounded-md border border-rule bg-paper-2 p-4">
      <p className="mb-3 text-sm text-muted">Ajouté automatiquement sous votre message{'\u00a0'}:</p>
      <div className="flex items-start gap-3">
        {logo && <img src={logo} alt="Logo Axion Studio" width="48" height="48" className="shrink-0 rounded-lg" />}
        <p className="min-w-0 text-sm leading-relaxed break-words">
          <strong>{nom}</strong>
          {lignes.map(l => <span key={l} className="block">{l}</span>)}
        </p>
      </div>
      <p className="mt-3 text-xs text-muted">La phrase « répondez STOP » est placée en petit sous la signature.</p>
    </div>
  )
}

function Relecture({ prospect: p, pret, signature, logo, onFermer, onEnvoye }) {
  const [objet, setObjet] = useState(p.objet)
  const [message, setMessage] = useState(p.message)
  const [confirmer, setConfirmer] = useState(false)
  const { erreur, champs, envoi, envoyer } = useEnvoi(() => onEnvoye(p))
  const soumettre = e => {
    e.preventDefault()
    if (!confirmer) { setConfirmer(true); return }
    envoyer(() => crm.post(`/emails-prospection/${p.id}/envoyer`, { objet, message }))
  }
  return (
    <Modale titre={`E-mail pour ${p.nom}`} onFermer={onFermer} large>
      <form onSubmit={soumettre}>
        {erreur && <Alert>{erreur}</Alert>}
        <p className="mb-4 text-sm text-muted">
          À{' '}: <strong className="text-ink">{p.email}</strong> (adresse publiée par l’entreprise, notée sur sa{' '}
          <Link to={lienFiche(p.id)} className="text-pen underline">fiche</Link>).
        </p>
        <Field id="em-objet" label="Objet" error={champs.objet}>
          <input id="em-objet" className={input} value={objet} onChange={e => { setObjet(e.target.value); setConfirmer(false) }} required />
        </Field>
        <Field id="em-message" label="Message" hint="Vous pouvez le corriger avant l’envoi. Gardez la phrase « répondez STOP »." error={champs.message}>
          <textarea id="em-message" className={`${input} min-h-72 font-[inherit] leading-relaxed`} value={message}
            onChange={e => { setMessage(e.target.value); setConfirmer(false) }} required />
        </Field>
        <ApercuSignature signature={signature} logo={logo} />
        {confirmer && (
          <Alert tone="info">Envoyer maintenant cet e-mail à <strong>{p.email}</strong>{' '}? Un e-mail envoyé ne peut pas être rappelé.</Alert>
        )}
        <Actions onAnnuler={onFermer} envoi={envoi} desactive={!pret} enCours="Envoi…"
          libelle={confirmer ? 'Oui, envoyer' : 'Envoyer cet e-mail'}
          gauche={!pret ? <span className="text-sm text-muted">Envoi possible une fois la clé d’API branchée.</span> : null} />
      </form>
    </Modale>
  )
}

/** Fenêtre de confirmation : combien partiront, à quel rythme, quand partiront les derniers, et ceux qui ne partiront pas. */
function ConfirmerEnvoi({ ids, boite, onFermer, onFait }) {
  const [apercu, setApercu] = useState(null)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  useEffect(() => {
    let actif = true
    crm.post('/envoi-file', { ids, simuler: true }).then(r => { if (actif) setApercu(r) }).catch(e => { if (actif) setErreur(e.message) })
    return () => { actif = false }
  }, [ids])
  const nb = apercu?.acceptes?.length || 0
  const programmer = async e => {
    e.preventDefault()
    setEnvoi(true); setErreur('')
    try { const r = await crm.post('/envoi-file', { ids }); signalerMaj(); onFait(r) }
    catch (x) { setErreur(x.message) }
    finally { setEnvoi(false) }
  }
  return (
    <Modale titre="Envoyer les e-mails sélectionnés" onFermer={onFermer}>
      <form onSubmit={programmer}>
        {erreur && <Alert>{erreur}</Alert>}
        {!apercu && !erreur && <p className="mb-4 text-muted" role="status">Calcul du rythme d’envoi…</p>}
        {apercu && (
          <>
            <p className="mb-3 text-lg font-medium">{apercu.resume}</p>
            {nb > 0 && (
              <p className="mb-4 text-sm text-muted">
                Ils partent un par un depuis {boite}, jamais tous d’un coup, pour que votre adresse ne soit pas classée comme spam.
                Juste avant chaque envoi, le site vérifie encore que le prospect n’a pas demandé à ne plus être contacté.
                Vous pourrez annuler ceux qui ne sont pas encore partis.
              </p>
            )}
            {apercu.refuses?.length > 0 && (
              <Alert tone="info">
                <p className="font-semibold">{n(apercu.refuses.length, 'e-mail ne partira pas', 'e-mails ne partiront pas')}{NB}:</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {apercu.refuses.map(x => <li key={x.id}><Link to={lienFiche(x.id)} className="font-semibold underline">{x.nom}</Link>{NB}: {x.raison}</li>)}
                </ul>
              </Alert>
            )}
          </>
        )}
        <Actions onAnnuler={onFermer} envoi={envoi} desactive={!nb} enCours="Mise en file…"
          libelle={nb > 1 ? `Oui, envoyer ces ${nb} e-mails` : 'Oui, envoyer cet e-mail'} />
      </form>
    </Modale>
  )
}

/** La file d'envoi : en attente (heure prévue), envoyés aujourd'hui sur le plafond, erreurs, pause, n8n. */
function FileEnvoi({ f }) {
  const [envoi, setEnvoi] = useState('')
  const [erreur, setErreur] = useState('')
  const [confirmerTout, setConfirmerTout] = useState(false)
  const attente = f.en_attente || []
  const agir = async (cle, chemin) => {
    setEnvoi(cle); setErreur('')
    try { await crm.post(chemin, {}); setConfirmerTout(false); signalerMaj() }
    catch (e) { setErreur(e.message) }
    finally { setEnvoi('') }
  }
  if (!attente.length && !f.erreurs?.length && !f.envoyes?.length && !f.pause) return null
  return (
    <section aria-labelledby="file-titre" className={`${card} mb-6 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id="file-titre" className="text-xl">Envoi programmé</h3>
        <p className="text-sm"><strong>{f.envoyes_aujourdhui}</strong> envoyé{f.envoyes_aujourdhui > 1 ? 's' : ''} aujourd’hui, sur {f.par_jour} au plus</p>
      </div>
      <p className="mt-1 mb-4 text-sm text-muted">
        Un e-mail {f.ecart_minutes === 1 ? 'par minute' : `toutes les ${f.ecart_minutes}${NB}minutes`} environ (l’écart varie un peu pour paraître naturel), {f.par_jour} par jour au plus,
        du lundi au vendredi de 8{NB}h à 20{NB}h.
        {f.ecart_minutes < f.n8n_minutes && ` Avec n8n, un e-mail toutes les ${f.n8n_minutes}${NB}minutes au plus vite.`}
        {' '}Le rythme et le nombre par jour se règlent dans les <Link to={LIEN_REGLAGE} className="text-pen underline">Paramètres</Link>.
      </p>
      {erreur && <Alert>{erreur}</Alert>}

      {f.pause && (
        <Alert>
          <p className="font-semibold">L’envoi est en pause.</p>
          <p className="mt-1">{f.pause.raison}</p>
          <p className="mt-1 text-ink">Vérifiez la clé d’API dans hPanel (Agentic Mail) ou attendez une heure si Hostinger signalait trop d’envois, puis reprenez.</p>
          <button type="button" className={`${btn.primary} mt-3`} disabled={!!envoi} onClick={() => agir('reprendre', '/envoi-file/reprendre')}>
            {envoi === 'reprendre' ? 'Reprise…' : 'Reprendre l’envoi'}
          </button>
        </Alert>
      )}
      {attente.length > 0 && !f.pause && f.n8n_en_retard && (
        <Alert tone="info">
          n8n n’a pas lancé l’envoi {f.n8n_dernier ? `depuis ${depuis(f.n8n_dernier).replace(/^il y a /, '')}` : 'pour le moment'} (il passe normalement toutes les 2 minutes).
          Tant que cet onglet reste ouvert, les e-mails partent quand même. Pour que l’envoi continue onglet fermé, activez dans n8n le workflow
          «{NB}Axion 4 · E-mails (envoi espacé et réponses){NB}».
        </Alert>
      )}
      {attente.length > 0 && !f.pause && !f.horaires && f.reprise && (
        <p className="mb-3 text-sm" role="status">Hors des heures d’envoi{NB}: reprise {f.reprise}.</p>
      )}

      {attente.length > 0 && (
        <>
          <h4 className="mb-2 font-semibold">{n(attente.length, 'e-mail en attente', 'e-mails en attente')}</h4>
          <ul className="divide-y divide-rule border-y border-rule">
            {attente.map(a => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                <span className="min-w-0">
                  <Link to={lienFiche(a.entreprise_id)} className="font-medium break-words hover:text-pen hover:underline">{a.nom}</Link>
                  <span className="block text-sm break-words text-muted">{a.email} · {a.statut === 'envoi' ? 'en cours d’envoi' : `prévu ${a.prevu_texte}`}</span>
                </span>
                {a.statut === 'en_attente' && (
                  <button type="button" className={petit} disabled={!!envoi} aria-label={`Annuler l’envoi à ${a.nom}`}
                    onClick={() => agir(`a${a.id}`, `/envoi-file/${a.id}/annuler`)}>
                    {envoi === `a${a.id}` ? 'Annulation…' : 'Annuler'}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {!confirmerTout ? (
              <button type="button" className={petit} disabled={!!envoi} onClick={() => setConfirmerTout(true)}>Tout annuler</button>
            ) : (
              <>
                <span className="text-sm" role="status">
                  Annuler les {n(attente.filter(a => a.statut === 'en_attente').length, 'e-mail', 'e-mails')} pas encore partis{NNB}?
                  {f.auto?.actif && ' L’envoi automatique ne les remettra pas en file.'}
                </span>
                <button type="button" className={btn.primary} disabled={!!envoi} onClick={() => agir('tout', '/envoi-file/annuler-tout')}>
                  {envoi === 'tout' ? 'Annulation…' : 'Oui, tout annuler'}
                </button>
                <button type="button" className={btn.ghost} onClick={() => setConfirmerTout(false)}>Non</button>
              </>
            )}
          </div>
        </>
      )}

      {f.erreurs?.length > 0 && (
        <div className="mt-5">
          <h4 className="mb-1 font-semibold">Pas envoyés ({f.erreurs.length})</h4>
          <p className="mb-2 text-sm text-muted">Ces e-mails ne sont pas partis. Une fois la raison réglée, l’e-mail revient dans la liste ci-dessous s’il peut encore être envoyé.</p>
          <ul className="space-y-2">
            {f.erreurs.map(x => (
              <li key={x.id} className="rounded-md border border-error/40 bg-paper-2 px-3 py-2 text-sm">
                <Link to={lienFiche(x.entreprise_id)} className="font-semibold hover:text-pen hover:underline">{x.nom || x.email}</Link>
                <span className="block break-words">{x.erreur}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {f.envoyes?.length > 0 && (
        <details className="mt-5">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Envoyés aujourd’hui ({f.envoyes.length})</summary>
          <ul className="mt-1 space-y-1 text-sm">
            {f.envoyes.map(x => (
              <li key={x.id}>
                <Link to={lienFiche(x.entreprise_id)} className="hover:text-pen hover:underline">{x.nom || x.email}</Link>
                <span className="text-muted"> · {depuis(x.envoye_le)}{x.origine === 'manuel' ? ' (envoyé un par un)' : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Envoi automatique : combien partiront tout seuls et quand, ceux qu'il écarte, et le bouton pour le couper vite. */
function EnvoiAuto({ auto, pause }) {
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [coupe, setCoupe] = useState(null)
  if (!auto) return null
  const reglage = <Link to={LIEN_REGLAGE} className="text-pen underline">Paramètres</Link>
  if (!auto.actif) {
    return (
      <>
        {coupe && (
          <Alert tone="ok">
            Envoi automatique coupé{NB}: plus aucun e-mail n’entre seul dans la file.
            {coupe.annules > 0 && ` ${n(coupe.annules, 'e-mail qu’il avait mis en file a été retiré', 'e-mails qu’il avait mis en file ont été retirés')}${NNB}; ceux que vous avez cochés vous-même partent toujours.`}
          </Alert>
        )}
        <p className="mb-4 text-sm text-muted">Envoi automatique{NB}: désactivé, chaque e-mail attend votre clic. Il se règle dans les {reglage}.</p>
      </>
    )
  }
  const couper = async () => {
    setEnvoi(true); setErreur('')
    try { setCoupe(await crm.post('/envoi-file/auto/couper', {})); signalerMaj() }
    catch (e) { setErreur(e.message) }
    finally { setEnvoi(false) }
  }
  const nb = auto.a_venir || 0
  return (
    <section aria-labelledby="auto-titre" className="mb-6 rounded-md border-2 border-pen bg-paper p-4 sm:p-5">
      {erreur && <Alert>{erreur}</Alert>}
      <h3 id="auto-titre" className="text-xl">Envoi automatique activé</h3>
      <p className="mt-1 text-lg font-medium" role="status">
        {nb ? `${n(nb, 'e-mail partira', 'e-mails partiront')} tout seul${nb > 1 ? 's' : ''}` : 'Aucun e-mail prêt pour le moment'}
        {nb > 0 && !pause && auto.prochain_texte ? `, prochain ${auto.prochain_texte}` : ''}
        {nb > 0 && pause ? ', dès que l’envoi aura repris' : ''}.
      </p>
      <p className="mt-2 max-w-[70ch] text-sm text-muted">
        Chaque e-mail prêt (prospect à contacter, adresse publiée, e-mail rédigé, démo vérifiée) part tout seul, au rythme réglé, sans passer
        par la relecture. Il entre dans la file au plus deux jours d’envoi à l’avance. Réglage dans les {reglage}.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={btn.primary} disabled={envoi} onClick={couper}>{envoi ? 'Coupure…' : 'Couper l’envoi automatique'}</button>
        <span className="text-sm text-muted">Les e-mails qu’il a mis en file et qui ne sont pas partis sont retirés.</span>
      </div>
      {auto.nb_refuses > 0 && (
        <details className="mt-4">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Écartés par l’envoi automatique ({auto.nb_refuses})</summary>
          <p className="mb-2 text-sm text-muted">Ils ne partiront pas tout seuls. Corrigez la fiche{NB}: l’e-mail est réexaminé dès que son texte change. Vous pouvez aussi le relire et l’envoyer vous-même.</p>
          <ul className="space-y-2">
            {auto.refuses.map(x => (
              <li key={x.id} className="rounded-md border border-rule bg-paper-2 px-3 py-2 text-sm">
                <Link to={lienFiche(x.id)} className="font-semibold hover:text-pen hover:underline">{x.nom}</Link>
                <span className="block break-words">{x.raison}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Case à cocher d'une ligne : 44 px de cible, nom lu par les lecteurs d'écran. */
function Case({ id, nom, coche, desactive, onChange }) {
  return (
    <label htmlFor={`em-sel-${id}`} className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center ${desactive ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
      <input id={`em-sel-${id}`} type="checkbox" className="size-5 accent-pen" checked={coche} disabled={desactive} onChange={e => onChange(e.target.checked)} />
      <span className="sr-only">{desactive ? `${nom} : déjà dans la file d’envoi` : `Sélectionner l’e-mail pour ${nom}`}</span>
    </label>
  )
}

export default function EmailsProspection() {
  const { donnees, erreur, chargement, recharger } = useDonnees('/emails-prospection')
  const file = useDonnees('/envoi-file')
  const rechargerFile = file.recharger
  const [ouvert, setOuvert] = useState(null)
  const [envoye, setEnvoye] = useState(null)
  const [programme, setProgramme] = useState(null)
  const [coches, setCoches] = useState(() => new Set())
  const [aConfirmer, setAConfirmer] = useState(null)
  const toutRef = useRef(null)
  const liste = donnees?.prospects || []
  const pret = !!donnees?.pret
  const possibles = liste.filter(p => !p.en_file).map(p => p.id)
  const choisis = possibles.filter(id => coches.has(id))
  const tous = possibles.length > 0 && choisis.length === possibles.length
  const nbAttente = file.donnees?.en_attente?.length || 0
  const enPause = !!file.donnees?.pause
  const auto = !!file.donnees?.auto?.actif

  useEffect(() => { if (toutRef.current) toutRef.current.indeterminate = choisis.length > 0 && !tous })

  // Secours : tant que l'onglet est ouvert et que des e-mails attendent (ou que l'envoi automatique est activé), un passage par minute
  // (ne fait rien si ce n'est pas l'heure)
  useEffect(() => {
    if ((!nbAttente && !auto) || enPause) return
    let actif = true
    const minuteur = setInterval(async () => {
      try {
        const r = await crm.post('/envoi-file/passage', {})
        if (!actif) return
        if (r.envoye || r.etat === 'erreur' || r.etat === 'pause' || r.auto?.mis_en_file || r.auto?.annules) signalerMaj(); else rechargerFile()
      } catch { /* sans gravité : n8n ou le passage suivant prendra le relais */ }
    }, SECOURS_MS)
    return () => { actif = false; clearInterval(minuteur) }
  }, [nbAttente, auto, enPause, rechargerFile])

  const cocher = (id, oui) => setCoches(c => { const x = new Set(c); if (oui) x.add(id); else x.delete(id); return x })
  const toutCocher = oui => setCoches(oui ? new Set(possibles) : new Set())

  return (
    <div>
      <h2 className="text-3xl">E-mails de prospection</h2>
      <p className="mt-1 mb-6 max-w-[70ch] text-muted">
        Les e-mails préparés pour les prospects qui ont publié leur adresse. Relisez-en un et envoyez-le tout de suite, ou cochez-en plusieurs{NB}:
        ils partiront un par un, espacés de quelques minutes, depuis {donnees?.boite || 'votre boîte'}. Une relance est ajoutée à vos tâches
        7 jours après chaque envoi. {auto ? `L’envoi automatique est activé${NB}: les e-mails prêts partent aussi sans votre clic.` : 'Rien ne part sans votre clic.'}
      </p>

      <EtatChargement chargement={chargement && !donnees} erreur={erreur} recharger={recharger} />
      {envoye && <Alert tone="ok">E-mail envoyé à {envoye.nom} ({envoye.email}). Il est noté sur sa fiche, et la relance est dans vos tâches.</Alert>}
      {programme && <Alert tone="ok">C’est programmé{NB}: {programme.resume}</Alert>}
      {donnees && !donnees.pret && <Branchement boite={donnees.boite} message={donnees.message} />}
      {file.erreur && <Alert>La file d’envoi n’a pas pu être chargée{NB}: {file.erreur}</Alert>}
      {file.donnees && <EnvoiAuto auto={file.donnees.auto} pause={enPause} />}
      {file.donnees && <FileEnvoi f={file.donnees} />}

      {donnees && liste.length === 0 && <Vide titre="Aucun e-mail à envoyer">Les prochains arriveront avec la prochaine tournée de prospection.</Vide>}
      {liste.length > 0 && (
        <>
          <p className="mb-2 text-sm text-muted">{liste.length} e-mail{liste.length > 1 ? 's' : ''} prêt{liste.length > 1 ? 's' : ''}, les prospects les mieux notés d’abord</p>
          <div className={`${card} mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-2 py-2 sm:px-3`}>
            <label htmlFor="em-tout" className={`inline-flex min-h-11 items-center gap-3 pr-2 font-medium ${possibles.length ? 'cursor-pointer' : 'cursor-not-allowed text-muted'}`}>
              <span className="flex min-w-11 justify-center">
                <input id="em-tout" ref={toutRef} type="checkbox" className="size-5 accent-pen" checked={tous} disabled={!possibles.length} onChange={e => toutCocher(e.target.checked)} />
              </span>
              Tout sélectionner
            </label>
            <span className="text-sm text-muted" role="status" aria-live="polite">
              {choisis.length ? `${choisis.length} sélectionné${choisis.length > 1 ? 's' : ''}` : 'Aucun sélectionné'}
            </span>
            <button type="button" className={`${btn.primary} sm:ml-auto`} disabled={!choisis.length || !pret}
              onClick={() => { setEnvoye(null); setProgramme(null); setAConfirmer(choisis) }}>
              Envoyer les e-mails sélectionnés
            </button>
          </div>
          <ul className="space-y-2">
            {liste.map(p => (
              <li key={p.id} className={`${card} flex flex-wrap items-center justify-between gap-3 p-2 pr-4 sm:pr-4`}>
                <span className="flex min-w-0 flex-1 basis-64 items-start gap-2">
                  <Case id={p.id} nom={p.nom} coche={!p.en_file && coches.has(p.id)} desactive={p.en_file} onChange={oui => cocher(p.id, oui)} />
                  <span className="min-w-0 py-2">
                    <Link to={lienFiche(p.id)} className="font-medium break-words hover:text-pen hover:underline">{p.nom}</Link>
                    <span className="block text-sm break-words text-muted">{[p.metier, p.commune, p.email].filter(Boolean).join(' · ')}</span>
                    <span className="block text-sm break-words">{p.objet}</span>
                  </span>
                </span>
                {/* Maquette personnalisée : ouverte connecté en administrateur, la vue ne compte pas */}
                {p.maquette && (
                  <a href={p.maquette} target="_blank" rel="noopener" className={`${textLink} inline-flex min-h-11 items-center text-sm`}>
                    Voir la maquette<span className="sr-only"> de {p.nom} (nouvel onglet)</span>
                  </a>
                )}
                {p.en_file
                  ? <Pastille ton="bleu">Dans la file d’envoi</Pastille>
                  : <button type="button" className={btn.ghost} onClick={() => { setEnvoye(null); setProgramme(null); setOuvert(p) }}>Relire et envoyer</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      {donnees && (donnees.sans_texte > 0 || donnees.adresse_differente > 0) && (
        <p className="mt-4 text-sm text-muted">
          {donnees.sans_texte > 0 && `${donnees.sans_texte} prospect(s) avec e-mail n’ont pas encore de message rédigé. `}
          {donnees.adresse_differente > 0 && `${donnees.adresse_differente} message(s) visent une autre adresse que celle de la fiche : à vérifier sur la fiche.`}
        </p>
      )}

      {ouvert && <Relecture prospect={ouvert} pret={pret} signature={donnees?.signature} logo={donnees?.logo} onFermer={() => setOuvert(null)}
        onEnvoye={p => { setOuvert(null); setEnvoye(p) }} />}
      {aConfirmer && <ConfirmerEnvoi ids={aConfirmer} boite={donnees?.boite || 'votre boîte'} onFermer={() => setAConfirmer(null)}
        onFait={r => { setAConfirmer(null); setCoches(new Set()); setProgramme(r) }} />}
    </div>
  )
}

// E-mails de prospection : les e-mails rédigés par les agents, à relire (et corriger) puis à envoyer d'un clic,
// depuis la boîte d'Arthur, par l'API Mail de Hostinger. Rien ne part sans ce clic ; un seul e-mail par entreprise.
// Serveur : public/api/crm/_crm_emails.php et _crm_brouillons.php.
import { useState } from 'react'
import { Link } from 'react-router'
import { btn } from '../../components/ui'
import { crm, Modale, Vide } from '../../espace/crm'
import { Alert, Field, card, input } from '../../espace/ui'
import { Actions, EtatChargement, lienFiche, useDonnees, useEnvoi } from './Taches'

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

export default function EmailsProspection() {
  const { donnees, erreur, chargement, recharger } = useDonnees('/emails-prospection')
  const [ouvert, setOuvert] = useState(null)
  const [envoye, setEnvoye] = useState(null)
  const liste = donnees?.prospects || []
  return (
    <div>
      <h2 className="text-3xl">E-mails de prospection</h2>
      <p className="mt-1 mb-6 max-w-[70ch] text-muted">
        Les e-mails préparés pour les prospects qui ont publié leur adresse. Relisez, corrigez si besoin, puis envoyez{' '}:
        l’e-mail part de {donnees?.boite || 'votre boîte'} et une relance est ajoutée à vos tâches 7 jours plus tard. Rien ne part sans votre clic.
      </p>

      <EtatChargement chargement={chargement && !donnees} erreur={erreur} recharger={recharger} />
      {envoye && <Alert tone="ok">E-mail envoyé à {envoye.nom} ({envoye.email}). Il est noté sur sa fiche, et la relance est dans vos tâches.</Alert>}
      {donnees && !donnees.pret && <Branchement boite={donnees.boite} message={donnees.message} />}

      {donnees && liste.length === 0 && <Vide titre="Aucun e-mail à envoyer">Les prochains arriveront avec la prochaine tournée de prospection.</Vide>}
      {liste.length > 0 && (
        <>
          <p className="mb-2 text-sm text-muted">{liste.length} e-mail{liste.length > 1 ? 's' : ''} prêt{liste.length > 1 ? 's' : ''}, les prospects les mieux notés d’abord</p>
          <ul className="space-y-2">
            {liste.map(p => (
              <li key={p.id} className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
                <span className="min-w-0">
                  <Link to={lienFiche(p.id)} className="font-medium break-words hover:text-pen hover:underline">{p.nom}</Link>
                  <span className="block text-sm break-words text-muted">{[p.metier, p.commune, p.email].filter(Boolean).join(' · ')}</span>
                  <span className="block text-sm break-words">{p.objet}</span>
                </span>
                <button type="button" className={btn.primary} onClick={() => { setEnvoye(null); setOuvert(p) }}>Relire et envoyer</button>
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

      {ouvert && <Relecture prospect={ouvert} pret={!!donnees?.pret} signature={donnees?.signature} logo={donnees?.logo} onFermer={() => setOuvert(null)}
        onEnvoye={p => { setOuvert(null); setEnvoye(p) }} />}
    </div>
  )
}

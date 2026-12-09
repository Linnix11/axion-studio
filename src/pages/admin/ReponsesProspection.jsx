// Réponses aux e-mails de prospection : lues automatiquement dans la boîte d'Arthur (toutes les 15 minutes par n8n,
// ou par le bouton « Vérifier maintenant »). Un « STOP » désinscrit la fiche tout seul ; les autres réponses attendent ici.
// Serveur : public/api/crm/_crm_reponses.php. Contrat : docs/crm-admin.md.
import { useState } from 'react'
import { Link } from 'react-router'
import { btn } from '../../components/ui'
import { crm, dateCourte, Pastille, Vide } from '../../espace/crm'
import { Alert, card, depuis, n } from '../../espace/ui'
import { Branchement } from './EmailsProspection'
import { petit } from './n8n'
import { EtatChargement, lienFiche, signalerMaj, useDonnees } from './Taches'

const NB = '\u00a0'

/** « 8 déc. 2026 à 10 h 05 » */
function dateHeure(d) {
  if (!d) return ''
  const x = new Date(String(d).replace(' ', 'T'))
  if (Number.isNaN(x.getTime())) return d
  return `${dateCourte(d)} à ${x.getHours()}${NB}h${NB}${String(x.getMinutes()).padStart(2, '0')}`
}

/** Bilan d'une relève en une phrase. */
function bilan(r) {
  if (!r.lus) return 'Aucun nouveau message depuis la dernière vérification.'
  const morceaux = [n(r.reponses || 0, 'réponse'), n(r.stop || 0, 'désinscription'), `${n(r.ignores || 0, 'message ignoré', 'messages ignorés')}`]
  return `${n(r.lus || 0, 'nouveau message', 'nouveaux messages')} lu${(r.lus || 0) > 1 ? 's' : ''}${NB}: ${morceaux.join(', ')}.`
}

function Reponse({ r, onFait }) {
  const [confirmer, setConfirmer] = useState(false)
  const [envoi, setEnvoi] = useState('')
  const [erreur, setErreur] = useState('')
  const aTraiter = r.statut === 'à traiter'
  const agir = async (quoi, chemin) => {
    setEnvoi(quoi); setErreur('')
    try { await crm.post(`/reponses-prospection/${r.id}/${chemin}`, {}); signalerMaj(); onFait?.() }
    catch (e) { setErreur(e.message) }
    finally { setEnvoi('') }
  }
  return (
    <li className={`${card} p-4 sm:p-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-xl break-words">
          {aTraiter ? <>{r.entreprise} veut donner suite</> : r.entreprise}
        </h3>
        <span className="text-sm text-muted">{dateHeure(r.recu_le)}</span>
      </div>
      <p className="mt-1 text-sm break-words text-muted">
        {r.objet ? <>Objet{NB}: <span className="text-ink">{r.objet}</span></> : 'Sans objet'}
        {r.expediteur && <> · {r.expediteur}</>}
      </p>
      {!aTraiter && <p className="mt-2"><Pastille ton={r.statut === 'traité' ? 'vert' : 'rouge'}>{r.statut}</Pastille>{r.traite_le && <span className="ml-2 text-sm text-muted">le {dateCourte(r.traite_le)}</span>}</p>}
      <blockquote className="mt-3 max-h-80 overflow-y-auto rounded-md border-l-4 border-pen bg-paper-2 px-4 py-3 whitespace-pre-line break-words">
        {r.texte || <span className="text-muted">(message sans texte)</span>}
      </blockquote>
      {erreur && <p className="mt-3 text-sm text-error" role="alert">{erreur}</p>}
      {confirmer && (
        <p className="mt-3 text-sm" role="status">
          Classer sans suite{NB}? La fiche passe en «{NB}pas intéressé{NB}» et ses tâches ouvertes sont annulées.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link to={lienFiche(r.entreprise_id)} className={btn.ghost}>Ouvrir la fiche</Link>
        {aTraiter && !confirmer && <>
          <button type="button" className={btn.primary} disabled={!!envoi} onClick={() => agir('traiter', 'traiter')}>
            {envoi === 'traiter' ? 'Enregistrement…' : 'Marquer comme traité'}
          </button>
          <button type="button" className={petit} disabled={!!envoi} onClick={() => setConfirmer(true)}>Classer sans suite</button>
        </>}
        {aTraiter && confirmer && <>
          <button type="button" className={btn.primary} disabled={!!envoi} onClick={() => agir('sans-suite', 'sans-suite')}>
            {envoi === 'sans-suite' ? 'Enregistrement…' : 'Oui, classer sans suite'}
          </button>
          <button type="button" className={petit} disabled={!!envoi} onClick={() => setConfirmer(false)}>Annuler</button>
        </>}
      </div>
    </li>
  )
}

export default function ReponsesProspection() {
  const { donnees: d, erreur, chargement, recharger } = useDonnees('/reponses-prospection')
  const [releve, setReleve] = useState({ enCours: false, resultat: null, erreur: '' })
  const verifier = async () => {
    setReleve({ enCours: true, resultat: null, erreur: '' })
    try { const r = await crm.post('/reponses-prospection/relever', {}); setReleve({ enCours: false, resultat: r, erreur: '' }); signalerMaj() }
    catch (e) { setReleve({ enCours: false, resultat: null, erreur: e.message }); recharger() }
  }
  const liste = d?.reponses || []
  const aTraiter = liste.filter(r => r.statut === 'à traiter')
  const traitees = liste.filter(r => r.statut !== 'à traiter')
  const derniere = d?.derniere_releve

  return (
    <div>
      <h2 className="text-3xl">Réponses aux e-mails</h2>
      <p className="mt-1 mb-6 max-w-[70ch] text-muted">
        Les réponses des prospects à vos e-mails de prospection, lues toutes les 15 minutes dans {d?.boite || 'votre boîte'}.
        Quand quelqu’un répond «{NB}STOP{NB}», sa fiche est classée «{NB}désinscrit{NB}» toute seule et il ne sera plus jamais contacté.
        Les réponses automatiques (absences, accusés de réception) et les e-mails d’inconnus sont ignorés. Rien n’est modifié dans votre boîte mail.
      </p>

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={btn.primary} onClick={verifier} disabled={releve.enCours || (d && d.cle_absente)}>
          {releve.enCours ? 'Vérification…' : 'Vérifier maintenant'}
        </button>
        {derniere && <span className="text-sm text-muted">
          Dernière vérification {depuis(String(derniere.date).replace(' ', 'T'))}{derniere.erreur ? `${NB}: en échec` : ''}
        </span>}
      </div>

      <EtatChargement chargement={chargement && !d} erreur={erreur} recharger={recharger} />
      {releve.erreur && <Alert>{releve.erreur}</Alert>}
      {releve.resultat && <Alert tone="ok">{bilan(releve.resultat)}{releve.resultat.restants ? ' D’autres messages seront lus au prochain passage.' : ''}</Alert>}
      {d?.cle_absente && <Branchement boite={d.boite} message={d.message} titre="La lecture des réponses n’est pas encore possible" suite="C’est la même clé que pour l’envoi des e-mails." />}
      {d && !d.cle_absente && d.message && !releve.erreur && (
        <Alert tone="info">La dernière vérification n’a pas abouti{NB}: {d.message}</Alert>
      )}

      {d && (
        <>
          <h3 className="mb-3 text-2xl">À traiter{aTraiter.length ? ` (${aTraiter.length})` : ''}</h3>
          {aTraiter.length === 0
            ? <Vide titre="Aucune réponse à traiter">Les nouvelles réponses apparaîtront ici, avec une tâche «{NB}Répondre à…{NB}» pour le jour même.</Vide>
            : <ul className="space-y-3">{aTraiter.map(r => <Reponse key={r.id} r={r} />)}</ul>}

          {(d.desinscriptions || []).length > 0 && (
            <section className="mt-8">
              <h3 className="text-xl">Désinscriptions récentes</h3>
              <p className="mt-1 text-sm text-muted">Ces entreprises ont demandé à ne plus être contactées{NB}: fiche «{NB}désinscrit{NB}», tâches annulées.</p>
              <ul className={`${card} mt-3 divide-y divide-rule`}>
                {d.desinscriptions.map(x => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <Link to={lienFiche(x.entreprise_id)} className="font-medium break-words hover:text-pen hover:underline">{x.entreprise}</Link>
                    <span className="text-sm text-muted">{dateCourte(x.recu_le)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {traitees.length > 0 && (
            <details className="mt-8">
              <summary className="cursor-pointer text-xl">Déjà traitées ({traitees.length})</summary>
              <ul className="mt-3 space-y-3">{traitees.map(r => <Reponse key={r.id} r={r} />)}</ul>
            </details>
          )}

          {d.ignores > 0 && (
            <p className="mt-6 text-sm text-muted">
              {n(d.ignores, 'message ignoré', 'messages ignorés')} depuis le début (réponses automatiques, expéditeurs inconnus ou déjà désinscrits){NB}: ils restent dans votre boîte mail.
            </p>
          )}
        </>
      )}
    </div>
  )
}

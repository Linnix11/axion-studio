// Édition d'une facture (?vue=factures&id=…) : modifiable en brouillon ; une fois émise, lecture seule (paiement ou avoir seulement).
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { btn } from '../../components/ui'
import { Alert, Field, card, input } from '../../espace/ui'
import { crm, euros, dateCourte, Modale, Pastille, TON_FACTURE } from '../../espace/crm'
import { Chargement, Confirmation, EnTete, aujourdhui, deballer, idCree, nomEntreprise, petit, petitDanger, totalDe, useAdresse } from './Devis'
import { EditionLignes, NATURES, useAvantDeQuitter, versEdition, versServeur } from './EditionDevis'
import { enRetard } from './Factures'
import { CHAMPS_PARAMETRES, libelleParametre } from './Parametres'

/** Refus d'émission → ce qui manque dans les Paramètres, sur la fiche du client, et le reste. */
function analyserRefus(champs) {
  const cles = Array.isArray(champs) ? champs.map(String) : Object.keys(champs || {})
  const estParam = c => CHAMPS_PARAMETRES.some(x => x.cle === c)
  return {
    parametres: cles.filter(estParam).map(libelleParametre),
    fiche: cles.some(c => c.startsWith('client')),
    autres: cles.filter(c => !estParam(c) && !c.startsWith('client')).map(c => (Array.isArray(champs) ? c : champs[c]) || c),
  }
}

export default function EditionFacture() {
  const [params] = useSearchParams()
  const id = params.get('id')
  const { lien, aller } = useAdresse()
  const [donnees, setDonnees] = useState(null)
  const [erreurChargement, setErreurChargement] = useState('')
  const [lignes, setLignes] = useState([])
  const [notes, setNotes] = useState('')
  const [datePrestation, setDatePrestation] = useState('')
  const [modifie, setModifie] = useState(false)
  const [message, setMessage] = useState(null)
  const [refus, setRefus] = useState(null) // { message, parametres, fiche, autres }
  const [enCours, setEnCours] = useState(false)
  const [fenetre, setFenetre] = useState(null) // emettre | payer | avoir | supprimer
  const [erreurFenetre, setErreurFenetre] = useState('')
  const [datePaiement, setDatePaiement] = useState('')
  useAvantDeQuitter(modifie)

  function charger() {
    setErreurChargement('')
    return crm.get('/factures/' + id).then(r => {
      const d = deballer(r, 'facture')
      setDonnees(d)
      setLignes(versEdition(d.doc.lignes))
      setNotes(d.doc.notes ?? '')
      setDatePrestation(d.doc.date_prestation ?? '')
      setModifie(false)
    }).catch(e => setErreurChargement(e.message))
  }
  useEffect(() => { setDonnees(null); setMessage(null); setRefus(null); charger() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (erreurChargement) return (
    <Alert>
      <p>Impossible d’ouvrir cette facture : {erreurChargement}</p>
      <p className="mt-3 flex flex-wrap gap-3"><button type="button" className={petit} onClick={charger}>Réessayer</button><Link className={petit} to={lien({ vue: 'factures' })}>Retour aux factures</Link></p>
    </Alert>
  )
  if (!donnees) return <Chargement />

  const { doc, entreprise } = donnees
  const brouillon = doc.statut === 'brouillon'
  const avoir = doc.nature === 'avoir'
  const total = brouillon ? totalDe(lignes) : Number(doc.total) || 0
  const entrepriseId = doc.entreprise_id ?? entreprise?.id
  const nom = entreprise?.nom || nomEntreprise(doc)
  const titreNature = NATURES[doc.nature] ?? 'Facture'
  const devisNumero = doc.devis?.numero || doc.devis_numero
  const avoirs = Array.isArray(doc.avoirs) ? doc.avoirs : []
  const ouvrir = f => { setErreurFenetre(''); setFenetre(f) }
  const marquer = () => { setModifie(true); setMessage(null) }
  const lignesValides = versServeur(lignes).length > 0

  async function enregistrer(silencieux = false) {
    setEnCours(true)
    try {
      await crm.put('/factures/' + id, { lignes: versServeur(lignes), notes, date_prestation: datePrestation.trim() })
      setModifie(false)
      if (!silencieux) { setMessage({ tone: 'ok', texte: 'Facture enregistrée.' }); await charger() }
      return true
    } catch (e) {
      setMessage({ tone: 'error', texte: `Enregistrement impossible : ${e.message}` })
      return false
    } finally { setEnCours(false) }
  }

  async function emettre() {
    setEnCours(true); setRefus(null); setMessage(null)
    try {
      if (modifie && !(await enregistrer(true))) { setFenetre(null); return }
      await crm.post(`/factures/${id}/emettre`)
      setFenetre(null)
      setMessage({ tone: 'ok', texte: `${avoir ? 'Avoir émis' : 'Facture émise'} : numéro définitif attribué. Ouvrez « Aperçu et PDF » pour l’enregistrer, puis envoyez-le au client.` })
      await charger()
    } catch (e) {
      setFenetre(null)
      setRefus({ message: e.message, ...analyserRefus(e.champs) })
    } finally { setEnCours(false) }
  }

  async function payer() {
    setEnCours(true); setErreurFenetre('')
    try {
      await crm.post(`/factures/${id}/payer`, { date: datePaiement })
      setFenetre(null)
      setMessage({ tone: 'ok', texte: `Paiement noté au ${dateCourte(datePaiement)}.` })
      await charger()
    } catch (e) { setErreurFenetre(e.message) } finally { setEnCours(false) }
  }

  async function creerAvoir() {
    setEnCours(true); setErreurFenetre('')
    try {
      const r = await crm.post(`/factures/${id}/avoir`)
      const aid = r?.avoir?.id ?? idCree(r, 'facture')
      setFenetre(null)
      if (aid && String(aid) !== String(id)) aller({ vue: 'factures', id: aid })
      else { setMessage({ tone: 'ok', texte: 'Avoir préparé en brouillon : il apparaît dans la liste des factures.' }); await charger() }
    } catch (e) { setErreurFenetre(e.message) } finally { setEnCours(false) }
  }

  async function supprimer() {
    setEnCours(true); setErreurFenetre('')
    try { await crm.del('/factures/' + id); setModifie(false); aller({ vue: 'factures' }) }
    catch (e) { setErreurFenetre(e.message); setEnCours(false) }
  }

  const lienFiche = <Link to={lien({ vue: 'entreprises', id: entrepriseId })} className="font-semibold underline underline-offset-4">Ouvrir la fiche de {nom}</Link>

  return (
    <div>
      <Link to={lien({ vue: 'factures' })} className="inline-flex min-h-11 items-center text-pen underline-offset-4 hover:underline">← Toutes les factures</Link>
      <EnTete titre={doc.numero ? `${titreNature} ${doc.numero}` : `${titreNature} en brouillon`}
        aide={<>Pour <Link className="text-pen underline underline-offset-4" to={lien({ vue: 'entreprises', id: entrepriseId })}>{nom}</Link>
          {doc.facture_origine?.id && <> · corrige la facture <Link className="text-pen underline underline-offset-4" to={lien({ vue: 'factures', id: doc.facture_origine.id })}>{doc.facture_origine.numero}</Link></>}
          {doc.devis_id && <> · selon <Link className="text-pen underline underline-offset-4" to={lien({ vue: 'devis', id: doc.devis_id })}>{devisNumero ? `le devis ${devisNumero}` : 'le devis'}</Link></>}</>}>
        <a href={lien({ vue: 'imprimer', sorte: 'facture', id })} target="_blank" rel="noopener" className={btn.ghost}>Aperçu et PDF<span className="sr-only"> (nouvel onglet)</span></a>
        {brouillon && <button type="button" className={btn.ghost} onClick={() => enregistrer()} disabled={enCours || !modifie}>{modifie ? 'Enregistrer' : 'Enregistré'}</button>}
        {brouillon && <button type="button" className={btn.primary} onClick={() => ouvrir('emettre')} disabled={enCours || !lignesValides}>Émettre…</button>}
        {doc.statut === 'émise' && !avoir && <button type="button" className={btn.primary} onClick={() => { setDatePaiement(aujourdhui()); ouvrir('payer') }}>Marquer payée…</button>}
        {['émise', 'payée'].includes(doc.statut) && !avoir && <button type="button" className={btn.ghost} onClick={() => ouvrir('avoir')}>Créer un avoir…</button>}
      </EnTete>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Pastille ton={TON_FACTURE[doc.statut]}>{doc.statut}</Pastille>
        {enRetard(doc) && <Pastille ton="rouge">en retard</Pastille>}
        {!brouillon && doc.date && <span className="text-muted">Émise le {dateCourte(doc.date)}</span>}
        {doc.echeance && doc.statut === 'émise' && !avoir && <span className="text-muted">· à payer avant le {dateCourte(doc.echeance)}</span>}
        {doc.payee_le && <span className="text-muted">· payée le {dateCourte(doc.payee_le)}</span>}
        {brouillon && modifie && <span className="font-medium text-error">Modifications non enregistrées</span>}
      </div>

      {!brouillon && (
        <Alert tone="info">{avoir ? 'Cet avoir est émis' : 'Cette facture est émise'} : il n’est plus possible de la modifier ni de la supprimer. En cas d’erreur, créez un avoir puis une nouvelle facture.</Alert>
      )}
      {message && <Alert tone={message.tone}>{message.texte}</Alert>}
      {refus && (
        <Alert>
          <p className="font-semibold">La facture n’a pas été émise. {refus.message}</p>
          {refus.parametres.length > 0 && (
            <>
              <p className="mt-2">À compléter dans les Paramètres :</p>
              <ul className="mt-1 list-disc pl-5">{refus.parametres.map(m => <li key={m}>{m}</li>)}</ul>
              <p className="mt-2"><Link to={lien({ vue: 'parametres' })} className="font-semibold underline underline-offset-4">Ouvrir les Paramètres</Link>, puis revenez émettre la facture.</p>
            </>
          )}
          {refus.fiche && <p className="mt-2">L’adresse du client manque. {lienFiche} pour l’ajouter, puis revenez émettre la facture.</p>}
          {refus.autres.length > 0 && <ul className="mt-2 list-disc pl-5">{refus.autres.map(m => <li key={String(m)}>{String(m)}</li>)}</ul>}
        </Alert>
      )}
      {brouillon && !lignesValides && <Alert tone="info">Ajoutez au moins une ligne pour pouvoir émettre cette facture.</Alert>}

      <EditionLignes lignes={brouillon ? lignes : versEdition(doc.lignes)} lectureSeule={!brouillon} offres={!avoir}
        onChange={l => { setLignes(l); marquer() }} />

      <div className={`${card} mt-4 p-5`}>
        {brouillon ? (
          <>
            {!avoir && (
              <Field id="facture-prestation" label="Date ou période de la prestation" hint="Mention obligatoire, par exemple « 15 décembre 2026 » ou « Décembre 2026 ».">
                <input id="facture-prestation" className={input} maxLength={60} value={datePrestation} onChange={e => { setDatePrestation(e.target.value); marquer() }} />
              </Field>
            )}
            <Field id="facture-notes" label="Remarques (imprimées sur la facture)" hint="Facultatif : référence de commande, précision sur la prestation…">
              <textarea id="facture-notes" rows={3} className={`${input} resize-y`} value={notes} onChange={e => { setNotes(e.target.value); marquer() }} />
            </Field>
          </>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-muted">Total</dt><dd className="font-medium tabular-nums">{euros(total)}</dd></div>
            {!avoir && <div><dt className="text-muted">Échéance</dt><dd className="font-medium">{dateCourte(doc.echeance) || '-'}</dd></div>}
            {doc.date_prestation && <div><dt className="text-muted">Prestation</dt><dd className="font-medium">{doc.date_prestation}</dd></div>}
            <div><dt className="text-muted">Paiement</dt><dd className="font-medium">{doc.payee_le ? `Reçu le ${dateCourte(doc.payee_le)}` : doc.statut === 'annulée' ? 'Annulée par avoir' : 'En attente'}</dd></div>
            {doc.notes && <div className="sm:col-span-4"><dt className="text-muted">Remarques</dt><dd className="whitespace-pre-line">{doc.notes}</dd></div>}
          </dl>
        )}
      </div>

      {avoirs.length > 0 && (
        <section aria-labelledby="facture-avoirs" className={`${card} mt-4 p-5`}>
          <h3 id="facture-avoirs" className="mb-2 font-medium">Avoirs sur cette facture</h3>
          <ul className="divide-y divide-rule text-sm">
            {avoirs.map(a => (
              <li key={a.id} className="flex min-h-11 flex-wrap items-center gap-2 py-1">
                <Link className="font-medium text-pen underline-offset-4 hover:underline" to={lien({ vue: 'factures', id: a.id })}>{a.numero || 'Brouillon'}</Link>
                <Pastille ton={TON_FACTURE[a.statut]}>{a.statut}</Pastille>
                <span className="ml-auto font-medium tabular-nums">{euros(a.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {brouillon && (
        <div className="mt-10 border-t border-rule pt-4">
          <button type="button" className={petitDanger} onClick={() => ouvrir('supprimer')}>Supprimer ce brouillon…</button>
        </div>
      )}

      {fenetre === 'emettre' && (
        <Confirmation titre={avoir ? 'Émettre cet avoir ?' : 'Émettre cette facture ?'} libelle="Oui, émettre" enCours={enCours} onConfirmer={emettre} onFermer={() => setFenetre(null)}>
          <p>{avoir ? 'L’avoir' : 'La facture'} de <strong>{euros(total)}</strong> pour <strong>{nom}</strong> va recevoir son numéro définitif{avoir ? '' : ' et sa date d’échéance'}.</p>
          {!avoir && !datePrestation.trim() && <p className="text-error">La date de la prestation n’est pas remplie : c’est une mention obligatoire.</p>}
          <p className="font-medium">Ensuite, il ne sera plus possible de la modifier ni de la supprimer (en cas d’erreur, il faudra faire un avoir).</p>
        </Confirmation>
      )}
      {fenetre === 'payer' && (
        <Modale titre="Paiement reçu" onFermer={() => setFenetre(null)}>
          {erreurFenetre && <Alert>{erreurFenetre}</Alert>}
          <p className="mb-4">Facture de {euros(total)} pour {nom}.</p>
          <Field id="facture-paiement" label="Date du paiement" hint="Le jour où l’argent est arrivé sur votre compte.">
            <input id="facture-paiement" type="date" className={input} value={datePaiement} max={aujourdhui()} onChange={e => setDatePaiement(e.target.value)} />
          </Field>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className={btn.ghost} onClick={() => setFenetre(null)}>Annuler</button>
            <button type="button" className={btn.primary} onClick={payer} disabled={enCours || !datePaiement}>{enCours ? 'Un instant…' : 'Marquer payée'}</button>
          </div>
        </Modale>
      )}
      {fenetre === 'avoir' && (
        <Confirmation titre="Créer un avoir ?" libelle="Oui, préparer l’avoir" danger enCours={enCours} erreur={erreurFenetre} onConfirmer={creerAvoir} onFermer={() => setFenetre(null)}>
          <p>Un avoir annule tout ou partie de cette facture : c’est une facture « en négatif » de {euros(-Math.abs(total))}. Il est préparé en brouillon : vous pourrez ajuster le montant avant de l’émettre.</p>
          <p>Une facture émise ne se supprime jamais : l’avoir est la seule façon légale de la corriger.</p>
        </Confirmation>
      )}
      {fenetre === 'supprimer' && (
        <Confirmation titre="Supprimer ce brouillon ?" libelle="Supprimer" danger enCours={enCours} erreur={erreurFenetre} onConfirmer={supprimer} onFermer={() => setFenetre(null)}>
          <p>Le brouillon sera effacé définitivement. Aucun numéro de facture n’est perdu.</p>
        </Confirmation>
      )}
    </div>
  )
}

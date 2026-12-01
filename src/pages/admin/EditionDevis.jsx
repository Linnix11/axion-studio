// Édition d'un devis (?vue=devis&id=…) : lignes en brouillon, puis Envoyer, Accepter ou Refuser, avec confirmation.
// Exporte aussi l'éditeur de lignes, réutilisé par EditionFacture.jsx.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { btn } from '../../components/ui'
import { Alert, Field, card, input } from '../../espace/ui'
import { crm, euros, dateCourte, Modale, Pastille, TON_DEVIS, TON_FACTURE } from '../../espace/crm'
import {
  Chargement, Confirmation, EnTete, ajouterJours, boutonDanger, deballer, estExpire, idCree, lireLignes, nombre,
  nomEntreprise, petit, petitDanger, totalDe, useAdresse,
} from './Devis'

/** Offres d'Axion Studio proposées en raccourci (le prix reste modifiable). */
export const OFFRES = [
  { bouton: 'Audit offert (0 €)', designation: 'Audit offert : analyse de vos outils et de vos besoins', prix_unitaire: 0 },
  { bouton: 'Projet (à partir de 150 €)', designation: 'Projet au forfait : automatisation ou site internet', prix_unitaire: 150 },
  { bouton: 'Suivi mensuel (à partir de 250 €/mois)', designation: 'Suivi mensuel sans engagement (prix par mois)', prix_unitaire: 250 },
]
export const NATURES = { simple: 'Facture', acompte: 'Facture d’acompte', solde: 'Facture de solde', avoir: 'Avoir' }

const ligneVide = () => ({ designation: '', quantite: '1', prix_unitaire: '' })
/** Lignes du serveur → lignes modifiables (textes, pour accepter « 1,5 »). */
export const versEdition = lignes => lireLignes(lignes).map(l => ({
  designation: l.designation ?? '', quantite: String(l.quantite ?? 1).replace('.', ','), prix_unitaire: String(l.prix_unitaire ?? 0).replace('.', ','),
}))
/** Lignes modifiables → lignes pour le serveur (les lignes vides sont retirées). */
export const versServeur = lignes => lignes
  .map(l => ({ designation: l.designation.trim(), quantite: nombre(l.quantite), prix_unitaire: nombre(l.prix_unitaire) }))
  .filter(l => l.designation || l.prix_unitaire)

/** Tableau des lignes : modifiable, ou en lecture seule. */
export function EditionLignes({ lignes, onChange, lectureSeule = false, offres = true }) {
  const modifier = (i, cle, v) => onChange(lignes.map((l, j) => j === i ? { ...l, [cle]: v } : l))
  const ajouter = (l = ligneVide()) => {
    // Remplace la dernière ligne si elle est restée vide
    const derniere = lignes[lignes.length - 1]
    const base = derniere && !derniere.designation.trim() && !nombre(derniere.prix_unitaire) ? lignes.slice(0, -1) : lignes
    onChange([...base, l])
  }
  const cellule = 'min-h-11 w-full rounded-md border border-rule bg-paper px-2 py-2 text-base text-ink'
  return (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full min-w-[38rem] text-sm">
        <thead className="border-b border-rule text-left text-muted">
          <tr>
            <th className="p-3 font-medium">Désignation</th>
            <th className="w-24 p-3 font-medium">Quantité</th>
            <th className="w-36 p-3 font-medium">Prix unitaire</th>
            <th className="w-32 p-3 text-right font-medium">Total ligne</th>
            {!lectureSeule && <th className="w-12 p-3"><span className="sr-only">Retirer</span></th>}
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 && (
            <tr><td colSpan={5} className="p-4 text-center text-muted">{lectureSeule ? 'Aucune ligne.' : 'Aucune ligne : ajoutez une offre ci-dessous ou une ligne libre.'}</td></tr>
          )}
          {lignes.map((l, i) => (
            <tr key={i} className="border-b border-rule align-top last:border-b-0">
              <td className="p-2">
                {lectureSeule ? <span className="block px-1 py-2 whitespace-pre-line">{l.designation}</span>
                  : <textarea rows={2} className={`${cellule} resize-y`} value={l.designation} onChange={e => modifier(i, 'designation', e.target.value)} placeholder="Ce que vous faites pour le client" aria-label={`Désignation, ligne ${i + 1}`} />}
              </td>
              <td className="p-2">
                {lectureSeule ? <span className="block px-1 py-2">{l.quantite}</span>
                  : <input inputMode="decimal" className={cellule} value={l.quantite} onChange={e => modifier(i, 'quantite', e.target.value)} aria-label={`Quantité, ligne ${i + 1}`} />}
              </td>
              <td className="p-2">
                {lectureSeule ? <span className="block px-1 py-2 whitespace-nowrap">{euros(nombre(l.prix_unitaire))}</span>
                  : <span className="flex items-center gap-1"><input inputMode="decimal" className={cellule} value={l.prix_unitaire} onChange={e => modifier(i, 'prix_unitaire', e.target.value)} placeholder="0" aria-label={`Prix unitaire en euros, ligne ${i + 1}`} /><span className="text-muted">€</span></span>}
              </td>
              <td className="p-2 py-4 text-right font-medium whitespace-nowrap tabular-nums">{euros(nombre(l.quantite) * nombre(l.prix_unitaire))}</td>
              {!lectureSeule && (
                <td className="p-2 text-center">
                  <button type="button" onClick={() => onChange(lignes.filter((_, j) => j !== i))} className="min-h-11 min-w-11 cursor-pointer rounded text-xl leading-none text-muted hover:text-error" aria-label={`Retirer la ligne ${i + 1}`} title="Retirer la ligne">×</button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-rule bg-paper-2">
            <td colSpan={3} className="p-3 text-right font-semibold">Total</td>
            <td className="p-3 text-right text-base font-semibold whitespace-nowrap tabular-nums">{euros(totalDe(lignes))}</td>
            {!lectureSeule && <td />}
          </tr>
        </tfoot>
      </table>
      {!lectureSeule && (
        <div className="flex flex-wrap items-center gap-2 border-t border-rule p-3">
          <button type="button" className={petit} onClick={() => ajouter()}>+ Ligne libre</button>
          {offres && <span className="ml-1 text-sm text-muted">Offres d’Axion :</span>}
          {offres && OFFRES.map(o => (
            <button key={o.bouton} type="button" className={petit} onClick={() => ajouter({ designation: o.designation, quantite: '1', prix_unitaire: String(o.prix_unitaire) })}>+ {o.bouton}</button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Avertit avant de fermer l'onglet si des modifications ne sont pas enregistrées. */
export function useAvantDeQuitter(actif) {
  useEffect(() => {
    if (!actif) return
    const f = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [actif])
}

export default function EditionDevis() {
  const [params] = useSearchParams()
  const id = params.get('id')
  const { lien, aller } = useAdresse()
  const [donnees, setDonnees] = useState(null) // { doc, entreprise }
  const [erreurChargement, setErreurChargement] = useState('')
  const [form, setForm] = useState(null)       // { lignes, validite_jours, acompte_pct, notes }
  const [modifie, setModifie] = useState(false)
  const [message, setMessage] = useState(null) // { tone, texte, lien? }
  const [erreurs, setErreurs] = useState({})
  const [enCours, setEnCours] = useState(false)
  const [fenetre, setFenetre] = useState(null) // envoyer | accepter | refuser | supprimer | facture
  const [erreurFenetre, setErreurFenetre] = useState('')
  const [raison, setRaison] = useState('')
  useAvantDeQuitter(modifie)

  function charger() {
    setErreurChargement('')
    return crm.get('/devis/' + id).then(r => {
      const d = deballer(r, 'devis')
      setDonnees(d)
      setForm({ lignes: versEdition(d.doc.lignes), validite_jours: String(d.doc.validite_jours ?? 30), acompte_pct: String(d.doc.acompte_pct ?? 30), notes: d.doc.notes ?? '' })
      setModifie(false)
    }).catch(e => setErreurChargement(e.message))
  }
  useEffect(() => { setDonnees(null); setMessage(null); charger() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (erreurChargement) return (
    <Alert>
      <p>Impossible d’ouvrir ce devis : {erreurChargement}</p>
      <p className="mt-3 flex flex-wrap gap-3"><button type="button" className={petit} onClick={charger}>Réessayer</button><Link className={petit} to={lien({ vue: 'devis' })}>Retour aux devis</Link></p>
    </Alert>
  )
  if (!donnees || !form) return <Chargement />

  const { doc, entreprise } = donnees
  const brouillon = doc.statut === 'brouillon'
  const total = brouillon ? totalDe(form.lignes) : Number(doc.total) || totalDe(versEdition(doc.lignes))
  const acomptePct = brouillon ? nombre(form.acompte_pct) : Number(doc.acompte_pct) || 0
  const changer = (cle, v) => { setForm(f => ({ ...f, [cle]: v })); setModifie(true); setMessage(null) }
  const entrepriseId = doc.entreprise_id ?? entreprise?.id
  const nom = entreprise?.nom || nomEntreprise(doc)
  const ouvrir = f => { setErreurFenetre(''); setFenetre(f) }
  const lignesValides = versServeur(form.lignes).length > 0

  async function enregistrer(silencieux = false) {
    setEnCours(true); setErreurs({})
    try {
      await crm.put('/devis/' + id, {
        lignes: versServeur(form.lignes), validite_jours: Math.round(nombre(form.validite_jours)) || 30,
        acompte_pct: Math.round(nombre(form.acompte_pct)), notes: form.notes,
      })
      setModifie(false)
      if (!silencieux) { setMessage({ tone: 'ok', texte: 'Devis enregistré.' }); await charger() }
      return true
    } catch (e) {
      setErreurs(e.champs || {}); setMessage({ tone: 'error', texte: `Enregistrement impossible : ${e.message}` })
      return false
    } finally { setEnCours(false) }
  }

  async function action(chemin, corps, succes) {
    setEnCours(true); setErreurFenetre('')
    try {
      if (brouillon && modifie && !(await enregistrer(true))) { setFenetre(null); return }
      const r = await crm.post(`/devis/${id}/${chemin}`, corps)
      setFenetre(null)
      setMessage(succes(r))
      await charger()
    } catch (e) { setErreurFenetre(e.message) } finally { setEnCours(false) }
  }

  async function supprimer() {
    setEnCours(true); setErreurFenetre('')
    try { await crm.del('/devis/' + id); setModifie(false); aller({ vue: 'devis' }) }
    catch (e) { setErreurFenetre(e.message); setEnCours(false) }
  }

  async function creerFacture() {
    setEnCours(true); setErreurFenetre('')
    try {
      const r = await crm.post('/factures', { entreprise_id: entrepriseId, devis_id: doc.id, nature: acomptePct > 0 ? 'solde' : 'simple' })
      const fid = idCree(r, 'facture')
      aller(fid ? { vue: 'factures', id: fid } : { vue: 'factures', statut: 'brouillon' })
    } catch (e) { setErreurFenetre(e.message); setEnCours(false) }
  }

  const factures = Array.isArray(doc.factures) ? doc.factures : []

  return (
    <div>
      <Link to={lien({ vue: 'devis' })} className="inline-flex min-h-11 items-center text-pen underline-offset-4 hover:underline">← Tous les devis</Link>
      <EnTete titre={doc.numero ? `Devis ${doc.numero}` : 'Devis en brouillon'}
        aide={<>Pour <Link className="text-pen underline underline-offset-4" to={lien({ vue: 'entreprises', id: entrepriseId })}>{nom}</Link>{doc.date && <> · {dateCourte(doc.date)}</>}</>}>
        <a href={lien({ vue: 'imprimer', sorte: 'devis', id })} target="_blank" rel="noopener" className={btn.ghost}>Aperçu et PDF<span className="sr-only"> (nouvel onglet)</span></a>
        {brouillon && <button type="button" className={btn.ghost} onClick={() => enregistrer()} disabled={enCours || !modifie}>{modifie ? 'Enregistrer' : 'Enregistré'}</button>}
        {brouillon && <button type="button" className={btn.primary} onClick={() => ouvrir('envoyer')} disabled={enCours || !lignesValides}>Envoyer…</button>}
        {doc.statut === 'envoyé' && <button type="button" className={btn.ghost} onClick={() => { setRaison(''); ouvrir('refuser') }}>Refusé…</button>}
        {doc.statut === 'envoyé' && <button type="button" className={btn.primary} onClick={() => ouvrir('accepter')}>Accepté…</button>}
        {doc.statut === 'accepté' && <button type="button" className={btn.primary} onClick={() => ouvrir('facture')}>Créer la facture</button>}
      </EnTete>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Pastille ton={TON_DEVIS[doc.statut]}>{doc.statut}</Pastille>
        {estExpire(doc) && <Pastille ton="rouge">validité dépassée</Pastille>}
        {doc.envoye_le && <span className="text-muted">Envoyé le {dateCourte(doc.envoye_le)}</span>}
        {brouillon && modifie && <span className="font-medium text-error">Modifications non enregistrées</span>}
        {!brouillon && <span className="text-muted">Ce devis n’est plus modifiable : il a déjà été envoyé.</span>}
      </div>

      {message && (
        <Alert tone={message.tone}>
          {message.texte}
          {message.lien && <> <Link className="font-semibold underline underline-offset-4" to={message.lien.to}>{message.lien.texte}</Link></>}
        </Alert>
      )}
      {brouillon && !lignesValides && <Alert tone="info">Ajoutez au moins une ligne pour pouvoir envoyer ce devis.</Alert>}

      <EditionLignes lignes={brouillon ? form.lignes : versEdition(doc.lignes)} lectureSeule={!brouillon} onChange={l => changer('lignes', l)} />

      <div className={`${card} mt-4 p-5`}>
        {brouillon ? (
          <div className="grid gap-x-6 sm:grid-cols-2">
            <Field id="devis-validite" label="Validité du devis (jours)" error={erreurs.validite_jours}
              hint={`Valable jusqu’au ${dateCourte(ajouterJours(doc.date, nombre(form.validite_jours) || 30))}. 30 jours est l’usage.`}>
              <input id="devis-validite" inputMode="numeric" className={input} value={form.validite_jours} onChange={e => changer('validite_jours', e.target.value)} />
            </Field>
            <Field id="devis-acompte" label="Acompte à la commande (%)" error={erreurs.acompte_pct}
              hint={acomptePct > 0 ? `Soit ${euros(total * acomptePct / 100)}. Une facture d’acompte sera préparée quand le devis sera accepté.` : 'Pas d’acompte.'}>
              <input id="devis-acompte" inputMode="numeric" className={input} value={form.acompte_pct} onChange={e => changer('acompte_pct', e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <Field id="devis-notes" label="Remarques (imprimées sur le devis)" error={erreurs.notes} hint="Facultatif : délais, ce qui est inclus ou non…">
                <textarea id="devis-notes" rows={3} className={`${input} resize-y`} value={form.notes} onChange={e => changer('notes', e.target.value)} />
              </Field>
            </div>
          </div>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-muted">Valable jusqu’au</dt><dd className="font-medium">{dateCourte(ajouterJours(doc.date, doc.validite_jours ?? 30))}</dd></div>
            <div><dt className="text-muted">Acompte</dt><dd className="font-medium">{acomptePct > 0 ? `${acomptePct} % soit ${euros(total * acomptePct / 100)}` : 'Aucun'}</dd></div>
            <div><dt className="text-muted">Total</dt><dd className="font-medium tabular-nums">{euros(total)}</dd></div>
            {doc.notes && <div className="sm:col-span-3"><dt className="text-muted">Remarques</dt><dd className="whitespace-pre-line">{doc.notes}</dd></div>}
          </dl>
        )}
      </div>

      {factures.length > 0 && (
        <section aria-labelledby="devis-factures" className={`${card} mt-4 p-5`}>
          <h3 id="devis-factures" className="mb-2 font-medium">Factures de ce devis</h3>
          <ul className="divide-y divide-rule text-sm">
            {factures.map(f => (
              <li key={f.id} className="flex min-h-11 flex-wrap items-center gap-2 py-1">
                <Link className="font-medium text-pen underline-offset-4 hover:underline" to={lien({ vue: 'factures', id: f.id })}>{f.numero || 'Brouillon'}</Link>
                <span className="text-muted">{NATURES[f.nature] ?? 'Facture'}</span>
                <Pastille ton={TON_FACTURE[f.statut]}>{f.statut}</Pastille>
                <span className="ml-auto font-medium tabular-nums">{euros(f.total)}</span>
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

      {fenetre === 'envoyer' && (
        <Confirmation titre="Envoyer ce devis ?" libelle="Oui, le marquer envoyé" enCours={enCours} erreur={erreurFenetre} onFermer={() => setFenetre(null)}
          onConfirmer={() => action('envoyer', {}, () => ({ tone: 'ok', texte: 'Devis numéroté et marqué comme envoyé. Ouvrez « Aperçu et PDF » pour l’enregistrer, puis envoyez-le au client.' }))}>
          <p>Le devis de <strong>{euros(total)}</strong> pour <strong>{nom}</strong> va recevoir son numéro définitif et ne pourra plus être modifié.</p>
          <p className="text-muted">Aucun e-mail ne part d’ici : après cette étape, enregistrez le PDF et envoyez-le vous-même.</p>
        </Confirmation>
      )}
      {fenetre === 'accepter' && (
        <Confirmation titre="Le client a accepté ?" libelle="Oui, devis accepté" enCours={enCours} erreur={erreurFenetre} onFermer={() => setFenetre(null)}
          onConfirmer={() => action('accepter', {}, r => {
            const fa = r?.facture_acompte?.id
            return fa ? { tone: 'ok', texte: 'Devis accepté. La facture d’acompte est prête en brouillon.', lien: { to: lien({ vue: 'factures', id: fa }), texte: 'Ouvrir la facture d’acompte' } }
              : { tone: 'ok', texte: acomptePct > 0 ? 'Devis accepté. La facture d’acompte est prête en brouillon dans Factures.' : 'Devis accepté. Vous pouvez maintenant créer la facture.' }
          })}>
          <p>Le devis passe en « accepté », l’affaire liée passe en « gagné » et {nom} devient client.</p>
          {acomptePct > 0 && <p>Une facture d’acompte de {euros(total * acomptePct / 100)} sera préparée en brouillon.</p>}
          <p className="text-muted">Ce choix est définitif.</p>
        </Confirmation>
      )}
      {fenetre === 'refuser' && (
        <Modale titre="Le client a refusé ?" onFermer={() => setFenetre(null)}>
          {erreurFenetre && <Alert>{erreurFenetre}</Alert>}
          <p className="mb-4">Le devis passe en « refusé » et l’affaire liée en « perdu ». Ce choix est définitif.</p>
          <Field id="devis-raison" label="Pourquoi ? (facultatif)" hint="Prix, délai, a choisi quelqu’un d’autre… Utile pour la suite.">
            <textarea id="devis-raison" rows={3} className={`${input} resize-y`} value={raison} onChange={e => setRaison(e.target.value)} autoFocus />
          </Field>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" className={btn.ghost} onClick={() => setFenetre(null)}>Annuler</button>
            <button type="button" className={boutonDanger} disabled={enCours} onClick={() => action('refuser', { raison: raison.trim() }, () => ({ tone: 'ok', texte: 'Devis noté comme refusé.' }))}>{enCours ? 'Un instant…' : 'Oui, devis refusé'}</button>
          </div>
        </Modale>
      )}
      {fenetre === 'supprimer' && (
        <Confirmation titre="Supprimer ce brouillon ?" libelle="Supprimer" danger enCours={enCours} erreur={erreurFenetre} onConfirmer={supprimer} onFermer={() => setFenetre(null)}>
          <p>Le brouillon sera effacé définitivement.</p>
        </Confirmation>
      )}
      {fenetre === 'facture' && (
        <Confirmation titre="Créer la facture ?" libelle="Créer la facture" enCours={enCours} erreur={erreurFenetre} onConfirmer={creerFacture} onFermer={() => setFenetre(null)}>
          <p>{acomptePct > 0
            ? 'Une facture de solde (le reste à payer après l’acompte) va être préparée en brouillon. Vous pourrez la vérifier avant de l’émettre.'
            : 'Une facture va être préparée en brouillon à partir de ce devis. Vous pourrez la vérifier avant de l’émettre.'}</p>
        </Confirmation>
      )}
    </div>
  )
}

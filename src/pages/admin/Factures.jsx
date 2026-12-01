// Factures : liste filtrable avec totaux et ce qui reste à encaisser, création depuis une entreprise
// (?vue=factures&entreprise=ID l'ouvre directement).
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { btn } from '../../components/ui'
import { Alert, card, input } from '../../espace/ui'
import { crm, euros, dateCourte, Modale, Pastille, Vide, TON_FACTURE } from '../../espace/crm'
import { Chargement, ChoixEntreprise, EnTete, ErreurChargement, FiltreStatuts, aujourdhui, enTableau, idCree, nomEntreprise, somme, useAdresse } from './Devis'
import { NATURES } from './EditionDevis'

const STATUTS = ['brouillon', 'émise', 'payée', 'annulée']
export const enRetard = f => f.statut === 'émise' && f.nature !== 'avoir' && f.echeance && String(f.echeance).slice(0, 10) < aujourdhui()

function NouvelleFacture({ depart, onFermer, onCree }) {
  const [entreprise, setEntreprise] = useState(depart?.entreprise ?? null)
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)
  async function creer() {
    setEnCours(true); setErreur('')
    try { onCree(idCree(await crm.post('/factures', { entreprise_id: entreprise.id, nature: 'simple' }), 'facture')) }
    catch (e) { setErreur(e.message); setEnCours(false) }
  }
  return (
    <Modale titre="Nouvelle facture" onFermer={onFermer}>
      {erreur && <Alert>{erreur}</Alert>}
      <p className="mb-4 text-sm text-muted">Pour une prestation sans devis (le suivi mensuel, par exemple). Pour un projet avec devis, ouvrez plutôt le devis accepté et cliquez sur « Créer la facture » : l’acompte et le solde y sont calculés.</p>
      <p className="mb-2 font-medium">Pour quelle entreprise ?</p>
      <ChoixEntreprise valeur={entreprise} onChoisir={setEntreprise} />
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className={btn.ghost} onClick={onFermer}>Annuler</button>
        <button type="button" className={btn.primary} onClick={creer} disabled={!entreprise || enCours}>{enCours ? 'Création…' : 'Créer la facture'}</button>
      </div>
    </Modale>
  )
}

export default function Factures() {
  const [params] = useSearchParams()
  const { lien, aller } = useAdresse()
  const [factures, setFactures] = useState(null)
  const [erreur, setErreur] = useState('')
  const [q, setQ] = useState('')
  const [nouvelle, setNouvelle] = useState(null)
  const statut = STATUTS.includes(params.get('statut')) ? params.get('statut') : ''
  const entrepriseDemandee = Number(params.get('entreprise')) || null

  function charger() {
    setErreur('')
    crm.get('/factures').then(r => setFactures(enTableau(r, 'factures'))).catch(e => setErreur(e.message))
  }
  useEffect(charger, [])

  // Ouverture directe depuis une fiche entreprise : ?vue=factures&entreprise=12
  useEffect(() => {
    if (!entrepriseDemandee) return
    let annule = false
    crm.get('/entreprises/' + entrepriseDemandee)
      .then(r => { if (!annule) setNouvelle({ entreprise: { id: entrepriseDemandee, nom: (r.entreprise ?? r).nom } }) })
      .catch(() => { if (!annule) setNouvelle({}) })
    return () => { annule = true }
  }, [entrepriseDemandee])

  const fermer = () => { setNouvelle(null); if (entrepriseDemandee) aller({ vue: 'factures', statut }, { replace: true }) }

  const visibles = useMemo(() => {
    if (!factures) return []
    const t = q.trim().toLowerCase()
    return factures
      .filter(f => !statut || f.statut === statut)
      .filter(f => !t || `${f.numero ?? ''} ${nomEntreprise(f)}`.toLowerCase().includes(t))
  }, [factures, statut, q])

  const aEncaisser = (factures || []).filter(f => f.statut === 'émise' && f.nature !== 'avoir')
  const retards = aEncaisser.filter(enRetard)

  return (
    <div>
      <EnTete titre="Factures" aide="Préparez la facture en brouillon, émettez-la (elle reçoit son numéro définitif), puis notez le paiement.">
        <button type="button" className={btn.primary} onClick={() => setNouvelle({})}>Nouvelle facture</button>
      </EnTete>
      {erreur && <ErreurChargement quoi="les factures" message={erreur} onReessayer={charger} />}
      {!factures && !erreur && <Chargement />}
      {factures && (
        <>
          {aEncaisser.length > 0 && (
            <p className="mb-4">
              À encaisser : <strong className="tabular-nums">{euros(somme(aEncaisser))}</strong> ({aEncaisser.length} facture{aEncaisser.length > 1 ? 's' : ''})
              {retards.length > 0 && <span className="ml-2 font-semibold text-error">dont {retards.length} en retard ({euros(somme(retards))})</span>}
            </p>
          )}
          <FiltreStatuts statuts={STATUTS} documents={factures} actif={statut} tons={TON_FACTURE}
            onChoisir={s => aller({ vue: 'factures', statut: s }, { replace: true })} />
          {factures.length > 5 && (
            <label className="mb-4 block max-w-sm">
              <span className="sr-only">Chercher une facture</span>
              <input type="search" className={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Client ou numéro…" />
            </label>
          )}
          {factures.length === 0 ? (
            <Vide titre="Aucune facture pour l’instant.">Elles se créent depuis un devis accepté, ou avec « Nouvelle facture ».</Vide>
          ) : visibles.length === 0 ? (
            <Vide titre="Aucune facture ne correspond à ce filtre." />
          ) : (
            <div className={`${card} overflow-x-auto`}>
              <table className="w-full min-w-[42rem] text-sm">
                <thead className="border-b border-rule text-left text-muted">
                  <tr><th className="p-3 font-medium">Numéro</th><th className="p-3 font-medium">Client</th><th className="p-3 font-medium">Date</th><th className="p-3 font-medium">Échéance</th><th className="p-3 font-medium">Statut</th><th className="p-3 text-right font-medium">Total</th></tr>
                </thead>
                <tbody>
                  {visibles.map(f => (
                    <tr key={f.id} className="border-b border-rule last:border-b-0 hover:bg-paper-2">
                      <td className="p-3">
                        <Link to={lien({ vue: 'factures', id: f.id })} className="font-medium text-pen underline-offset-4 hover:underline">{f.numero || 'Brouillon'}</Link>
                        {f.nature && f.nature !== 'simple' && <span className="block text-xs text-muted">{NATURES[f.nature] ?? f.nature}</span>}
                      </td>
                      <td className="p-3">{nomEntreprise(f)}</td>
                      <td className="p-3 whitespace-nowrap text-muted">{f.statut === 'brouillon' ? '' : dateCourte(f.date)}</td>
                      <td className="p-3 whitespace-nowrap text-muted">{f.statut === 'payée' ? `payée le ${dateCourte(f.payee_le)}` : f.statut === 'émise' ? dateCourte(f.echeance) : ''}</td>
                      <td className="p-3"><span className="flex flex-wrap gap-1"><Pastille ton={TON_FACTURE[f.statut]}>{f.statut}</Pastille>{enRetard(f) && <Pastille ton="rouge">en retard</Pastille>}</span></td>
                      <td className="p-3 text-right font-medium whitespace-nowrap tabular-nums">{euros(f.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t border-rule bg-paper-2"><td colSpan={5} className="p-3 text-right text-muted">Total affiché ({visibles.length})</td><td className="p-3 text-right font-semibold whitespace-nowrap tabular-nums">{euros(somme(visibles))}</td></tr></tfoot>
              </table>
            </div>
          )}
        </>
      )}
      {nouvelle && <NouvelleFacture depart={nouvelle} onFermer={fermer} onCree={id => { setNouvelle(null); if (id) aller({ vue: 'factures', id }); else { fermer(); charger() } }} />}
    </div>
  )
}

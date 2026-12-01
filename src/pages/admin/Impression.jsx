// Document A4 d'un devis ou d'une facture, à imprimer ou à « Enregistrer en PDF » depuis le navigateur.
// Adresse : ?vue=imprimer&sorte=devis|facture&id=… (affiché sans le cadre de l'administration).
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { btn } from '../../components/ui'
import { crm, euros } from '../../espace/crm'
import { ajouterJours, deballer, lireLignes, nombre, totalDe, useAdresse } from './Devis'
import { NATURES } from './EditionDevis'

const dateLongue = d => {
  if (!d) return ''
  const x = new Date(String(d).slice(0, 10) + 'T12:00:00')
  return Number.isNaN(x.getTime()) ? String(d) : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(x)
}
const MENTION_TVA = 'TVA non applicable, art. 293 B du CGI'
/** Phrase des Paramètres, sans point final (il est ajouté à l'affichage). */
const phrase = (texte, defaut) => String(texte || defaut).trim().replace(/\.$/, '')
// Le document garde toujours les couleurs claires du site (papier blanc), même en thème sombre.
const CLAIR = { '--c-paper': '#ffffff', '--c-paper-2': '#f3f5f9', '--c-ink': '#14213d', '--c-muted': '#56627d', '--c-rule': '#d9e0ec', '--c-error': '#b42318' }
// À l'impression, seul le document sort : en-tête, pied de page et boutons du site sont masqués.
const CSS_IMPRESSION = `@page { size: A4; margin: 14mm; }
@media print {
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  #contenu ~ * { display: none !important; }
  #document-a4, #document-a4 * { visibility: visible !important; }
  #document-a4 { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; padding: 0 !important; min-height: 0 !important; border: 0 !important; }
}`

function Bloc({ titre, children }) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{titre}</p>
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  )
}

export default function Impression() {
  const [params] = useSearchParams()
  const sorte = params.get('sorte')
  const id = params.get('id')
  const estDevis = sorte === 'devis'
  const { lien } = useAdresse()
  const [donnees, setDonnees] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    setDonnees(null); setErreur('')
    if (!['devis', 'facture'].includes(sorte) || !id) { setErreur('Adresse incomplète : le type de document ou son numéro manque.'); return }
    let annule = false
    ;(async () => {
      const r = await crm.get(`/${estDevis ? 'devis' : 'factures'}/${id}`)
      let { doc, entreprise, parametres } = deballer(r, estDevis ? 'devis' : 'facture')
      if (!parametres) parametres = await crm.get('/parametres').catch(() => ({}))
      if (!entreprise && doc.entreprise_id) entreprise = await crm.get('/entreprises/' + doc.entreprise_id).then(x => x.entreprise ?? x).catch(() => null)
      if (!annule) setDonnees({ doc, client: entreprise || {}, p: parametres || {} })
    })().catch(e => { if (!annule) setErreur(e.message) })
    return () => { annule = true }
  }, [sorte, id, estDevis])

  // Titre de l'onglet = nom proposé pour le fichier PDF
  useEffect(() => {
    if (!donnees) return
    const { doc, client } = donnees
    const avant = document.title
    document.title = [estDevis ? 'Devis' : (NATURES[doc.nature] ?? 'Facture'), doc.numero || 'brouillon', client.nom].filter(Boolean).join(' ')
    return () => { document.title = avant }
  }, [donnees, estDevis])

  const retour = lien(estDevis ? { vue: 'devis', id } : { vue: 'factures', id })

  if (erreur) return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <p className="rounded-md border-2 border-error bg-paper p-4 text-error" role="alert">Impossible d’afficher ce document : {erreur}</p>
      <p className="mt-4"><Link to={retour} className="inline-flex min-h-11 items-center text-pen underline underline-offset-4">← Retour</Link></p>
    </div>
  )
  if (!donnees) return <p className="px-4 py-16 text-center text-muted" role="status">Préparation du document…</p>

  const { doc, client, p } = donnees
  const lignes = lireLignes(doc.lignes)
  const total = doc.total != null && doc.total !== '' ? Number(doc.total) : totalDe(lignes)
  const brouillon = doc.statut === 'brouillon'
  const nature = doc.nature || 'simple'
  const titre = estDevis ? 'Devis' : (NATURES[nature] ?? 'Facture')
  const delai = Number(p.delai_paiement_jours) || 30
  const acomptePct = Number(doc.acompte_pct) || 0
  const validite = Number(doc.validite_jours) || 30
  const echeance = doc.echeance || (!estDevis && doc.date ? ajouterJours(doc.date, delai) : '')
  const villeClient = [client.code_postal, client.commune].filter(Boolean).join(' ')
  const adresseClient = client.adresse && villeClient && client.adresse.includes(villeClient) ? client.adresse : [client.adresse, villeClient].filter(Boolean).join('\n')
  const devisNumero = doc.devis?.numero || doc.devis_numero
  const ei = p.forme_juridique || 'EI'
  // Entrepreneur individuel : « EI » juste à côté du nom (prénom et nom du dirigeant, ou nom de l'entreprise à défaut)
  const identite = p.dirigeant ? `${p.dirigeant} ${ei}` : ''

  return (
    <div className="bg-paper-2 py-6 print:bg-paper print:py-0">
      <style>{CSS_IMPRESSION}</style>

      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <Link to={retour} className="inline-flex min-h-11 items-center text-pen underline-offset-4 hover:underline">← Retour</Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted">Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ».</span>
          <button type="button" onClick={() => window.print()} className={btn.primary}>Imprimer ou enregistrer en PDF</button>
        </div>
      </div>
      {brouillon && (
        <p className="mx-auto mb-4 max-w-[210mm] rounded-md border-2 border-error bg-paper px-4 py-2 text-sm text-error print:hidden" role="status">
          {estDevis ? 'Ce devis est un brouillon : il recevra son numéro quand vous cliquerez sur « Envoyer ».' : 'Cette facture est un brouillon : elle n’a aucune valeur tant qu’elle n’est pas émise. Ne l’envoyez pas au client.'}
        </p>
      )}

      <article id="document-a4" style={CLAIR} className="mx-auto min-h-[297mm] max-w-[210mm] bg-paper p-[14mm] text-ink shadow-float">
        <header className="flex flex-wrap justify-between gap-8">
          <div className="text-sm leading-relaxed">
            <p className="text-lg font-bold">{p.nom_entreprise ? (identite ? p.nom_entreprise : `${p.nom_entreprise} ${ei}`) : <span className="text-error">Nom de l’entreprise à remplir dans Paramètres</span>}</p>
            {identite && <p>{identite}</p>}
            {p.adresse && <p className="whitespace-pre-line">{p.adresse}</p>}
            {p.siret && <p>SIRET : {p.siret}</p>}
            {p.email && <p>{p.email}</p>}
            {p.telephone && <p>{p.telephone}</p>}
          </div>
          <div className="text-right">
            <h1 className="text-3xl font-bold tracking-tight uppercase">{titre}</h1>
            <p className="mt-1 text-sm font-semibold">{doc.numero ? `N° ${doc.numero}` : 'BROUILLON (non numéroté)'}</p>
            <dl className="mt-3 text-sm">
              <div><dt className="inline text-muted">Date : </dt><dd className="inline">{dateLongue(doc.date)}</dd></div>
              {estDevis && <div><dt className="inline text-muted">Valable jusqu’au : </dt><dd className="inline">{dateLongue(ajouterJours(doc.date, validite))}</dd></div>}
              {!estDevis && echeance && nature !== 'avoir' && <div><dt className="inline text-muted">Échéance : </dt><dd className="inline">{dateLongue(echeance)}</dd></div>}
              {!estDevis && doc.date_prestation && <div><dt className="inline text-muted">Prestation : </dt><dd className="inline">{doc.date_prestation}</dd></div>}
              {!estDevis && doc.facture_origine?.numero && <div><dt className="inline text-muted">Facture corrigée : </dt><dd className="inline">{doc.facture_origine.numero}</dd></div>}
              {!estDevis && devisNumero && <div><dt className="inline text-muted">Selon devis : </dt><dd className="inline">{devisNumero}</dd></div>}
            </dl>
          </div>
        </header>

        <section className="mt-10 flex justify-end">
          <div className="w-full max-w-[85mm] rounded-md border border-rule p-4">
            <Bloc titre="Client">
              <p className="font-semibold">{client.nom}</p>
              {adresseClient && <p className="whitespace-pre-line">{adresseClient}</p>}
              {client.siren && <p>SIREN : {client.siren}</p>}
            </Bloc>
          </div>
        </section>

        <table className="mt-10 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b-2 border-ink text-left">
              <th className="py-2 pr-2 font-semibold">Désignation</th>
              <th className="w-14 px-2 py-2 text-right font-semibold">Qté</th>
              <th className="w-28 px-2 py-2 text-right font-semibold">Prix unitaire</th>
              <th className="w-28 py-2 pl-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {lignes.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-muted">Aucune ligne.</td></tr>}
            {lignes.map((l, i) => (
              <tr key={i} className="break-inside-avoid border-b border-rule align-top">
                <td className="py-2 pr-2 whitespace-pre-line">{l.designation}</td>
                <td className="px-2 py-2 text-right">{String(l.quantite ?? 1).replace('.', ',')}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{euros(l.prix_unitaire)}</td>
                <td className="py-2 pl-2 text-right whitespace-nowrap">{euros(nombre(l.quantite) * nombre(l.prix_unitaire))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex break-inside-avoid justify-end">
          <div className="w-full max-w-[85mm] text-sm">
            <div className="flex justify-between border-b-2 border-ink py-2 text-base font-bold">
              <span>{nature === 'avoir' ? 'Total de l’avoir' : estDevis ? 'Total' : 'Total à payer'}</span>
              <span>{euros(total)}</span>
            </div>
            <p className="mt-1 text-right text-xs text-muted">{p.mention_tva || MENTION_TVA}</p>
            {estDevis && acomptePct > 0 && (
              <div className="mt-2 flex justify-between"><span>Acompte à la commande ({acomptePct} %)</span><span className="font-semibold">{euros(total * acomptePct / 100)}</span></div>
            )}
          </div>
        </div>

        {doc.notes && (
          <section className="mt-8 break-inside-avoid"><Bloc titre="Remarques"><p className="whitespace-pre-line">{doc.notes}</p></Bloc></section>
        )}

        <section className="mt-8 break-inside-avoid border-t border-rule pt-4 text-xs leading-relaxed text-muted">
          {estDevis ? (
            <>
              <p>Devis valable {validite} jours, jusqu’au {dateLongue(ajouterJours(doc.date, validite))}.</p>
              {acomptePct > 0
                ? <p>Un acompte de {acomptePct} % ({euros(total * acomptePct / 100)}) est demandé à l’acceptation du devis ; le solde est facturé à la fin de la prestation.</p>
                : <p>Aucun acompte demandé.</p>}
              <p>Paiement à {delai} jours à compter de la date de chaque facture{p.iban ? ', par virement' : ''}.</p>
            </>
          ) : nature === 'avoir' ? (
            <p>Cet avoir vient en déduction des sommes facturées précédemment.</p>
          ) : (
            <>
              {doc.statut === 'payée' && doc.payee_le && <p className="font-semibold text-ink">Facture acquittée le {dateLongue(doc.payee_le)}.</p>}
              <p>Paiement à {delai} jours, au plus tard le {echeance ? dateLongue(echeance) : `${delai}e jour après la date de facture`}. {p.escompte || 'Pas d’escompte pour paiement anticipé.'}</p>
              <p>{phrase(p.penalites_retard, 'Pénalités de retard : trois fois le taux d’intérêt légal')}.</p>
              <p>{phrase(p.indemnite_recouvrement, 'Indemnité forfaitaire pour frais de recouvrement : 40 €')}.</p>
              {p.iban && <p className="mt-2 text-sm text-ink">Paiement par virement : <span className="font-semibold">IBAN {p.iban}</span></p>}
            </>
          )}
        </section>

        {estDevis && (
          <section className="mt-10 flex break-inside-avoid justify-end">
            <div className="h-36 w-full max-w-[85mm] rounded-md border border-rule p-4 text-sm">
              <p className="font-semibold">Bon pour accord</p>
              <p className="text-xs text-muted">Date, nom et signature du client</p>
            </div>
          </section>
        )}
      </article>
    </div>
  )
}

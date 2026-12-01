import { Link } from 'react-router'
import { preparerDemande } from '../demande'
import { PageHeader, Section, CtaBand, btn, textLink, usePageMeta } from '../components/ui'
import { offers } from '../data'
import { tarifsFaq } from '../n8n'

export default function Tarifs() {
  usePageMeta('/tarifs')
  return (
    <>
      <PageHeader title="Tarifs de l’automatisation pour TPE, dès 150 €" note="Forfait, jamais à l’heure">
        Chez Axion Studio, l’audit de 30 minutes est gratuit. Un projet coûte à partir de 150 € au forfait, le suivi
        à partir de 250 € par mois, sans engagement. Le prix exact est fixé par écrit avant de commencer.
      </PageHeader>

      <Section note="3 formules">
        <div className="grid gap-6 lg:grid-cols-3">
          {offers.map(o => (
            <article key={o.name} className={`lift flex flex-col rounded-lg border bg-paper p-6 sm:p-8 ${o.featured ? 'border-2 border-pen' : 'border-rule'}`}>
              <h2 className="text-2xl leading-tight">{o.name}</h2>
              <p className="mt-4">
                {o.from && <span className="block text-sm text-muted">À partir de</span>}
                <span className="font-display text-[2.5rem] leading-none font-extrabold tabular-nums [font-stretch:85%]">{o.price}</span>
                <span className="block mt-1 text-sm text-muted">{o.unit}</span>
              </p>
              <p className="mt-4 leading-[1.6] text-muted">{o.text}</p>
              <ul className="mt-6 mb-8 border-t border-rule">
                {o.items.map(i => <li key={i} className="border-b border-rule py-3">{i}</li>)}
              </ul>
              <Link to="/contact/" onClick={() => preparerDemande(`Bonjour,\n\nJe m’intéresse à la formule ${o.name}. Mon besoin : `)} className={`${o.price === 'Offert' ? btn.primary : btn.ghost} mt-auto`}>{o.cta}</Link>
            </article>
          ))}
        </div>
        <div className="mt-10 max-w-[64ch] space-y-3 leading-[1.6] text-muted">
          <p className="font-sans font-medium text-ink">Prestations réservées aux professionnels : entreprises, indépendants, professions libérales et associations.</p>
          <p>TVA non applicable, article 293 B du CGI : le prix du devis est le prix que vous payez.
            Acompte et paiement détaillés dans les <Link to="/cgv/" className={textLink}>conditions générales de vente</Link>.</p>
        </div>
      </Section>

      <Section tone="alt" note="Questions sur les prix">
        <h2 className="text-[2rem] leading-tight">Questions fréquentes sur les tarifs</h2>
        <dl className="mt-8 max-w-3xl space-y-8 text-lg leading-[1.6]">
          {tarifsFaq.map(f => (
            <div key={f.q}>
              <dt className="text-xl leading-tight font-medium">{f.q}</dt>
              <dd className="mt-2 text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 text-lg">Vous utilisez n8n ? Voir aussi la page <Link to="/agence-n8n/" className={textLink}>agence n8n</Link>.</p>
      </Section>

      <CtaBand />
    </>
  )
}

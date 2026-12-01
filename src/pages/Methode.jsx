import { Link } from 'react-router'
import { PageHeader, textLink, standaloneLink, Section, SectionHead, CtaBand, usePageMeta } from '../components/ui'
import { steps, proposalSample as ps } from '../data'

export default function Methode() {
  usePageMeta('/methode')
  return (
    <>
      <PageHeader title="Comment ça se passe" note="4 étapes, prix fixé à l’étape 2">
        Un projet avec Axion Studio se déroule en quatre étapes, de l’audit gratuit au suivi. Vous validez chaque étape
        avant de passer à la suivante, et le prix est fixé avant de commencer.
      </PageHeader>

      <Section note="Ce que je fais, ce que vous faites">
        <ol className="border-t-2 border-ink">
          {steps.map((s, i) => (
            <li key={s.title} className="grid gap-3 border-b border-rule py-8 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] md:gap-10">
              <div>
                <p className="text-sm font-semibold text-pen">Étape {i + 1} · {s.duration}</p>
                <h2 className="mt-1 text-[2rem] leading-tight">{s.title}</h2>
              </div>
              <div className="max-w-[62ch]">
                <p className="text-lg leading-[1.6]">{s.text}</p>
                <p className="mt-3 text-lg leading-[1.6] text-muted"><span className="font-semibold text-ink">À vous : </span>{s.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8"><Link to="/a-propos/" className={standaloneLink}>Mes garanties et qui je suis</Link></p>
      </Section>

      <Section tone="alt" note="Ce que vous recevez à l’étape 2">
        <SectionHead title="À quoi ressemble une proposition">
          Un document d’une page, sans jargon : ce qui sera fait, en combien de temps et pour quel prix.
        </SectionHead>
        <article className="max-w-3xl rounded-xl border border-rule bg-paper">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-rule px-6 py-4">
            <h3 className="text-xl">Proposition d’automatisation</h3>
            <p className="text-sm text-muted">{ps.client}</p>
          </header>
          <dl className="px-6 py-2">
            {[
              ['Constat', ps.problem],
              ['Ce qui sera construit', <ul className="list-disc pl-5">{ps.solution.map(x => <li key={x}>{x}</li>)}</ul>],
              ['Outils utilisés', ps.tools],
              ['Délai', ps.delay],
              ['Prix', ps.price],
              ['Temps gagné estimé', <span className="marker rounded-sm px-1.5">{ps.gain}</span>],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-x-6 border-b border-rule py-3 last:border-0 sm:grid-cols-[170px_1fr]">
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="leading-[1.6]">{v}</dd>
              </div>
            ))}
          </dl>
        </article>
        <p className="mt-8 max-w-[62ch] text-lg leading-[1.6] text-muted">
          Ce qui fait varier le prix : <Link to="/blog/cout-automatisation-petite-entreprise/" className={textLink}>combien coûte une automatisation pour une petite entreprise</Link>.
        </p>
      </Section>

      <CtaBand />
    </>
  )
}

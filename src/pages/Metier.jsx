import { Link, useParams } from 'react-router'
import { PageHeader, Section, SectionHead, CtaBand, AuditLink, btn, standaloneLink, usePageMeta } from '../components/ui'
import { metiers } from '../data'
import { posts } from '../blog.js?meta'
import NotFound from './NotFound'

/** Page « Automatisation pour … » d'un métier (contenu dans data.js, tableau metiers).
 *  Ordre volontairement court : ce qu'on vous enlève, les tâches, un exemple, ce qui reste à vous, la FAQ. */
export default function Metier() {
  const { slug } = useParams()
  const m = metiers.find(x => x.slug === slug)
  usePageMeta(m ? `/automatisation/${slug}` : '/404')
  if (!m) return <NotFound />
  const autres = metiers.filter(x => x.slug !== slug)
  const lectures = (m.articles || []).map(a => posts.find(p => p.slug === a)).filter(Boolean)

  return (
    <>
      <PageHeader title={m.title} note={m.cible}>{m.reponse}</PageHeader>

      <Section note="Ce que vous n’aurez plus à faire">
        <SectionHead title="Les tâches qui se font seules">{m.probleme}</SectionHead>
        <ul className="grid gap-5 md:grid-cols-2">
          {m.taches.map(t => (
            <li key={t.titre} className="rounded-xl border border-rule bg-paper p-6">
              <h3 className="text-xl leading-tight">{t.titre}</h3>
              <p className="mt-2 leading-[1.6] text-muted">{t.texte}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-3xl leading-[1.6] text-muted">Vous gardez vos outils : {m.outils.join(', ')}.</p>
        <div className="mt-8">
          <AuditLink className={btn.primary} demande={`Bonjour,\n\nMon activité : ${m.nom.toLowerCase()}. La tâche qui me prend le plus de temps : `} />
        </div>
      </Section>

      <Section tone="alt" note="Un exemple pas à pas">
        <SectionHead title="Concrètement, comment ça se passe" />
        <ol className="max-w-3xl space-y-4">
          {m.etapes.map((e, i) => (
            <li key={e} className="grid grid-cols-[2.5rem_1fr] gap-3 text-lg leading-[1.6]">
              <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-pen font-sans text-base font-medium text-paper">{i + 1}</span>
              <span>{e}</span>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-3xl text-lg leading-[1.6]">
          Temps rendu, en ordre de grandeur : <strong>{m.exemple.gain}</strong>. On le vérifie ensemble pendant l’audit.
        </p>
      </Section>

      <Section note="Ce qui reste à vous">
        <SectionHead title="Ce que vous gardez en main">
          L’automatisation fait les tâches répétitives. Les décisions restent les vôtres :
        </SectionHead>
        <ul className="max-w-3xl list-disc space-y-2 pl-6 text-lg leading-[1.6] marker:text-pen">
          {m.limites.map(l => <li key={l}>{l}</li>)}
        </ul>
      </Section>

      <Section tone="alt" note="Questions fréquentes">
        <SectionHead title="Vos questions" />
        <div className="max-w-3xl border-t-2 border-ink">
          {m.faq.map(f => (
            <details key={f.q} className="group border-b border-rule">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-xl leading-tight font-medium hover:text-pen [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden="true" className="shrink-0 text-2xl leading-none text-pen transition-transform duration-150 group-open:rotate-45">+</span>
              </summary>
              <p className="faq-a max-w-[62ch] pb-6 text-lg leading-[1.6] text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <Section note="Pour aller plus loin">
        {lectures.length > 0 && (
          <>
            <SectionHead title="À lire sur le blog" />
            <ul className="mb-12 grid gap-5 md:grid-cols-2">
              {lectures.map(p => (
                <li key={p.slug} className="lift rounded-lg border border-rule bg-paper p-6">
                  <p className="text-sm text-muted">{p.category}</p>
                  <Link to={`/blog/${p.slug}/`} className="mt-1 block text-xl leading-tight font-medium text-ink no-underline hover:text-pen">{p.title}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <SectionHead title="Les autres métiers" />
        <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {autres.map(x => <li key={x.slug}><Link to={`/automatisation/${x.slug}/`} className={standaloneLink}>{x.nom}</Link></li>)}
        </ul>
      </Section>

      <CtaBand />
    </>
  )
}

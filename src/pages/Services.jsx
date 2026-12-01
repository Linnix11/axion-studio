import { Link } from 'react-router'
import { PageHeader, Section, SectionHead, CtaBand, AuditLink, btn, textLink, usePageMeta } from '../components/ui'
import { services, tools, metiers } from '../data'

// Un lien vers le blog sous certains services (maillage interne).
const lectures = {
  agenda: ['Pour une équipe de plusieurs intervenants : ', '/blog/planning-equipe-automatiser/', 'organiser le planning de la semaine sans Excel'],
  ia: ['Avant d’installer un assistant sur votre site : ', '/blog/chatbot-site-tpe-utile-ou-gadget/', 'un chatbot sur le site d’une TPE, utile ou gadget ?'],
  'sites-web': ['Des exemples : ', '/realisations/', 'mes réalisations et concepts de sites vitrine'],
}

export default function Services() {
  usePageMeta('/services')
  return (
    <>
      <PageHeader title="Services d’automatisation et d’IA pour TPE et PME" note={`${services.length} services, au forfait`}>
        Axion Studio propose cinq services aux TPE, PME et indépendants, partout en France. Chacun est au forfait, dès
        150 €, après un audit gratuit de 30 minutes.
      </PageHeader>

      {/* En un coup d’œil : les 5 services, chacun mène à sa section (ancres utilisées par d’autres pages). */}
      <nav aria-label="Les services en bref" className="border-b border-rule">
        <ul className="mx-auto grid max-w-[1180px] gap-4 px-4 py-10 sm:grid-cols-2 md:px-8 lg:grid-cols-3">
          {services.map(s => (
            <li key={s.slug}>
              <a href={`#${s.slug}`} className="lift flex h-full flex-col rounded-xl border border-rule bg-paper p-5 text-ink no-underline hover:text-ink">
                <span className="text-lg leading-tight font-semibold">{s.simple}</span>
                <span className="mt-1 leading-[1.5] text-muted">{s.short}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {services.map((s, i) => (
        <Section key={s.slug} id={s.slug} tone={i % 2 ? 'alt' : 'paper'} note={`Service ${i + 1} sur ${services.length}`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-16">
            <div>
              <h2 className="text-[2rem] leading-tight md:text-[2.5rem]">{s.simple}</h2>
              <p className="mt-4 max-w-[52ch] text-lg leading-[1.6] text-muted">{s.intro}</p>
              <div className="mt-6 max-w-[52ch] border-l-4 border-pen pl-5">
                <p className="text-sm font-semibold text-pen">Exemple concret</p>
                <p className="mt-1 text-xl leading-[1.5]">{s.examples[0]}</p>
              </div>
              {lectures[s.slug] && (
                <p className="mt-6 max-w-[52ch] leading-[1.6] text-muted">
                  {lectures[s.slug][0]}<Link to={lectures[s.slug][1]} className={textLink}>{lectures[s.slug][2]}</Link>
                </p>
              )}
              <AuditLink className={`${btn.ghost} mt-6`} demande={`Bonjour,\n\nJe m’intéresse au service « ${s.title} ». Mon besoin : `}>Audit gratuit</AuditLink>
            </div>
            <div>
              <h3 className="border-b-2 border-ink pb-2 text-base font-medium">Ce qui est compris</h3>
              <ul className="mt-2">
                {s.includes.map(x => <li key={x} className="border-b border-rule py-3 leading-[1.5]">{x}</li>)}
              </ul>
            </div>
          </div>
        </Section>
      ))}

      <Section note={`${metiers.length} métiers`}>
        <SectionHead title="Par métier">
          Des exemples tirés de votre activité.
        </SectionHead>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metiers.map(m => (
            <li key={m.slug}>
              <Link to={`/automatisation/${m.slug}/`} className="lift flex h-full flex-col rounded-xl border border-rule bg-paper p-5 text-ink no-underline hover:text-ink">
                <span className="text-lg leading-tight font-semibold">{m.nom}</span>
                <span className="mt-1 text-sm leading-[1.5] text-muted">{m.cible}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="alt" note="Vos outils d’abord">
        <SectionHead title="Avec quels outils ?">
          Je pars de ceux que vous utilisez déjà. Par exemple :
        </SectionHead>
        <ul className="flex flex-wrap gap-2">
          {tools.map(t => <li key={t} className="rounded-md border border-rule bg-paper px-3 py-2">{t}</li>)}
        </ul>
        <p className="mt-8 max-w-[60ch] leading-[1.6] text-muted">
          Votre logiciel n’est pas dans la liste ? S’il permet d’exporter ses données ou de s’y
          connecter, il peut presque toujours être relié.{' '}
          <Link to="/contact/" className={textLink}>Posez-moi la question</Link>. Les automatisations sont le plus souvent
          construites avec n8n : voir la page <Link to="/agence-n8n/" className={textLink}>agence n8n</Link>.
        </p>
      </Section>

      <CtaBand />
    </>
  )
}

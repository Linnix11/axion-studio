import { Link } from 'react-router'
import { Container, Section, SectionHead, CtaBand, AuditLink, btn, eyebrow, standaloneLink, usePageMeta } from '../components/ui'
import TaskList from '../components/TaskList'
import { CheckIcon } from '../components/Icons'
import { services, useCases, steps, metiers, offers, company } from '../data'

// Accueil volontairement court : quoi, pour qui, combien, comment. Le détail est sur les autres pages
// (démonstration sur /exemples/, identité et garanties sur /a-propos/ et /methode/).
const heroFacts = ['Audit gratuit de 30 min', 'Sans engagement', 'Vous gardez tout']

export default function Home() {
  usePageMeta('/')
  return (
    <>
      <section className="border-b border-rule">
        <Container className="grid items-start gap-12 pt-14 pb-20 md:pt-20 md:pb-24 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
          <div className="intro lg:pt-4">
            <p className={eyebrow}>Pour les artisans, commerçants et indépendants</p>
            <h1 className="mt-3 text-[2.75rem] leading-[1.02] tracking-[-0.03em] sm:text-7xl lg:text-[5.25rem]">
              Vos tâches répétitives, faites sans vous.
            </h1>
            <p className="mt-6 max-w-[34rem] text-xl leading-[1.6] text-muted">
              Rendez-vous, devis, relances, factures, saisies : je fais faire ces tâches à vos logiciels.
              Vous gardez vos outils. Projets dès 150 €, prix fixé avant de commencer.
            </p>
            <div className="no-anim mt-8 flex flex-wrap gap-3">
              <AuditLink className={btn.primary} />
              <a href="#prix" className={btn.ghost}>Voir les prix</a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
              {heroFacts.map(f => (
                <li key={f} className="flex items-center gap-2 text-sm">
                  <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-ok text-paper"><CheckIcon className="size-3" /></span>{f}
                </li>
              ))}
            </ul>
          </div>
          <div className="intro-late">
            <TaskList />
            <p className="mt-3 text-sm text-muted">Touchez une tâche pour indiquer si elle peut être automatisée.</p>
          </div>
        </Container>
      </section>

      <Section tone="alt" note="Ce que je fais">
        <SectionHead title="Je vous libère de ces tâches" />
        <dl className="border-t-2 border-ink">
          {services.map(s => (
            <div key={s.slug} className="grid gap-2 border-b border-rule py-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-8">
              <dt className="text-2xl leading-tight font-medium">
                <Link to={`/services/#${s.slug}`} className="inline-flex min-h-11 items-center text-ink no-underline hover:text-pen">{s.simple || s.title}</Link>
              </dt>
              <dd className="max-w-[60ch] text-lg leading-[1.6] text-muted">{s.short}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-muted">Votre métier :</span>
          {metiers.map(m => <Link key={m.slug} to={`/automatisation/${m.slug}/`} className={standaloneLink}>{m.nom}</Link>)}
        </p>
        <p className="mt-2"><Link to="/services/" className={standaloneLink}>Voir le détail des services</Link></p>
      </Section>

      <Section id="prix" note="Au forfait, jamais à l’heure">
        <SectionHead title="Combien ça coûte">Le prix exact est écrit avant de commencer. TVA non applicable : le prix indiqué est celui que vous payez.</SectionHead>
        <ul className="grid gap-5 md:grid-cols-3">
          {offers.map(o => (
            <li key={o.name} className={`flex flex-col rounded-xl border bg-paper p-6 ${o.featured ? 'border-2 border-pen' : 'border-rule'}`}>
              <h3 className="text-xl leading-tight font-semibold">{o.name}</h3>
              <p className="mt-3">
                {o.from && <span className="block text-sm text-muted">À partir de</span>}
                <span className="font-display text-4xl leading-none font-extrabold tabular-nums [font-stretch:85%]">{o.price}</span>
                <span className="mt-1 block text-sm text-muted">{o.unit}</span>
              </p>
              <p className="mt-3 leading-[1.6] text-muted">{o.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6"><Link to="/tarifs/" className={standaloneLink}>Voir les tarifs en détail</Link></p>
      </Section>

      <Section tone="alt" note="4 étapes, prix fixé à l’étape 2">
        <SectionHead title="Comment ça se passe">
          Un seul interlocuteur : moi, {company.owner}, à {company.city}. Je fais l’audit, je construis et je réponds au téléphone.
        </SectionHead>
        <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-pen pt-5">
              <p className="text-sm font-semibold text-pen">Étape {i + 1} · {s.duration}</p>
              <h3 className="mt-2 text-xl leading-tight font-medium">{s.title}</h3>
              <p className="mt-2 leading-[1.6] text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 flex flex-wrap gap-x-6"><Link to="/methode/" className={standaloneLink}>Voir le déroulé en détail</Link><Link to="/a-propos/" className={standaloneLink}>Qui je suis</Link></p>
      </Section>

      <Section note={`3 cas types sur ${useCases.length}`}>
        <SectionHead title="Avant, après">Des cas types courants. Les gains sont des ordres de grandeur.</SectionHead>
        <div className="grid gap-5 md:grid-cols-3">
          {useCases.slice(0, 3).map(u => (
            <article key={u.task} className="lift flex flex-col rounded-xl border border-rule bg-paper p-6">
              <p className="font-display text-4xl leading-none font-extrabold tabular-nums [font-stretch:85%]">{u.gain.replace(' par semaine', '')}<span className="ml-1.5 font-sans text-sm font-medium text-muted">/ semaine</span></p>
              <p className="mt-3 text-sm text-muted">{u.sector}</p>
              <h3 className="mt-1 text-xl leading-tight font-semibold">{u.task}</h3>
              <p className="mt-4 leading-[1.6] text-muted line-through decoration-pen/60">{u.before}</p>
              <p className="mt-3 leading-[1.6]">{u.after}</p>
            </article>
          ))}
        </div>
        <p className="mt-8"><Link to="/exemples/" className={standaloneLink}>Voir les {useCases.length} exemples et une démonstration</Link></p>
      </Section>

      <CtaBand />
    </>
  )
}

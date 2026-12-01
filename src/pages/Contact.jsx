import { Link } from 'react-router'
import { PageHeader, Section, SectionHead, btn, usePageMeta } from '../components/ui'
import ContactForm from '../components/ContactForm'
import { company } from '../data'
import { contactFaq } from '../n8n'

export default function Contact() {
  usePageMeta('/contact')
  const infos = [
    ['E-mail', <a href={`mailto:${company.email}`} className="inline-flex min-h-11 items-center text-pen">{company.email.split('@')[0]}@<wbr />{company.email.split('@')[1]}</a>],
    ['Téléphone', <a href={`tel:${company.phoneHref}`} className="inline-flex min-h-11 items-center text-pen">{company.phone}</a>],
    ['Zone', `${company.city}, Île-de-France, et à distance partout en France`],
  ]
  return (
    <>
      <PageHeader title="Demandez votre audit gratuit de 30 minutes" note={`Réponse sous ${company.delai}`}>
        Dites-moi en quelques lignes la tâche qui vous fait perdre du temps. Je vous réponds sous {company.delai} pour
        fixer l’audit, par téléphone ou en visio.
      </PageHeader>
      <Section note="Audit gratuit, sans engagement">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 className="text-2xl leading-tight">Coordonnées</h2>
            <ul className="mt-4 border-t border-rule">
              {infos.map(([k, v]) => (
                <li key={k} className="grid min-h-13 grid-cols-[120px_1fr] items-center gap-3 border-b border-rule py-1">
                  <span className="text-sm text-muted">{k}</span><span className="min-w-0">{v}</span>
                </li>
              ))}
            </ul>
            <h2 className="mt-10 text-2xl leading-tight">Ce qui se passe ensuite</h2>
            <ol className="mt-4 space-y-3 text-lg leading-[1.6] text-muted">
              <li>1. Je vous réponds sous {company.delai} pour fixer l’audit.</li>
              <li>2. On parle 30 minutes de votre semaine. Je vous dis ce qui peut se faire tout seul, et ce qui n’en vaut pas la peine.</li>
              <li>3. Si vous le souhaitez, vous recevez un prix au forfait par écrit sous 72 heures. Sans engagement ni relance.</li>
            </ol>
          </div>
          {/* Sur mobile, le formulaire passe avant les coordonnées */}
          <div className="order-first lg:order-none">
            {company.rdv && (
              <div className="mb-8 rounded-xl border-2 border-pen bg-paper p-6">
                <h2 className="text-2xl leading-tight">Choisir un créneau</h2>
                <p className="mt-2 text-muted">Réservez directement l’audit gratuit de 30 minutes dans mon agenda.</p>
                <a href={company.rdv} target="_blank" rel="noopener" className={`${btn.primary} mt-4`}>Voir les créneaux libres</a>
                <p className="mt-4 text-sm text-muted">Ou décrivez votre besoin ci-dessous, je vous réponds sous {company.delai}.</p>
              </div>
            )}
            <ContactForm />
          </div>
        </div>
      </Section>

      <Section tone="alt" note="Avant de m’écrire">
        <SectionHead title="Questions fréquentes" />
        <dl className="max-w-3xl space-y-8 text-lg leading-[1.6]">
          {contactFaq.map(f => (
            <div key={f.q}>
              <dt className="text-xl leading-tight font-medium">{f.q}</dt>
              <dd className="mt-2 text-muted">
                {f.a.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
                  const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
                  return m ? <Link key={i} to={m[2]} className="text-pen underline underline-offset-4">{m[1]}</Link> : part
                })}
              </dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  )
}

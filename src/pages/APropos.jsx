import { Link } from 'react-router'
import { PageHeader, textLink, Section, SectionHead, CtaBand, usePageMeta } from '../components/ui'
import { IdentityCard, Guarantees } from '../components/Trust'
import { company } from '../data'

export default function APropos() {
  usePageMeta('/a-propos')
  return (
    <>
      <PageHeader title="À propos d’Axion Studio et de son fondateur" note="Un seul interlocuteur">
        {company.brand}, c’est une seule personne : moi, {company.owner}. Je fais l’audit, je construis vos
        automatisations et je réponds au téléphone.
      </PageHeader>
      <Section note="Le fondateur">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-16">
          <div className="max-w-[62ch]">
            <h2 className="text-[2rem] leading-tight md:text-[2.5rem]">Qui je suis</h2>
            <div className="mt-8 space-y-5 text-lg leading-[1.7]">
              <p>
                J’ai créé {company.brand} pour une raison simple : trop d’entreprises perdent des heures chaque semaine
                à recopier, relancer et classer à la main. C’est là que les erreurs arrivent : une facture oubliée, un
                client qu’on ne rappelle pas.
              </p>
              <p>
                Je pars des outils que vous utilisez déjà. Rien à réapprendre, rien de caché : chaque automatisation a
                son mode d’emploi et vous appartient.
              </p>
              <p>
                Je suis basé à Montlignon, dans le Val-d’Oise. Je me déplace en Île-de-France et je travaille à distance
                partout en France. Coordonnées complètes dans les{' '}
                <Link to="/mentions-legales/" className={textLink}>mentions légales</Link>.
              </p>
              <p>
                Vous utilisez déjà n8n ? Voir la page <Link to="/agence-n8n/" className={textLink}>agence n8n</Link>.
              </p>
            </div>
            <p className="mt-8 text-lg font-medium">{company.owner}</p>
            <p className="text-muted">Fondateur, {company.brand}</p>
          </div>
          <div className="self-start lg:sticky lg:top-24"><IdentityCard /></div>
        </div>
      </Section>
      <Section tone="alt" note="Pourquoi me faire confiance">
        <SectionHead title="Mes garanties" />
        <Guarantees />
      </Section>
      <CtaBand />
    </>
  )
}

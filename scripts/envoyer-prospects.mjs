// Envoie la prospection du Mac (~/Documents/Axion-prospection : prospects.csv, fiches/*.md, contacts/*.md, maquettes/*.json) dans le CRM
// en ligne (administration d'axionstudio.fr). Lancé par l'agent prospect-chef à la fin de chaque tournée, ou à la main :
//   node scripts/envoyer-prospects.mjs
// Sans doublon : un prospect déjà présent n'est pas recréé, un statut posé dans le CRM n'est pas écrasé, un « désinscrit » ne bouge plus.
// Maquettes personnalisées (maquettes/<siren>.json) : vérifiées par le CRM, qui dit lesquelles il refuse et pourquoi.
//
// Jeton : crm_import_token (réservé à cet import), rangé dans ~/.config/axion/crm-token (lisible par vous seul) et dans axion-config.php.
// Il n'est jamais affiché. Variables facultatives : AXION_PROSPECTION (dossier), AXION_CRM_URL (adresse de n8n.php).
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'
import { homedir } from 'node:os'

const DOSSIER = process.env.AXION_PROSPECTION || join(homedir(), 'Documents', 'Axion-prospection')
const URL_CRM = process.env.AXION_CRM_URL || 'https://axionstudio.fr/api/crm/n8n.php'
const FICHIER_JETON = join(homedir(), '.config', 'axion', 'crm-token')

function arreter(message) { console.error(message); process.exit(1) }

if (!existsSync(FICHIER_JETON)) arreter(`Jeton absent : créez ${FICHIER_JETON} (voir docs/prospection-sans-site.md, « Envoi automatique dans le CRM »).`)
if ((statSync(FICHIER_JETON).mode & 0o077) !== 0) arreter(`${FICHIER_JETON} est lisible par d'autres comptes : lancez  chmod 600 ${FICHIER_JETON}`)
const jeton = readFileSync(FICHIER_JETON, 'utf8').trim()
if (jeton.length < 32) arreter('Le jeton semble incomplet (moins de 32 caractères).')

const csvChemin = join(DOSSIER, 'prospects.csv')
if (!existsSync(csvChemin)) arreter(`Aucun fichier ${csvChemin} : rien à envoyer.`)

/** fiches/123456789.md → { "123456789": texte } */
function lireMd(sousDossier) {
  const d = join(DOSSIER, sousDossier)
  if (!existsSync(d)) return {}
  return Object.fromEntries(readdirSync(d).filter(f => /^\d{9}\.md$/.test(f)).map(f => [basename(f, '.md'), readFileSync(join(d, f), 'utf8')]))
}

/** maquettes/123456789.json → { "123456789": objet } ; un fichier illisible est signalé ici et n'est pas envoyé. */
const illisibles = []
function lireMaquettes() {
  const d = join(DOSSIER, 'maquettes')
  if (!existsSync(d)) return {}
  const out = {}
  for (const f of readdirSync(d).filter(f => /^\d{9}\.json$/.test(f))) {
    try { out[basename(f, '.json')] = JSON.parse(readFileSync(join(d, f), 'utf8')) }
    catch (e) { illisibles.push({ siren: basename(f, '.json'), raison: `JSON illisible (${e.message})` }) }
  }
  return out
}

const corps = { action: 'prospects', csv: readFileSync(csvChemin, 'utf8'), fiches: lireMd('fiches'), scripts: lireMd('contacts'), maquettes: lireMaquettes() }
let reponse
try {
  reponse = await fetch(URL_CRM, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Axion-Token': jeton },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(60000),
  })
} catch (e) { arreter(`Le CRM ne répond pas (${e.message}). Vérifiez la connexion internet.`) }

const r = await reponse.json().catch(() => ({}))
if (reponse.status === 401) arreter('Jeton refusé par le CRM : la valeur de crm_import_token dans axion-config.php doit être identique à ' + FICHIER_JETON + '.')
if (!reponse.ok || !r.ok) arreter(`Envoi refusé (HTTP ${reponse.status}) : ${r.message || r.error || 'erreur inconnue'}`)
console.log(`CRM en ligne : ${r.ajoutes} prospect(s) ajouté(s), ${r.mis_a_jour} mis à jour, ${r.inchanges} inchangé(s)` + (r.ignores ? `, ${r.ignores} ligne(s) ignorée(s)` : '') + '.')
const m = r.maquettes
if (m) {
  const refusees = [...illisibles, ...(m.refusees || [])]
  const nb = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
  const suite = [m.inchangees ? `${nb(m.inchangees, 'inchangée')}` : '', m.figees ? `${m.figees} figée${m.figees > 1 ? 's' : ''} (e-mail déjà parti)` : ''].filter(Boolean)
  console.log(`${nb(m.enregistrees, 'maquette')} enregistrée${m.enregistrees > 1 ? 's' : ''}` + (suite.length ? ` (${suite.join(', ')})` : '')
    + `, ${nb(refusees.length, 'refusée')}` + (refusees.length ? ' :' : '.'))
  for (const x of refusees) console.log(`  ${x.siren} ${x.raison}`)
}

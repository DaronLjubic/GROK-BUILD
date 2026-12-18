import type { Project } from './model'

export const baseline = {
  title: 'Café Flora',
  tagline: 'Specialty coffee, fresh pastries & slow mornings.',
  location: 'Vienna, Austria',
  button: 'Reserve a table',
  color: '#263a2d',
  sunday: '09:00 – 14:00',
  headlineScale: 1,
  showBooking: true,
  menuLabel: 'Explore menu',
  story:
    'We opened Flora in Vienna’s seventh district with a small oven, a second-hand espresso machine and a love of long breakfasts. We still bake each morning and brew every cup to order.',
}
export type Site = typeof baseline
export const labels: Record<keyof Site, string> = {
  title: 'Headline',
  tagline: 'Tagline',
  location: 'Location',
  button: 'Booking button',
  color: 'Brand color',
  sunday: 'Sunday hours',
  headlineScale: 'Headline scale',
  showBooking: 'Show booking button',
  menuLabel: 'Menu button',
  story: 'Our story',
}
export function currentVersion(p: Project) {
  return 3 + p.revisions.length
}
export function siteAt(p: Project, v = currentVersion(p)): Site {
  return v === 2 ? { ...baseline, sunday: 'Closed', showBooking: false } : p.revisions[v - 4] || baseline
}
export function changesTo(site: Site, proposal: unknown): Partial<Site> {
  const patch: Record<string, string | boolean | number> = {}
  if (typeof proposal !== 'object' || proposal === null) return patch
  for (const k of Object.keys(baseline) as (keyof Site)[]) {
    const value = (proposal as Site)[k]
    if (typeof value !== typeof baseline[k] || value === site[k]) continue
    if (k === 'headlineScale' && typeof value === 'number' && value >= 0.65 && value <= 1.35) patch[k] = value
    else if (k === 'showBooking' && typeof value === 'boolean') patch[k] = value
    else if (
      typeof value === 'string' &&
      value.trim() &&
      value.length <= (k === 'story' ? 950 : k === 'tagline' ? 170 : 55)
    )
      patch[k] = value.trim()
  }
  return patch
}
function hoursValid(hours: string) {
  if (hours === 'Closed') return true
  const m = hours.match(/^([01]\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]\d|2[0-3]):([0-5]\d)$/)
  return !!m && Number(m[1] + m[2]) < Number(m[3] + m[4])
}
export function checks(site: Site) {
  const color = /^#[0-9a-f]{6}$/i.test(site.color)
  function lightness(code: string) {
    return [1, 3, 5]
      .map((i) => parseInt(code.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
      .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0)
  }
  const contrast = (lightness('#fcf9f1') + 0.05) / (lightness(site.color) + 0.05)
  return [
    {
      label: 'Sunday hours · ' + site.sunday,
      valid: hoursValid(site.sunday),
      section: 'visit' as const,
      error: 'Enter Sunday hours like 09:00 – 14:00, or Closed.',
    },
    {
      label: site.showBooking ? 'Booking button · ' + site.button : 'Booking button hidden',
      valid: !site.showBooking || !!site.button.trim(),
      section: site.showBooking ? ('booking' as const) : ('home' as const),
      error: 'Provide a booking button label.',
    },
    {
      label: 'Homepage text and menu label',
      valid: [site.title, site.location, site.tagline, site.story, site.menuLabel].every(
        (v) => v.trim().length > 0,
      ),
      section: 'hero' as const,
      error: 'Complete all homepage text fields.',
    },
    {
      label: 'Text contrast · ' + contrast.toFixed(1) + ' to 1',
      valid: color && contrast >= 4.5,
      section: 'home' as const,
      error: 'Choose a darker brand color for readable text on the cream background.',
    },
  ]
}
export function revise(p: Project, site: Site) {
  const v = currentVersion(p) + 1
  return {
    revisions: [...p.revisions, site],
    approved: false,
    approver: undefined,
    tasks: p.tasks.map((t) =>
      t.cover === 'site'
        ? {
            ...t,
            stage: 2,
            detail:
              'Review version ' +
              v +
              ' of the client homepage. Compare it with the previous version and check the changes before approval.',
          }
        : t,
    ),
  }
}

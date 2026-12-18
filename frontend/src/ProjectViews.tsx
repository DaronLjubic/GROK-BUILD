import { ArrowRight, History } from 'lucide-react'
import './project-views.css'

type ProjectViewsProps = {
  projectName: string
  openPreview: (section: 'home' | 'visit' | 'booking') => void
  activity: { text: string; time: string }[]
}

const client = 'Lena Weber'
const agent = 'Dispatch AI'
const lead = 'Noah Kim'

const initialActivity = [
  {
    actor: client,
    text: 'requested a site update',
    detail:
      '“We’re open Sundays from 09:00 to 14:00. Can you add those hours and a ‘Reserve a table’ button?”',
    time: '10:24 AM',
  },
  {
    actor: agent,
    text: 'planned two changes',
    detail: 'Update Sunday hours and link the new button to the booking section.',
    time: '10:24 AM',
  },
  { actor: lead, text: 'approved the plan', time: '10:25 AM' },
  { actor: agent, text: 'built v3 from v2', time: '10:26 AM' },
  {
    actor: agent,
    text: 'ran both checks',
    detail: 'Sunday hours match the request. The button opens the booking section.',
    time: '10:26 AM',
  },
]

function Portrait({ actor }: { actor?: string }) {
  if (actor === agent) return <img className="pv-mark" src="./dispatch.svg" alt="" />
  if (!actor) return <History aria-hidden="true" size={18} />
  return <span aria-hidden="true" className={`avatar person-${actor === client ? 0 : 1}`} />
}

function Activity({ activity }: Pick<ProjectViewsProps, 'activity'>) {
  const events: { actor?: string; text: string; detail?: string; time: string }[] = [
    ...initialActivity,
    ...activity,
  ]

  return (
    <section aria-labelledby="pv-today">
      <h2 className="pv-day" id="pv-today">
        Today
      </h2>
      <ol className="pv-card pv-events">
        {events.map(({ actor, text, detail, time }, index) => (
          <li key={index}>
            <span className="pv-event-icon">
              <Portrait actor={actor} />
            </span>
            <div className="pv-event-body">
              <p>
                {actor && <strong>{actor} </strong>}
                {text}
              </p>
              {detail && <p className="pv-event-detail">{detail}</p>}
            </div>
            <time>{time}</time>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function ProjectViews({ openPreview, activity, projectName }: ProjectViewsProps) {
  return (
    <main className="pv-root">
      <div className="pv-content">
        <div className="pv-heading">
          <div>
            <h1>Activity</h1>
            <p>{projectName}</p>
          </div>
          <button type="button" className="pv-preview" onClick={() => openPreview('home')}>
            Open preview <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        <Activity activity={activity} />
      </div>
    </main>
  )
}

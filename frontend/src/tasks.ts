export const people = ['Lena Weber', 'Noah Kim', 'Mia Park', 'Alex Morgan', 'Nova', 'Atlas', 'Echo']
export const specialties = [
  'Client',
  'Project lead',
  'Designer',
  'Developer',
  'Frontend',
  'Backend',
  'Testing',
]
export const stages = ['To do', 'In progress', 'In review', 'Done']
export const tags = ['Design', 'Frontend', 'Backend', 'Testing', 'Content']
export const priorities = ['Low', 'Medium', 'High']
export type Task = {
  id: number
  title: string
  detail: string
  owner: number
  stage: number
  tag: string
  priority: number
  comments: string[]
  progress?: number
  cover?: 'site' | 'palette'
}
export const tasks: Task[] = [
  {
    id: 14,
    title: 'Design the mobile navigation',
    detail:
      'Keep the menu, story and location within reach on smaller screens. Make sure the reservation button stays visible.',
    owner: 2,
    stage: 0,
    tag: 'Design',
    priority: 2,
    comments: ['Can we keep the booking button outside the menu?', 'Yes, pin it next to the menu icon.'],
  },
  {
    id: 13,
    title: 'Set up email notifications',
    detail: 'Send a confirmation email after a successful reservation. Include date, time and party size.',
    owner: 5,
    stage: 0,
    tag: 'Backend',
    priority: 1,
    comments: [],
  },
  {
    id: 12,
    title: 'Write copy for the About page',
    detail: 'Ask the client for a short paragraph about the founders and their first year together.',
    owner: 0,
    stage: 0,
    tag: 'Content',
    priority: 0,
    comments: ['I can share the original brand notes.'],
  },
  {
    id: 11,
    title: 'Build the reservation form',
    detail: 'Add date, time and party size fields, then show a clear confirmation state.',
    owner: 4,
    stage: 1,
    tag: 'Frontend',
    priority: 2,
    progress: 65,
    comments: ['Include a way to edit the party size before confirming.'],
  },
  {
    id: 10,
    title: 'Connect the booking API',
    detail:
      'Check table availability before a reservation is confirmed. Show another available time when a slot is full.',
    owner: 5,
    stage: 1,
    tag: 'Backend',
    priority: 2,
    progress: 40,
    comments: ['Use local time for the opening hours.', 'Add an error state for unavailable tables.'],
  },
  {
    id: 9,
    title: 'Polish the mobile layout',
    detail: 'Verify the spacing, navigation and hero typography at phone and tablet sizes.',
    owner: 3,
    stage: 1,
    tag: 'Design',
    priority: 1,
    comments: [],
  },
  {
    id: 8,
    title: 'Review homepage updates',
    detail:
      'Review version 3 of the client homepage. Verify the Sunday hours and use the new reservation button in Preview.',
    owner: 0,
    stage: 2,
    tag: 'Frontend',
    priority: 2,
    cover: 'site',
    comments: [],
  },
  {
    id: 7,
    title: 'Run accessibility checks',
    detail: 'Check heading order, keyboard navigation and contrast on the landing page.',
    owner: 6,
    stage: 2,
    tag: 'Testing',
    priority: 1,
    comments: ['Make sure the focus ring is visible on the dark buttons.'],
  },
  {
    id: 6,
    title: 'Set up the project repository',
    detail: 'Prepare the React project and a shared development branch.',
    owner: 1,
    stage: 3,
    tag: 'Backend',
    priority: 1,
    comments: [],
  },
  {
    id: 5,
    title: 'Define the color palette',
    detail: 'Use a warm ivory background and deep green for navigation, headings and primary actions.',
    owner: 2,
    stage: 3,
    tag: 'Design',
    priority: 1,
    cover: 'palette',
    comments: ['These colors pair well with the new photos.'],
  },
  {
    id: 4,
    title: 'Update Sunday hours',
    detail: 'Show 09:00 to 14:00 on the homepage. Preserve the weekday and Saturday opening hours.',
    owner: 4,
    stage: 3,
    tag: 'Frontend',
    priority: 0,
    comments: [],
  },
]

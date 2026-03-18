import { eventBus } from './src/lib/event-bus.ts'

eventBus.broadcast('task.status_changed', {
  id: 24,
  status: 'in_progress',
  previous_status: 'assigned',
  updated_at: Math.floor(Date.now() / 1000)
})

console.log('Event broadcasted: task 24 assigned -> in_progress')

setTimeout(() => {
  eventBus.broadcast('task.status_changed', {
    id: 24,
    status: 'review',
    previous_status: 'in_progress',
    updated_at: Math.floor(Date.now() / 1000)
  })
  console.log('Event broadcasted: task 24 in_progress -> review')
}, 3000)

setTimeout(() => {
  eventBus.broadcast('task.status_changed', {
    id: 24,
    status: 'quality_review',
    previous_status: 'review',
    updated_at: Math.floor(Date.now() / 1000)
  })
  console.log('Event broadcasted: task 24 review -> quality_review')
}, 6000)

setTimeout(() => {
  eventBus.broadcast('task.status_changed', {
    id: 24,
    status: 'done',
    previous_status: 'quality_review',
    updated_at: Math.floor(Date.now() / 1000)
  })
  console.log('Event broadcasted: task 24 quality_review -> done')
  setTimeout(() => process.exit(0), 2000)
}, 9000)

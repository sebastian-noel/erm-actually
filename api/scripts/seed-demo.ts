import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import mongoose, { Types } from 'mongoose'
import { FocusSession } from '../src/models/focus-session.js'
import { Milestone } from '../src/models/milestone.js'
import { Task, type TaskStatus } from '../src/models/task.js'
import { User } from '../src/models/user.js'

// Use a dedicated local database independently of the API's configured URI.
const uri = 'mongodb://127.0.0.1:27017/erm_actually_demo'
const email = 'demo@ermactually.example'
const id = (number: number) => new Types.ObjectId(number.toString(16).padStart(24, '0'))
const owner = id(1)
const presentation = id(2)
const coursework = id(3)

async function seed() {
  const now = new Date()
  const date = (offset: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12)
  const password = randomBytes(18).toString('base64url')

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
  await User.init()
  await User.updateOne(
    { _id: owner, email },
    { $set: { displayName: 'Demo Student', passwordHash: await bcrypt.hash(password, 12), emailVerifiedAt: now } },
    { upsert: true, runValidators: true },
  )

  await Promise.all([
    Milestone.updateOne({ _id: presentation, owner },
      { $set: { title: 'Team presentation', dueAt: date(1) } }, { upsert: true, runValidators: true }),
    Milestone.updateOne({ _id: coursework, owner },
      { $set: { title: 'Coursework', dueAt: date(5) } }, { upsert: true, runValidators: true }),
  ])

  const tasks: { number: number; milestone: Types.ObjectId; title: string; status: TaskStatus; dueAt: Date | null }[] = [
    { number: 4, milestone: presentation, title: 'Rehearse the demo', status: 'todo', dueAt: date(-1) },
    { number: 5, milestone: presentation, title: 'Review the slides', status: 'in_progress', dueAt: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999) },
    { number: 6, milestone: presentation, title: 'Draft the slides', status: 'done', dueAt: date(-2) },
    { number: 7, milestone: coursework, title: 'Submit the lab', status: 'todo', dueAt: date(3) },
    { number: 8, milestone: coursework, title: 'Collect study notes', status: 'todo', dueAt: null },
  ]
  await Promise.all(tasks.map(({ number, ...task }) =>
    Task.updateOne({ _id: id(number), owner },
      { $set: { ...task, completedAt: task.status === 'done' ? date(-2) : null } },
      { upsert: true, runValidators: true }),
  ))

  await FocusSession.updateOne({ _id: id(9), owner }, {
    $set: {
      task: id(6), status: 'completed', active: false, targetSeconds: 1500,
      accumulatedMs: 1_500_000, lastStartedAt: null, completedAt: date(-1),
    },
  }, { upsert: true, runValidators: true })

  console.log('Demo data ready in erm_actually_demo.')
  console.log('Email:', email)
  console.log('Password:', password)
}

try {
  await seed()
} catch (error) {
  console.error('Demo seed failed. Check that local MongoDB is running on port 27017.', error)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}

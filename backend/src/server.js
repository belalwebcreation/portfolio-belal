import 'dotenv/config'
import bcrypt from 'bcryptjs'
import app from './app.js'
import { connectDB } from './config/db.js'
import { Role, User } from './models/index.js'

const port = process.env.PORT || 5000
const accessSecret = process.env.JWT_ACCESS_SECRET || ''
const refreshSecret = process.env.JWT_REFRESH_SECRET || ''
if (accessSecret.length < 32 || refreshSecret.length < 32 || accessSecret === refreshSecret) {
  console.error('Set distinct JWT_ACCESS_SECRET and JWT_REFRESH_SECRET values of at least 32 characters in backend/.env')
  process.exit(1)
}

async function seedAdmin() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = String(process.env.ADMIN_PASSWORD || '')
  if (!email || !password) {
    console.info('Admin auto-seed skipped: set ADMIN_EMAIL and ADMIN_PASSWORD to enable it.')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('ADMIN_EMAIL must be a valid email address')

  const role = await Role.findOneAndUpdate(
    { name: 'Super Admin' },
    { $set: { permissions: ['*'] }, $setOnInsert: { name: 'Super Admin' } },
    { upsert: true, new: true },
  )
  for (const name of ['Admin', 'Content Manager', 'Support Manager', 'Client', 'Coworker']) {
    await Role.findOneAndUpdate({ name }, { $setOnInsert: { name, permissions: [] } }, { upsert: true })
  }

  let user = await User.findOne({ email }).select('+passwordHash')
  if (!user) {
    user = await User.create({ name: 'Belal Hossain', email, passwordHash: await bcrypt.hash(password, 12), role: role.id })
  } else {
    user.role = role.id
    if (!user.name) user.name = 'Belal Hossain'
    // Keep an existing password; the explicit seed:admin command can rotate it.
    if (!user.passwordHash) user.passwordHash = await bcrypt.hash(password, 12)
    await user.save()
  }
  // Exactly one Super Admin: if ADMIN_EMAIL changed, demote the previous
  // holder(s) instead of leaving a second full-access account behind.
  const clientRole = await Role.findOne({ name: 'Client' })
  const coworkerRole = await Role.findOne({ name: 'Coworker' })
  if (clientRole) {
    await User.updateMany(
      { role: role.id, _id: { $ne: user.id }, accountType: 'coworker', coworkerStatus: 'approved' },
      { $set: { role: coworkerRole?.id || clientRole.id } },
    )
    await User.updateMany(
      { role: role.id, _id: { $ne: user.id } },
      { $set: { role: clientRole.id } },
    )
  }
  console.info('Super Admin ready')
}

connectDB(process.env.MONGODB_URI)
  .then(async () => {
    await seedAdmin()
    app.listen(port, () => console.info(`API on ${port}`))
  })
  .catch((error) => {
    console.error(error.message)
    process.exit(1)
  })

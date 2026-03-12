import { PrismaClient, Difficulty } from '../src/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import questions from '../src/content/questions.json'

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('DATABASE_URL is not set')

const adapter = new PrismaPg({ connectionString })
const db = new PrismaClient({ adapter })

async function main() {
  console.log('Seeding questions...')
  for (const q of questions) {
    // Cast difficulty string to the Difficulty enum — values in the JSON match exactly
    const data = { ...q, difficulty: q.difficulty as Difficulty }
    await db.question.upsert({
      where: { id: data.id },
      update: data,
      create: data,
    })
  }
  console.log(`Seeded ${questions.length} questions`)
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect())

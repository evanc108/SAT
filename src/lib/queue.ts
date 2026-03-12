import { Queue } from 'bullmq'

export const RESULTS_QUEUE = 'results'
export const SECTION_TIMEOUT_QUEUE = 'section-timeout'

// BullMQ bundles its own ioredis version — pass connection options directly
// rather than a shared Redis instance to avoid type mismatches.
const redisUrl = process.env.REDIS_URL

export const resultsQueue = redisUrl
  ? new Queue(RESULTS_QUEUE, { connection: { url: redisUrl } })
  : null

export const sectionTimeoutQueue = redisUrl
  ? new Queue(SECTION_TIMEOUT_QUEUE, { connection: { url: redisUrl } })
  : null

export interface ResultsJobData {
  sessionId: string
}

export interface SectionTimeoutJobData {
  sessionId: string
  sectionIndex: number
}

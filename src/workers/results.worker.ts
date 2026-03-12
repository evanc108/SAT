import { Worker } from 'bullmq'
import { logger } from '@/lib/logger'
import { RESULTS_QUEUE, SECTION_TIMEOUT_QUEUE } from '@/lib/queue'
import { computeResults } from '@/services/results.service'
import { submitSectionInternal } from '@/services/submit.service'
import type { ResultsJobData, SectionTimeoutJobData } from '@/lib/queue'

const redisUrl = process.env.REDIS_URL

if (!redisUrl) {
  logger.error('REDIS_URL not set — results worker cannot start')
  process.exit(1)
}

// Pass connection options directly — avoids ioredis version mismatch with BullMQ's bundled copy
const resultsWorker = new Worker<ResultsJobData>(
  RESULTS_QUEUE,
  async (job) => {
    logger.info({ jobId: job.id, sessionId: job.data.sessionId }, 'Processing results job')
    await computeResults(job.data.sessionId)
    logger.info({ jobId: job.id, sessionId: job.data.sessionId }, 'Results computed')
  },
  {
    connection: { url: redisUrl },
    concurrency: 5,
  }
)

const sectionTimeoutWorker = new Worker<SectionTimeoutJobData>(
  SECTION_TIMEOUT_QUEUE,
  async (job) => {
    const { sessionId, sectionIndex } = job.data
    logger.info({ jobId: job.id, sessionId, sectionIndex }, 'Processing section timeout job')
    await submitSectionInternal({ sessionId, sectionIndex, timedOut: true })
    logger.info({ jobId: job.id, sessionId, sectionIndex }, 'Section timeout handled')
  },
  {
    connection: { url: redisUrl },
    concurrency: 10,
  }
)

resultsWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Results job failed')
})

resultsWorker.on('error', (err) => {
  logger.error({ err }, 'Worker error')
})

sectionTimeoutWorker.on('failed', (job, err) => {
  logger.error({ jobId: job?.id, err }, 'Section timeout job failed')
})

sectionTimeoutWorker.on('error', (err) => {
  logger.error({ err }, 'Section timeout worker error')
})

logger.info('Results worker started')
logger.info('Section timeout worker started')

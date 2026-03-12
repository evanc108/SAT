import type {
  TestSession,
  Section,
  Question,
  QuestionResponse,
  Result,
} from '@/generated/prisma/client'

// Re-export Prisma enums
export { SessionStatus, SectionStatus, SectionType, Difficulty } from '@/generated/prisma/client'

// Full session with nested sections, responses, and questions
export type SessionWithSections = TestSession & {
  sections: SectionWithResponses[]
  result: Result | null
}

// Section with its question responses, each including the full question
export type SectionWithResponses = Section & {
  responses: (QuestionResponse & {
    question: Question
  })[]
}

// Question stripped of correctAnswer and explanation for client-side display during test
export type QuestionWithoutAnswer = Omit<Question, 'correctAnswer' | 'explanation'>

// A QuestionResponse with the nested question safe for display during a test
export type ResponseForDisplay = QuestionResponse & {
  question: QuestionWithoutAnswer
}

// Skill breakdown map: skill name → { correct, total, avgTimeMs }
export type ResultSkillBreakdown = Record<
  string,
  { correct: number; total: number; avgTimeMs: number }
>

// Time analysis summary stored in the Result row
export type TimeAnalysis = {
  avgTimePerQuestion: number
  fastestQuestion: { questionId: string; timeMs: number } | null
  slowestQuestion: { questionId: string; timeMs: number } | null
  unansweredCount: number
}

// Generic API response envelope used by all route handlers
export type ApiResponse<T> = { data: T } | { error: string }

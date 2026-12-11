export type QType = 'mcq' | 'short_answer' | 'descriptive'
export type Filter = 'all' | QType
export type Tab = 'stream' | 'structured' | 'flat' | 'markdown' | 'csv'

export interface Question {
  sr_no: number
  unit_number: number | string
  unit_name?: string
  type: QType
  marks: number
  question: string
  options?: Record<string, string>
  correct_option?: string | null
  correct_answer_text?: string | null
  images?: string[]
  page?: number
}

export interface Chapter {
  unit_id: number | string
  unit_title: string
  questions: Question[]
}

export interface ProjectData {
  metadata: Record<string, string | number | undefined>
  chapters: Chapter[]
}

export interface Project {
  id: string
  title: string
  data: ProjectData
}

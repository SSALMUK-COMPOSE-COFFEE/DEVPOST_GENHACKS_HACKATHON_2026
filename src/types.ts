export type Line = { kind: 'add' | 'del' | 'context' | 'hunk'; text: string; oldNo?: number; newNo?: number }
export type Change = { path: string; oldPath?: string; status: 'added' | 'deleted' | 'modified' | 'renamed' | 'binary'; additions: number; deletions: number; lines: Line[] }
export type Finding = { title: string; detail: string; line?: number; side?: 'old' | 'new' }
export type ReviewedFile = Change & { summary: string; findings: Finding[]; related: string[] }
export type Trace = { task: string; diff: string; label: string }

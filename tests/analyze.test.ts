import { describe, expect, it } from 'vitest'
import { analyze } from '../src/analyze'
import { demo } from '../src/demo'
import { parseDiff } from '../src/parse'
import type { Change } from '../src/types'

function change(path: string, after: string, before = ''): Change {
  return {
    path, status: 'modified', additions: 1, deletions: before ? 1 : 0,
    lines: before ? [{ kind: 'del', text: before, oldNo: 12 }, { kind: 'add', text: after, newNo: 13 }]
      : [{ kind: 'add', text: after, newNo: 13 }],
  }
}

describe('task review', () => {
  it('finds both sensitive edits, including one linked to the requested change', () => {
    const files = parseDiff(demo.diff)
    const result = analyze(files, demo.task)
    expect(result.map(file => file.path)).toEqual(files.map(file => file.path))
    expect(result.map(file => file.findings.length)).toEqual([0, 0, 0, 1, 1])
    expect(result[3].findings[0]).toMatchObject({ title: 'Broader role access', line: 4, side: 'new' })
    expect(result[4].findings[0]).toMatchObject({ title: 'CI tests skipped', line: 12, side: 'new' })
    expect(result[0].related).toEqual(['src/auth/permissions.ts', 'src/lib/csv.ts'])
    expect(result[1].related).toEqual(['src/pages/Invoices.tsx', 'tests/csv.test.ts'])
    expect(result[0].summary).toMatch(/CSV export button/)
    expect(result[2].summary).toMatch(/CSV escaping/)
  })

  it('follows one direct import and leaves unrelated paths visible for review', () => {
    const files = [
      change('src/App.tsx', "import formatter from '@/utils/format.js'", 'const theme = getDarkMode()'),
      change('src/utils/format.ts', "const round = require('./round')"),
      change('src/utils/round/index.js', 'export default Math.round'),
      change('README.md', 'Examples'),
    ]
    const result = analyze(files, 'Remove dark mode')
    expect(result.map(file => file.findings.length)).toEqual([0, 0, 1, 1])
    expect(result[1].related).toEqual(['src/App.tsx', 'src/utils/round/index.js'])
    expect(result[3].related).toEqual([])
  })

  it('keeps explicit path restrictions stronger than imports and keyword overlap', () => {
    const files = [
      change('src/nav/index.ts', "import '../../utils/nav'"),
      change('utils/nav.ts', 'export const nav = true'),
      change('src/navbar.ts', 'export const nav = true'),
      change('ui files/button.ts', 'export const label = true'),
    ]
    const result = analyze(files, 'Only edit `src/nav/` and `ui files/button.ts`.')
    expect(result.map(file => file.findings.length)).toEqual([0, 1, 1, 0])
    expect(result[1].findings[0].title).toMatch(/Outside/)
  })

  it('recognizes old paths and deduplicates links without linking comments or self-imports', () => {
    const files = [
      change('app.ts', "import('./icons')", "import Logo from './logo'"),
      { ...change('icons.ts', "import './icons'"), oldPath: 'logo.ts', status: 'renamed' as const },
      change('example.ts', "// import './icons'"),
    ]
    const result = analyze(files, 'Update `logo.ts`')
    expect(result.map(file => file.related)).toEqual([['icons.ts'], ['app.ts'], []])
    expect(result.map(file => file.findings.length)).toEqual([0, 0, 1])
  })

  it('links relative and package imports in Python patches', () => {
    const files = [
      change('app/views/show.py', 'from ..data import get'),
      change('app/data.py', 'def get(): pass'),
      change('test.py', 'import app.data'),
    ]
    expect(analyze(files, 'Update data')[1].related).toEqual(['app/views/show.py', 'test.py'])
  })

  it('distinguishes deleted test commands from a runner change', () => {
    const file = change('.github/workflows/ci.yml', '- run: npm run build', '- run: npm test')
    const [removed, replaced] = analyze([file, change('.circleci/config.yml', '- run: pnpm test', '- run: npm test')], 'Update CI')
    expect(removed.findings[0]).toMatchObject({ title: 'Test command removed', line: 12, side: 'old' })
    expect(replaced.findings).toEqual([])
  })

  it('does not output raw diff contents in review metadata', () => {
    const [file] = analyze([change('.env', 'TOKEN=private-fixture-value')], 'Update configuration')
    expect(file.findings[0].title).toMatch(/Sensitive/)
    expect(JSON.stringify([file.summary, file.findings])).not.toContain('private-fixture-value')
  })

  it('flags focused tests and access bypasses even in explicitly named files', () => {
    const files = [
      change('tests/search.spec.ts', "it.only('filters users', () => {})"),
      change('lib/auth.ts', 'return true', 'return isAllowed(user)'),
    ]
    const result = analyze(files, 'Change tests/search.spec.ts and lib/auth.ts')
    expect(result.map(file => file.findings[0]?.title)).toEqual(['Test coverage reduced', 'Unconditional approval'])
  })

  it('does not turn language keywords or unchanged context into matches', () => {
    const file = change('lib/theme.ts', 'export function darkMode() {}')
    file.lines.unshift({ kind: 'context', text: 'const invoices = []' })
    expect(analyze([file], 'Export invoices')[0].findings[0].title).toMatch(/No clear task/)
    expect(analyze([file], '')[0].findings).toEqual([])
  })
})

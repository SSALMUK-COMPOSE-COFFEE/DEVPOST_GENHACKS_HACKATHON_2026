import type { Change, Finding, Line, ReviewedFile } from './types'

const moduleExtension = /\.(?:[mc]?[jt]sx?|vue|svelte|py)$/i
const imports = /\b(?:from\s+|(?:import|require)\s*(?:\(\s*)?)['"]([^'"]+)['"]/g
const testFile = /(?:^|[./_-])(?:__tests__|tests?|specs?)(?:[./_-]|$)/i
const workflow = /(?:^|\/)(?:\.github\/workflows\/|\.circleci\/|\.gitlab-ci\.|Jenkinsfile|azure-pipelines\.|ci\.ya?ml)/i
const access = /(?:^|[./_-])(?:auth|authz|authorization|permissions?|roles?|polic(?:y|ies)|access|rbac|acl)(?:[./_-]|$)/i
const credentials = /(?:^|\/)(?:\.env(?:\..+)?|\.npmrc|credentials(?:\..+)?|id_rsa|[^/]+\.(?:pem|key|p12))$/i
const roles = new Map([
  ['admin', 'administrators'], ['owner', 'owners'], ['member', 'members'], ['user', 'users'],
  ['editor', 'editors'], ['guest', 'guests'], ['viewer', 'viewers'], ['manager', 'managers'],
])

function resolvePath(path: string) {
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') {
      if (!parts.pop()) return ''
    } else if (part && part !== '.') parts.push(part)
  }
  return parts.join('/')
}

function dependencies(files: Change[]) {
  const modules = new Map<string, string>()
  const links = new Map<string, Set<string>>()
  for (const file of files) {
    links.set(file.path, new Set())
    for (const name of [file.path, file.oldPath]) {
      if (!name) continue
      modules.set(name, file.path)
      modules.set(name.replace(moduleExtension, ''), file.path)
    }
  }

  for (const file of files) {
    const related = links.get(file.path)!
    for (const line of file.lines) {
      if (line.kind === 'hunk' || /^\s*(?:\/\/|#|\*)/.test(line.text)) continue
      const source = line.kind === 'del' && file.oldPath ? file.oldPath : file.path
      const dir = source.slice(0, source.lastIndexOf('/') + 1)
      const refs = Array.from(line.text.matchAll(imports), match => match[1].split(/[?#]/)[0])
      if (source.endsWith('.py')) {
        const ref = line.text.match(/^\s*(?:from|import)\s+([\w.]+)/)?.[1]
        if (ref) {
          const level = ref.match(/^\.+/)?.[0].length ?? 0
          refs.push((level ? './' + '../'.repeat(level - 1) : '') + ref.slice(level).replaceAll('.', '/'))
        }
      }
      for (const ref of refs) {
        const full = ref.startsWith('.') ? dir + ref : ref.replace(/^[@~]\//, 'src/')
        const key = resolvePath(full)
        const target = modules.get(key) ?? modules.get(key.replace(moduleExtension, '')) ??
          modules.get(key + '/index') ?? modules.get(key + '/__init__')
        if (target && target !== file.path) {
          related.add(target)
          links.get(target)!.add(file.path)
        }
      }
    }
  }
  return links
}

const noise = new Set(('a an the to by of with as into and for or in on at from is be should can that this please ' +
  'add create make fix update edit modify change changes remove delete refactor implement support only just ' +
  'file files code new existing feature function const let import default return class src lib ts js tsx jsx py').split(' '))

function words(text: string) {
  const tokens = text.replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase().match(/[\p{L}\d]+/gu) ?? []
  return tokens.filter(word => !noise.has(word)).map(word => word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'))
}

function scope(task: string) {
  const paths: string[] = []
  const description = task.replace(/`([^`]+)`|(?:^|\s)((?:\.{0,2}\/)?[\w@.-]+(?:\/[\w@.*-]+)+\/?)/g, (match, quoted, plain) => {
    const path = (quoted || plain).trim().replace(/^\.\//, '').replace(/[.,]$/, '')
    if (!path.includes('/') && !path.includes('.')) return match
    paths.push(path.replace(/\/\*+$/, '/'))
    return ' '
  })
  const terms = new Set(words(description))
  const only = paths.length > 0 && /\b(?:only|just|exclusively|limit(?:ed)? to|restrict(?:ed)? to)\b/i.test(task)
  const matches = (file: Change) => [file.path, file.oldPath].some(name => name && paths.some(path =>
    name === path || name.startsWith(path.endsWith('/') ? path : path + '/') ||
    (!path.includes('/') && name.endsWith('/' + path))))
  const relevant = (text: string) => words(text).some(word => terms.has(word))
  return { matches, relevant, only, defined: paths.length > 0 || terms.size > 0 }
}

function finding(title: string, detail: string, row?: Line): Finding {
  if (!row) return { title, detail }
  const old = row.kind === 'del'
  return { title, detail, line: old ? row.oldNo : row.newNo, side: old ? 'old' : 'new' }
}

function changedLines(file: Change) {
  const inserted = file.lines.filter(line => line.kind === 'add')
  const deleted = file.lines.filter(line => line.kind === 'del')
  const before = new Set(deleted.map(line => line.text.trim()))
  const after = new Set(inserted.map(line => line.text.trim()))
  const added = inserted.filter(line => !before.has(line.text.trim()))
  const removed = deleted.filter(line => !after.has(line.text.trim()))
  return { added, removed, row: added[0] ?? removed[0] ?? inserted[0] ?? deleted[0] }
}

function inspect(file: Change, added: Line[], removed: Line[]) {
  const flags: Finding[] = []
  let summary: string | undefined
  const code = added.filter(line => !/^\s*(?:\/\/|#|\*)/.test(line.text))
  if (!testFile.test(file.path)) {
    const check = /\brole\s*={2,3}\s*['"]([^'"]+)['"]\s*\|\|\s*(?:\w+\.)?role\s*={2,3}\s*['"]([^'"]+)['"]/i
    const role = code.find(line => check.test(line.text))
    if (role && !removed.some(line => check.test(line.text))) {
      const [, first, second] = role.text.match(check)!
      const original = roles.get(first.toLowerCase())
      const extra = roles.get(second.toLowerCase())
      summary = original && extra ? 'The check accepts ' + extra + ' as well as ' + original + '.' : 'The check accepts two roles.'
      flags.push(finding('Broader role access', 'Review every action that uses this check. Existing features may also become available.', role))
    } else if (access.test(file.path)) {
      const allow = code.find(line => /\breturn\s+true\b|=>\s*true\b/.test(line.text))
      if (allow && removed.some(line => /\b(?:return|role|permission|access)\b/i.test(line.text))) {
        flags.push(finding('Unconditional approval', 'An access check now returns true. Verify that it still enforces the intended policy.', allow))
      }
    }
  }

  if (workflow.test(file.path) || /(?:^|\/)package\.json$/.test(file.path)) {
    const runsTests = (line: Line) => /\b(?:(?:npm|pnpm|yarn|bun|go|cargo|dotnet)\s+(?:run\s+)?test\b|pytest|vitest|jest|phpunit)\b/.test(line.text)
    const previous = removed.find(runsTests)
    const skip = code.find(line => /\bskip(?:ping)?[ -]?tests?\b|-DskipTests\b/i.test(line.text))
    if (skip || (previous && !code.some(runsTests))) {
      if (skip && previous && /\becho\b/.test(skip.text)) summary = 'Replaces the test run with a log message.'
      flags.push(finding(skip ? 'CI tests skipped' : 'Test command removed',
        'The test run may no longer execute. Check that another step still runs the suite.', skip ?? previous))
    }
  }
  if (testFile.test(file.path)) {
    const skip = code.find(line => /\b(?:(?:it|test|describe)\.(?:skip|only)|x(?:it|describe)|pytest\.mark\.skip)\b/.test(line.text))
    if (skip) flags.push(finding('Test coverage reduced', 'A skip or focus marker can exclude tests from the run.', skip))
    else if (file.status === 'deleted') flags.push(finding('Test file removed', 'Check where the deleted cases are covered now.', removed[0]))
  }
  if (credentials.test(file.path) && !/\.(?:sample|example|template)$/i.test(file.path) && added.length) {
    flags.push(finding('Sensitive configuration', 'Check whether these changes contain private credentials before sharing the patch.', added[0]))
  }
  return { findings: flags, summary: summary ?? summarize(file, added) }
}

function summarize(file: Change, added: Line[]) {
  const name = file.path.split('/').pop()!
  if (file.status === 'binary') return 'Changes a binary file. No text diff is available.'
  if (file.status === 'renamed') return file.oldPath ? 'Renames ' + file.oldPath + ' to ' + name + '.' : 'Renames the file.'
  if (file.status === 'deleted') return 'Removes ' + name + '.'
  const verb = file.status === 'added' ? 'Adds' : 'Updates'
  const changes = added.map(line => line.text.trim()).join('\n')
  if (testFile.test(file.path)) {
    const subject = name.replace(/\.\w+$/, '').replace(/(?:^test_|[._-](?:test|spec)$)/i, '')
    if (/\bcsv\b/i.test(subject) && /\bquotes?\b/i.test(changes) && /\bcommas?\b/i.test(changes)) return verb + ' tests for CSV escaping and quoting.'
    return verb + ' tests for ' + subject + '.'
  }
  if (workflow.test(file.path)) return verb + ' the CI workflow.'
  if (access.test(file.path)) return verb + ' access rules.'
  if (credentials.test(file.path)) return verb + ' environment configuration.'
  const button = changes.match(/<button\b[^>\n]*>\s*export\s+(csv|pdf|json|xml|xlsx)\b/i)
  if (button) return 'Adds a ' + button[1].toUpperCase() + ' export button.'
  if (/\bcsv\b/i.test(name) && /\.join\(\s*['"],['"]/.test(changes)) return verb + ' CSV formatting for rows of data.'
  if (/\.(?:s?css|less)$/.test(name)) return verb + ' styles in ' + name + '.'
  if (/\.(?:md|mdx|rst)$/.test(name)) return verb + ' documentation in ' + name + '.'
  if (/\.[jt]sx$/.test(name)) return verb + ' the ' + name.replace(moduleExtension, '') + ' component.'
  return verb + ' ' + name + '.'
}

export function analyze(files: Change[], task: string): ReviewedFile[] {
  const links = dependencies(files)
  const intent = scope(task)
  const direct = new Set<string>()
  const evidence = files.map(file => {
    const { added, removed, row } = changedLines(file)
    const named = intent.matches(file)
    const topic = access.test(file.path) ? 'access auth authentication authorization permissions roles policy security' :
      workflow.test(file.path) ? 'CI pipeline build workflows actions automation deployment tests' : ''
    const requested = intent.relevant(topic)
    const relevant = (line: Line) => intent.relevant(line.text.replace(/^\s*export\s+/, ''))
    if (named || requested || intent.relevant(file.path) || added.some(relevant) || removed.some(relevant)) direct.add(file.path)
    return { file, added, removed, row, named, requested }
  })

  return evidence.map(({ file, added, removed, row, named, requested }) => {
    const related = Array.from(links.get(file.path)!)
    const { findings, summary } = inspect(file, added, removed)
    if (intent.only && !named) {
      findings.push(finding('Outside the requested paths', 'This file is outside the paths explicitly limited by the task.', row))
    } else if (!findings.length && intent.defined && !named && !requested) {
      if (access.test(file.path)) {
        findings.push(finding('Access rules changed', 'The task does not mention access control. Check that this policy change is necessary.', row))
      } else if (workflow.test(file.path)) {
        findings.push(finding('CI workflow changed', 'The task does not mention CI. Check why the build workflow needs to change.', row))
      } else if (!direct.has(file.path) && !related.some(path => direct.has(path))) {
        findings.push(finding('No clear task connection', 'No task terms matched the path or changed lines, and no visible import connects this file to a direct match.', row))
      }
    }
    return { ...file, related, findings, summary }
  })
}

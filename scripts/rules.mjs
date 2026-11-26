/**
 * 按「规则（rule）」粒度导入 / 导出，适合只搬几条规则或从线上补规则。
 *
 *   npm run rules:export                                  # 导出全部规则
 *   npm run rules:export -- --set 网站交付检查              # 只导出某个规则集
 *   npm run rules:export -- --group "Elementor 板块"        # 只导出某个分组
 *   npm run rules:export -- --key "delivery.elementor.*"   # 按 ruleKey 通配过滤
 *   npm run rules:export -- --from root@1.2.3.4 --out rules.json
 *
 *   npm run rules:import -- rules.json                    # 合并到本地库
 *   npm run rules:import -- rules.json --dry-run          # 只看差异
 *   npm run rules:import -- rules.json --replace          # 删除目标规则集里多余的规则
 *   npm run rules:import -- rules.json --to root@1.2.3.4:/srv/app/web-report-data/reports.db
 *
 * 合并策略：
 * - 规则集按名称匹配，不存在时自动新建（--no-create-sets 可改为报错）；
 * - 规则按「规则集名称 + ruleKey」匹配，存在则更新并保留原 id，历史检测结果不受影响；
 * - 规则集说明 / scanPages 默认不覆盖，加 --update-set-meta 才同步；
 * - 文件里没有、但库里同规则集多余的规则默认保留，加 --replace 才删除。
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseTarget,
  localDbFile,
  openDb,
  findRemoteDb,
  downloadDb,
  uploadDb,
  restartWebReport,
  backup,
  cleanup,
  stamp
} from './lib/ruleset-transfer.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const FORMAT = 'web-report-rules'
const ACCEPTED_FORMATS = new Set([FORMAT, 'web-report-rulesets'])
const BOOLEAN_FLAGS = new Set([
  'dry-run',
  'replace',
  'update-set-meta',
  'no-create-sets',
  'no-restart',
  'enabled-only',
  'help'
])

const str = (v) => (v == null ? '' : String(v))
const show = (v) => JSON.stringify(v ?? '')

function parseArgs(args) {
  const values = new Map()
  const positional = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') {
      positional.push(...args.slice(i + 1))
      break
    }
    if (!arg.startsWith('--')) {
      positional.push(arg)
      continue
    }
    const name = arg.slice(2)
    if (BOOLEAN_FLAGS.has(name)) {
      values.set(name, [...(values.get(name) ?? []), true])
      continue
    }
    const next = args[i + 1]
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`参数 --${name} 缺少值`)
    }
    values.set(name, [...(values.get(name) ?? []), next])
    i++
  }
  const has = (name) => values.has(name)
  const one = (name) => {
    const list = values.get(name)
    return list ? list[list.length - 1] : undefined
  }
  const many = (name) =>
    (values.get(name) ?? [])
      .flatMap((v) => str(v).split(','))
      .map((s) => s.trim())
      .filter(Boolean)
  return { positional, has, one, many }
}

const escapeRe = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&')
const globToRe = (pattern) => new RegExp('^' + pattern.split('*').map(escapeRe).join('.*') + '$', 'i')

/** 支持 `!` 取反，例如 --key "delivery.*,!delivery.sitemap" */
function compileMatchers(values) {
  return values.map((value) => {
    const negate = value.startsWith('!')
    return { negate, re: globToRe(negate ? value.slice(1) : value) }
  })
}

function matches(value, matchers) {
  if (matchers.length === 0) return true
  if (matchers.some((m) => m.negate && m.re.test(value))) return false
  const positive = matchers.filter((m) => !m.negate)
  return positive.length === 0 || positive.some((m) => m.re.test(value))
}

function parseParams(raw) {
  try {
    const value = JSON.parse(str(raw) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

function toRuleRow(row) {
  return {
    groupName: row.groupName,
    ruleKey: row.ruleKey,
    name: row.name,
    enabled: Boolean(row.enabled),
    description: queryText(row.description),
    deliverable: queryText(row.deliverable),
    scope: row.scope ?? 'page',
    kind: row.kind ?? 'check',
    params: parseParams(row.params),
    sortOrder: Number(row.sortOrder ?? 0)
  }
}

const queryText = (v) => (v == null ? '' : String(v))

/** 从数据库读取符合条件的规则，按规则集归组 */
function readRules(dbFile, filters) {
  const db = openDb(dbFile, true)
  try {
    const sets = db
      .prepare('SELECT id, name, description, isBuiltin, scanPages FROM rule_sets ORDER BY isBuiltin DESC, id')
      .all()
    const ruleStmt = db.prepare(
      `SELECT groupName, ruleKey, name, enabled, description, deliverable, scope, kind, params, sortOrder
       FROM rules WHERE ruleSetId = ? ORDER BY sortOrder, id`
    )
    const result = []
    for (const set of sets) {
      if (!matches(queryText(set.name), filters.sets)) continue
      const rules = ruleStmt
        .all(set.id)
        .filter(
          (row) =>
            matches(queryText(row.groupName), filters.groups) &&
            matches(queryText(row.ruleKey), filters.keys) &&
            matches(queryText(row.name), filters.names) &&
            (!filters.enabledOnly || Boolean(row.enabled))
        )
        .map(toRuleRow)
      if (rules.length === 0) continue
      result.push({
        name: queryText(set.name),
        description: queryText(set.description),
        isBuiltin: Boolean(set.isBuiltin),
        scanPages: Boolean(set.scanPages),
        rules
      })
    }
    return result
  } finally {
    db.close()
  }
}

function normalizeSets(payload) {
  return payload.ruleSets.map((set, setIndex) => {
    const name = str(set.name).trim()
    if (!name) throw new Error(`第 ${setIndex + 1} 个规则集缺少 name`)
    const seen = new Set()
    const rules = []
    for (const [ruleIndex, rule] of (Array.isArray(set.rules) ? set.rules : []).entries()) {
      const ruleKey = str(rule.ruleKey).trim()
      if (!ruleKey) throw new Error(`规则集「${name}」第 ${ruleIndex + 1} 条规则缺少 ruleKey`)
      if (seen.has(ruleKey)) {
        console.warn(`  ! 规则集「${name}」存在重复 ruleKey，已忽略：${ruleKey}`)
        continue
      }
      seen.add(ruleKey)
      const scope = str(rule.scope) === 'site' ? 'site' : 'page'
      const kind = ['check', 'deliverable', 'artifact'].includes(str(rule.kind)) ? str(rule.kind) : 'check'
      const sortOrder = Number(rule.sortOrder)
      rules.push({
        ruleKey,
        groupName: str(rule.groupName).trim() || '未分组',
        name: str(rule.name).trim() || ruleKey,
        enabled: rule.enabled === undefined ? true : Boolean(rule.enabled),
        description: str(rule.description),
        deliverable: str(rule.deliverable),
        scope,
        kind,
        params: rule.params && typeof rule.params === 'object' && !Array.isArray(rule.params) ? rule.params : {},
        sortOrder: Number.isFinite(sortOrder) ? sortOrder : undefined
      })
    }
    return {
      name,
      description: str(set.description),
      isBuiltin: set.isBuiltin === undefined ? true : Boolean(set.isBuiltin),
      scanPages: Boolean(set.scanPages),
      rules
    }
  })
}

function loadPayload(file) {
  const abs = resolve(file)
  if (!existsSync(abs)) throw new Error(`找不到文件：${abs}`)
  let data
  try {
    data = JSON.parse(readFileSync(abs, 'utf8'))
  } catch (err) {
    throw new Error('JSON 解析失败：' + err.message)
  }
  if (!ACCEPTED_FORMATS.has(data?.format) || !Array.isArray(data.ruleSets)) {
    throw new Error('格式不正确，应为 rules:export 或 rulesets:export 生成的文件')
  }
  return data
}

function applySets(dbFile, sets, options) {
  const db = openDb(dbFile)
  const stats = {
    sets: { created: 0, metaUpdated: 0 },
    rules: { inserted: 0, updated: 0, removed: 0, unchanged: 0 }
  }
  try {
    db.exec('BEGIN IMMEDIATE')
    let nextSetId = Number(db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM rule_sets').get().m)
    let nextRuleId = Number(db.prepare('SELECT COALESCE(MAX(id), 0) AS m FROM rules').get().m)
    const now = new Date().toISOString()
    const findSet = db.prepare('SELECT id, description, scanPages FROM rule_sets WHERE name = ? LIMIT 1')
    const insertSet = db.prepare(
      'INSERT INTO rule_sets (id, name, description, isBuiltin, scanPages, parentId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)'
    )
    const updateSetMeta = db.prepare('UPDATE rule_sets SET description = ?, scanPages = ?, updatedAt = ? WHERE id = ?')
    const insertRule = db.prepare(
      `INSERT INTO rules (id, ruleSetId, groupName, ruleKey, name, enabled, description, deliverable, scope, kind, params, sortOrder)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const updateRule = db.prepare(
      `UPDATE rules SET groupName = ?, name = ?, enabled = ?, description = ?, deliverable = ?,
         scope = ?, kind = ?, params = ?, sortOrder = ? WHERE id = ?`
    )

    for (const set of sets) {
      let setRow = findSet.get(set.name)
      if (!setRow) {
        if (options.noCreateSets) {
          throw new Error(`规则集「${set.name}」不存在（已启用 --no-create-sets）`)
        }
        nextSetId += 1
        insertSet.run(
          nextSetId,
          set.name,
          set.description,
          set.isBuiltin ? 1 : 0,
          set.scanPages ? 1 : 0,
          now,
          now
        )
        setRow = { id: nextSetId, description: set.description, scanPages: set.scanPages ? 1 : 0 }
        stats.sets.created += 1
        console.log(`\n[规则集] + 新建「${set.name}」（id=${nextSetId}）`)
      } else if (options.updateSetMeta) {
        const changed =
          queryText(setRow.description) !== queryText(set.description) ||
          Number(setRow.scanPages ? 1 : 0) !== Number(set.scanPages ? 1 : 0)
        if (changed) {
          updateSetMeta.run(set.description, set.scanPages ? 1 : 0, now, setRow.id)
          stats.sets.metaUpdated += 1
          console.log(`\n[规则集] ~ 更新「${set.name}」说明 / scanPages`)
        }
      }

      const existing = db
        .prepare('SELECT * FROM rules WHERE ruleSetId = ? ORDER BY sortOrder, id')
        .all(setRow.id)
      const byKey = new Map(existing.map((row) => [queryText(row.ruleKey), row]))
      let nextSort = Number(db.prepare('SELECT COALESCE(MAX(sortOrder), -1) + 1 AS n FROM rules WHERE ruleSetId = ?').get(setRow.id).n)

      for (const rule of set.rules) {
        const current = byKey.get(rule.ruleKey)
        // 文件未指定排序时：已有规则保持原位置，新规则追加到末尾
        const sortOrder = rule.sortOrder ?? (current ? Number(current.sortOrder ?? 0) : nextSort)
        if (!current) {
          nextRuleId += 1
          insertRule.run(
            nextRuleId,
            setRow.id,
            rule.groupName,
            rule.ruleKey,
            rule.name,
            rule.enabled ? 1 : 0,
            rule.description || null,
            rule.deliverable || null,
            rule.scope,
            rule.kind,
            JSON.stringify(rule.params),
            sortOrder
          )
          nextSort = Math.max(nextSort, sortOrder + 1)
          stats.rules.inserted += 1
          console.log(`  + 新增 ${rule.ruleKey}（${rule.name}，id=${nextRuleId}）`)
          continue
        }
        const fieldPairs = [
          ['groupName', current.groupName, rule.groupName],
          ['name', current.name, rule.name],
          ['enabled', current.enabled, rule.enabled ? 1 : 0],
          ['description', current.description, rule.description || null],
          ['deliverable', current.deliverable, rule.deliverable || null],
          ['scope', current.scope, rule.scope],
          ['kind', current.kind, rule.kind],
          ['params', current.params, JSON.stringify(rule.params)],
          ['sortOrder', current.sortOrder, sortOrder]
        ]
        const diffs = fieldPairs
          .filter(([, before, after]) => str(before) !== str(after))
          .map(([field, before, after]) => `${field}: ${show(before)} -> ${show(after)}`)
        if (diffs.length === 0) {
          stats.rules.unchanged += 1
          continue
        }
        updateRule.run(
          rule.groupName,
          rule.name,
          rule.enabled ? 1 : 0,
          rule.description || null,
          rule.deliverable || null,
          rule.scope,
          rule.kind,
          JSON.stringify(rule.params),
          sortOrder,
          current.id
        )
        stats.rules.updated += 1
        console.log(`  ~ 更新 ${rule.ruleKey}（id=${current.id}）\n      ` + diffs.join('\n      '))
      }

      if (options.replace) {
        const wanted = new Set(set.rules.map((rule) => rule.ruleKey))
        for (const row of existing) {
          if (wanted.has(queryText(row.ruleKey))) continue
          db.prepare('DELETE FROM rules WHERE id = ?').run(row.id)
          stats.rules.removed += 1
          console.log(`  - 删除 ${row.ruleKey}（id=${row.id}）`)
        }
      }
    }

    db.exec(options.dryRun ? 'ROLLBACK' : 'COMMIT')
  } catch (err) {
    try {
      db.exec('ROLLBACK')
    } catch {
      /* ignore */
    }
    throw err
  } finally {
    db.close()
  }
  return stats
}

function printSummary(stats, label) {
  const total =
    stats.sets.created + stats.sets.metaUpdated + stats.rules.inserted + stats.rules.updated + stats.rules.removed
  if (total === 0) {
    console.log('\n已是最新，无需变更')
    return
  }
  console.log(
    `\n${label}：规则集 新建 ${stats.sets.created} / 更新说明 ${stats.sets.metaUpdated}，` +
      `规则 新增 ${stats.rules.inserted} / 更新 ${stats.rules.updated} / 删除 ${stats.rules.removed}，未变化 ${stats.rules.unchanged}`
  )
}

function printHelp() {
  console.log(`用法：
  node scripts/rules.mjs export [选项]
  node scripts/rules.mjs import <文件> [选项]

导出选项：
  --set <名称>        只导出指定规则集（可重复或逗号分隔，支持 *)
  --group <分组>      只导出指定分组（支持 * 与 ! 取反）
  --key <ruleKey>     按 ruleKey 过滤（支持 * 与 ! 取反）
  --name <规则名>     按规则名称过滤
  --enabled-only      只导出已启用的规则
  --out <文件>        输出文件，默认 rules-<时间>.json
  --from <host[:db]>  从服务器导出（不写则读本地库）
  --dry-run           只打印，不写文件

导入选项：
  --to <host:db>      导入到服务器数据库
  --dry-run           只显示差异，不写库
  --replace           删除目标规则集中文件未包含的规则
  --update-set-meta   同时同步规则集说明与 scanPages
  --no-create-sets    规则集不存在时报错，而不是新建
  --no-restart        远程导入后不重启服务

示例：
  npm run rules:export -- --set 网站交付检查 --out delivery.json
  npm run rules:export -- --key "delivery.elementor.*" --from root@1.2.3.4
  npm run rules:import -- delivery.json --dry-run
  npm run rules:import -- delivery.json --to root@1.2.3.4:/srv/app/web-report-data/reports.db`)
}

function exportCommand(args) {
  const cli = parseArgs(args)
  if (cli.has('help')) return printHelp()
  const filters = {
    sets: compileMatchers(cli.many('set')),
    groups: compileMatchers(cli.many('group')),
    keys: compileMatchers(cli.many('key')),
    names: compileMatchers(cli.many('name')),
    enabledOnly: cli.has('enabled-only')
  }
  const target = parseTarget(cli.one('from'))
  let dbFile = localDbFile(ROOT)
  let tempDir = null
  let label = dbFile
  if (target.remote) {
    const remotePath = target.dbPath || findRemoteDb(target.host)
    console.log(`拉取 ${target.host}:${remotePath} ...`)
    const downloaded = downloadDb(target.host, remotePath)
    tempDir = downloaded.dir
    dbFile = downloaded.file
    label = `${target.host}:${remotePath}`
  }
  try {
    const sets = readRules(dbFile, filters)
    const ruleCount = sets.reduce((n, set) => n + set.rules.length, 0)
    if (ruleCount === 0) throw new Error('没有匹配的规则，请检查 --set / --group / --key 过滤条件')
    const payload = {
      format: FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      source: label,
      ruleSets: sets
    }
    if (cli.has('dry-run')) {
      console.log(JSON.stringify(payload, null, 2))
      console.log(`\n[DRY-RUN] 未写入文件。共 ${sets.length} 个规则集 / ${ruleCount} 条规则。`)
      return
    }
    const outFile = resolve(cli.one('out') ?? join(ROOT, `rules-${stamp()}.json`))
    writeFileSync(outFile, JSON.stringify(payload, null, 2) + '\n', 'utf8')
    console.log(`已导出 ${sets.length} 个规则集 / ${ruleCount} 条规则`)
    for (const set of sets) console.log(`  - ${set.name}（${set.rules.length} 条）`)
    console.log(`\n文件：${outFile}`)
  } finally {
    cleanup(tempDir)
  }
}

function importCommand(args) {
  const cli = parseArgs(args)
  if (cli.has('help')) return printHelp()
  const file = cli.positional[0]
  if (!file) throw new Error('请指定导入文件，例如：npm run rules:import -- rules.json')
  const payload = loadPayload(file)
  const sets = normalizeSets(payload)
  const totalRules = sets.reduce((n, set) => n + set.rules.length, 0)
  console.log(`文件：${resolve(file)}（${sets.length} 个规则集 / ${totalRules} 条规则）`)

  const options = {
    dryRun: cli.has('dry-run'),
    replace: cli.has('replace'),
    updateSetMeta: cli.has('update-set-meta'),
    noCreateSets: cli.has('no-create-sets')
  }
  const target = parseTarget(cli.one('to'))
  if (!target.remote) {
    const dbFile = localDbFile(ROOT)
    if (!existsSync(dbFile)) throw new Error(`找不到数据库：${dbFile}`)
    console.log(`目标：${dbFile}`)
    const backupFile = options.dryRun ? null : backup(dbFile)
    if (backupFile) console.log(`备份：${backupFile}`)
    const stats = applySets(dbFile, sets, options)
    printSummary(stats, options.dryRun ? '[DRY-RUN] 预览结果' : '完成')
    if (options.dryRun) console.log('未写入任何变更')
    return
  }

  const remotePath = target.dbPath
  if (!remotePath) throw new Error('远程导入请用 --to host:/path/reports.db 指定数据库路径')
  console.log(`目标：${target.host}:${remotePath}`)
  const downloaded = downloadDb(target.host, remotePath)
  try {
    const stats = applySets(downloaded.file, sets, options)
    printSummary(stats, options.dryRun ? '[DRY-RUN] 预览结果' : '完成')
    if (options.dryRun) {
      console.log('未写入线上数据库')
      return
    }
    const changed =
      stats.sets.created + stats.sets.metaUpdated + stats.rules.inserted + stats.rules.updated + stats.rules.removed
    if (changed === 0) return
    console.log('\n上传数据库...')
    uploadDb(target.host, remotePath, downloaded.file)
    if (!cli.has('no-restart')) {
      const services = restartWebReport(target.host)
      console.log(services.length ? `已重启服务：${services.join('、')}` : '未匹配到 web-report 服务，请手动重启应用')
    }
  } finally {
    cleanup(downloaded.dir)
  }
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  try {
    if (!command || command === '--help' || command === '-h' || command === 'help') return printHelp()
    if (command === 'export') return exportCommand(rest)
    if (command === 'import') return importCommand(rest)
    throw new Error(`未知命令：${command}（可用：export / import）`)
  } catch (err) {
    console.error(`\n[${command || 'rules'}] 失败：` + err.message)
    process.exit(1)
  }
}

main()

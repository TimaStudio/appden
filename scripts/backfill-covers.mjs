// Creates the small WebP versions of the covers uploaded before the app made them itself.
// Only adds files (covers/<path>.w160, .w480, .w1024); originals are never changed.
//
//   npm i --no-save sharp@0.33.5
//   node scripts/backfill-covers.mjs --dry-run --limit 3   (downloads and resizes only)
//   node scripts/backfill-covers.mjs
//
// Needs `firebase login` and `npx wrangler login`. Safe to run again: finished covers
// are remembered in .cover-backfill.json.
import { exec } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(exec)
const require = createRequire(process.env.SHARP_FROM ?? import.meta.url)
const sharp = require('sharp')

const PROJECT = 'appdenski'
const BUCKET = 'appden-media'
const WIDTHS = [160, 480, 1024]
const dryRun = process.argv.includes('--dry-run')
const limitFlag = process.argv.indexOf('--limit')
const limit = limitFlag > 0 ? Number(process.argv[limitFlag + 1]) : Infinity
const doneFile = new URL('../.cover-backfill.json', import.meta.url)

async function coverPaths() {
    const { stdout } = await run('npm root -g')
    const lib = path.join(stdout.trim(), 'firebase-tools/lib')
    const auth = require(path.join(lib, 'auth'))
    const { requireAuth } = require(path.join(lib, 'requireAuth'))
    const { Client } = require(path.join(lib, 'apiv2'))
    const options = { project: PROJECT }
    const account = auth.getProjectDefaultAccount(process.cwd()) || auth.getGlobalDefaultAccount()
    if (!account) throw new Error('Ejecuta antes `firebase login`.')
    auth.setActiveAccount(options, account)
    await requireAuth(options)

    const api = new Client({ urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1' })
    const found = new Set()
    for (const collection of ['songs', 'albums', 'playlists']) {
        let pageToken
        do {
            const response = await api.get(`projects/${PROJECT}/databases/(default)/documents/${collection}`, {
                queryParams: { pageSize: 300, ...(pageToken ? { pageToken } : {}) },
            })
            for (const document of response.body.documents ?? []) {
                const cover = document.fields?.cover_url?.stringValue
                // Paths only; external URLs have nothing to resize. The characters are
                // limited because the path goes into a shell command.
                if (cover && !/^https?:/.test(cover) && /^[\w./-]+$/.test(cover)) found.add(cover)
            }
            pageToken = response.body.nextPageToken
        } while (pageToken)
    }
    return [...found]
}

const wrangler = (args) => run(`npx wrangler r2 object ${args} --remote`, { maxBuffer: 1024 * 1024 * 8 })

const done = new Set(existsSync(doneFile) ? JSON.parse(readFileSync(doneFile, 'utf8')) : [])
const pending = (await coverPaths()).filter((cover) => !done.has(cover)).slice(0, limit)
const folder = mkdtempSync(path.join(tmpdir(), 'covers-'))
const totals = { covers: 0, original: 0, small: 0, failed: [] }
console.log(`${pending.length} portadas pendientes${dryRun ? ' (prueba: no se sube nada)' : ''}`)

let next = 0
async function worker() {
    while (next < pending.length) {
        const index = next++
        const cover = pending[index]
        const original = path.join(folder, `${index}.bin`)
        try {
            await wrangler(`get "${BUCKET}/covers/${cover}" --file "${original}"`)
            totals.original += statSync(original).size
            for (const width of WIDTHS) {
                const file = path.join(folder, `${index}-${width}.webp`)
                await sharp(original).rotate().resize({ width, height: width, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(file)
                if (width === 160) totals.small += statSync(file).size
                if (!dryRun) await wrangler(`put "${BUCKET}/covers/${cover}.w${width}" --file "${file}" --content-type image/webp`)
            }
            totals.covers += 1
            if (!dryRun) {
                done.add(cover)
                writeFileSync(doneFile, JSON.stringify([...done]))
            }
            if (totals.covers % 20 === 0) console.log(`${totals.covers}/${pending.length}`)
        } catch (error) {
            totals.failed.push(`${cover}: ${String(error.stderr || error.message).trim().split('\n').pop()}`)
        }
    }
}

await Promise.all(Array.from({ length: 6 }, worker))
rmSync(folder, { recursive: true, force: true })

const kb = (bytes) => `${Math.round(bytes / 1024 / Math.max(1, totals.covers))} KB`
console.log(`Hechas ${totals.covers}. Media por portada en las listas: ${kb(totals.original)} antes, ${kb(totals.small)} ahora.`)
if (totals.failed.length) {
    console.log(`Fallidas ${totals.failed.length}:\n${totals.failed.join('\n')}`)
    process.exitCode = 1
}

// Writes src/marks.js from marks/*.svg (521-Design's). Run it after changing one: npm run marks
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = new URL('marks/', import.meta.url)
export const marks = () => '// Written by marks.mjs: change marks/*.svg instead. In the page itself, so no app has to serve them.\nexport const MARKS = ' +
  JSON.stringify(Object.fromEntries(readdirSync(dir).sort().map((f) => [f.replace('.svg', ''), 'data:image/svg+xml,' + encodeURIComponent(readFileSync(new URL(f, dir), 'utf8').trim())])), null, 2) + '\n'
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('src/marks.js', import.meta.url), marks())

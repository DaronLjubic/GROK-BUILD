// Package the production build as one double-clickable, offline demo.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, extname } from 'node:path'

const mime = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const read = (file) => readFileSync(join('dist', file), 'utf8')
function data(file) {
  return 'data:' + mime[extname(file)] + ';base64,' + readFileSync(join('dist', file)).toString('base64')
}
const inlineAssets = (text) => text.replace(/\.\/(?:dispatch\.svg|images\/[\w-]+\.webp)/g, data)
const html = read('index.html')
  .replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/, (_, file) => {
    const css = read(file).replace(
      /url\(["']?(?:\.\.\/|\.\/)?([\w./-]+\.(?:webp|woff2))["']?\)/g,
      (_, path) => 'url(' + data(path.endsWith('.woff2') ? 'assets/' + path : path) + ')',
    )
    return '<style>' + css + '</style>'
  })
  .replace(
    /<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/,
    (_, file) =>
      '<script type="module">' + inlineAssets(read(file)).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (html.includes('src="./assets/') || !html.includes('<style>'))
  throw new Error('Check Vite output structure')
writeFileSync('Dispatch.html', inlineAssets(html))

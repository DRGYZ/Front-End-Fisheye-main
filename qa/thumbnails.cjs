// Local responsive asset build. Validate by default, write only on request.
const assert = require('node:assert/strict')
const { readFile, writeFile } = require('node:fs/promises')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')
const { media } = require('../data/photographers.json')

async function run() {
  const { mediaSources, thumbnailSize } = await import('../scripts/catalogue.js')
  const root = pathToFileURL(__filename)
  const write = process.argv.includes('--write')
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage()
    let bytes = 0
    for (const work of media) {
      const { preview, thumbnail } = mediaSources(work)
      const source = await readFile(new URL('../' + preview, root), 'base64')
      const target = new URL('../' + thumbnail, root)
      const current = write ? null : await readFile(target, 'base64')
      const result = await page.evaluate(async ({ source, current, expected }) => {
        async function decode(data) {
          const image = new Image()
          image.src = 'data:image/webp;base64,' + data
          await image.decode()
          return image
        }
        const image = await decode(source)
        const size = [image.naturalWidth, image.naturalHeight]
        const [width, height] = expected
        if (current) {
          const saved = await decode(current)
          return { size, expected, actual: [saved.naturalWidth, saved.naturalHeight] }
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, 0, 0, width, height)
        return { size, data: canvas.toDataURL('image/webp', 0.68) }
      }, { source, current, expected: thumbnailSize(work) })
      assert.deepEqual(result.size, work.previewSize, preview)
      if (write) {
        assert.match(result.data, /^data:image\/webp;base64,/)
        const file = Buffer.from(result.data.split(',')[1], 'base64')
        await writeFile(target, file)
        bytes += file.length
      } else {
        assert.deepEqual(result.actual, result.expected, thumbnail)
        bytes += Buffer.byteLength(current, 'base64')
      }
    }
    console.log(media.length + ' thumbnails, ' + bytes + ' bytes')
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })

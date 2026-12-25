const assert = require('node:assert/strict')
const path = require('node:path')
const engine = process.argv[2] ?? 'chromium'
const motion = process.argv.includes('--motion')
assert(['chromium', 'firefox', 'webkit'].includes(engine), 'Unknown browser engine')
const browserType = require('playwright-core')[engine]

const origin = 'http://localhost'
const root = path.resolve(__dirname, '..')

// Chromium emits readable page dictionaries. Check pagination without
// writing files or adding a PDF parser to the project.
async function checkPaper(page, label) {
  if (engine !== 'chromium' || page.viewportSize().width !== 320) return
  await page.evaluate(() => document.fonts.ready)
  for (const format of ['A4', 'Letter']) {
    const pdf = await page.pdf({
      format, margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' },
    })
    const count = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length
    assert.equal(count, 1, label + ' on ' + format)
    console.log(format, label, count)
  }
}

async function audit(page, state) {
  if (!process.argv.includes('--axe')) return
  if (!await page.evaluate(() => Boolean(window.axe))) {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  }
  const issues = await page.evaluate(async () => {
    const { violations } = await window.axe.run()
    return violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => [node.target, node.failureSummary]) }))
  })
  console.log(engine, page.viewportSize().width, state, 'axe', issues.length)
  assert.deepEqual(issues, [])
}

async function check(page, width) {
  await checkDirectory(page, width)
  await checkTiedLikes(page)
  await checkPortfolio(page, width)
  const work = await checkWorkReview(page)
  const selection = await checkProofBoard(page, width, work)
  const board = await checkBrief(page, work, selection)
  await checkSharedBoard(page, work, board, selection)
  await checkSelectionHistory(page, selection)
}

async function checkDirectory(page, width) {
  await page.goto(origin)
  const spacing = await page.addStyleTag({ content:
    'html{font-size:150%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
  await page.waitForFunction(() => getComputedStyle(document.documentElement).fontSize === '24px')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await spacing.evaluate(el => el.remove())
  const lead = page.locator('.triptych-lead').first()
  const label = await lead.innerText()
  if (width === 1366) {
    const viewport = page.viewportSize()
    await page.evaluate(() => document.fonts.ready)
    for (const tablet of [768, 1024]) {
      await page.setViewportSize({ width: tablet, height: 900 })
      assert(await page.evaluate(() => {
        const heading = document.querySelector('.dir-title').getBoundingClientRect()
        const lead = document.querySelector('.dir-lead').getBoundingClientRect()
        const previews = Array.from(document.querySelectorAll('.folio-card .triptych'))
        return heading.right < lead.left && previews.length === 6 &&
          previews.every((photo, i) => i % 2 === 0 || photo.offsetTop === previews[i - 1].offsetTop)
      }))
    }
    await page.setViewportSize(viewport)
  }
  await page.waitForFunction(() => document.querySelector('.folio-avatar')?.src.includes('/thumbs/'))
  if (width === 320) {
    const distant = page.locator('.folio-card').last()
    assert.equal(await distant.locator('img[src]').count(), 0)
    await distant.scrollIntoViewIfNeeded()
    await distant.locator('.triptych-lead img[src]').waitFor()
    await lead.scrollIntoViewIfNeeded()
  }
  const touch = { pointerType: 'touch', isPrimary: true, pointerId: 7, clientY: 100 }
  await lead.dispatchEvent('pointerdown', { ...touch, clientX: 120 })
  await lead.dispatchEvent('pointerup', { ...touch, clientX: 45 })
  assert.notEqual(await lead.innerText(), label)
  const thumb = page.locator('.triptych-thumb').first()
  await thumb.press('Enter')
  assert(await thumb.evaluate(el => el.matches(':focus')))
  // Exercise an element that really transitions, then restore the run's preference.
  const transition = () => page.locator('.triptych-thumb').first().evaluate(el =>
    getComputedStyle(el).transitionDuration.split(',').some(time => parseFloat(time) > 0))
  assert.equal(await transition(), motion)
  await page.emulateMedia({ reducedMotion: motion ? 'reduce' : 'no-preference' })
  assert.equal(await transition(), !motion)
  await page.emulateMedia({ reducedMotion: motion ? 'no-preference' : 'reduce' })
  const count = page.locator('#directory-count')
  assert(await count.isVisible())
  assert.match(await count.innerText(), /06 photographes\s+59 œuvres/)
  await audit(page, 'Annuaire')
  await page.locator('[data-category="voyage-arch"]').click()
  await page.emulateMedia({ forcedColors: 'active' })
  assert.equal(await page.locator('.filter-pill[aria-pressed=true]').evaluate(el => getComputedStyle(el).textDecorationLine), 'underline')
  await page.emulateMedia({ forcedColors: 'none' })
  assert.match(await count.innerText(), /04 photographes/)
  const ellie = page.locator('#artiste-930 .triptych-lead')
  assert.equal(await ellie.locator('.triptych-lead-label').textContent(), 'White Light')
  await ellie.press('ArrowRight')
  const architecture = await ellie.getAttribute('href')
  await page.locator('[data-category="sport-evenement"]').click()
  assert.equal(await ellie.locator('.triptych-lead-label').textContent(), 'Surfer')
  await page.locator('[data-category="voyage-arch"]').click()
  assert.equal(await ellie.getAttribute('href'), architecture)
  assert.equal(await page.locator('#artiste-243 .triptych-thumb').count(), 1)
  const firstPreview = await lead.locator('.triptych-lead-label').textContent()
  await lead.press('ArrowLeft')
  assert.notEqual(await lead.locator('.triptych-lead-label').textContent(), firstPreview)
  await lead.press('ArrowRight')
  assert.equal(await lead.locator('.triptych-lead-label').textContent(), firstPreview)
  await lead.press('End')
  assert(await lead.evaluate(el => el.matches(':focus')))
  const chosen = await lead.locator('.triptych-lead-label').textContent()
  await lead.click()
  await page.locator('#lightbox[open]').waitFor()
  assert((await page.locator('#lightbox-title').textContent()).includes(chosen))
  await page.locator('#choose-work').click()
  assert.equal(await page.locator('#choose-work').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.locator('#choose-work').getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.proof-toggle[aria-pressed=true]').count(), 1)
  await page.locator('.back-link').click()
  await page.locator('.folio-name a:focus').waitFor()
  assert.equal(await lead.locator('.triptych-lead-label').textContent(), chosen)
  assert.equal(await page.locator('[data-category="voyage-arch"]').getAttribute('aria-pressed'), 'true')
  const rate = page.locator('#rate-order')
  const idsInOrder = () => page.locator('.folio-card').evaluateAll(cards => cards.map(card => card.id))
  const originalArtists = await idsInOrder()
  await rate.click()
  assert.deepEqual(await idsInOrder(), ['artiste-930', 'artiste-195', 'artiste-527', 'artiste-243'])
  // The return link must work even when the gallery script cannot load.
  const moduleUrl = '**/scripts/pages/photographer.js'
  await page.route(moduleUrl, route => route.abort())
  await page.locator('#artiste-243 .folio-name a').click()
  await page.locator('#restart').waitFor()
  await page.unroute(moduleUrl)
  await page.locator('.back-link').click()
  await page.locator('#artiste-243 .folio-name a:focus').waitFor()
  assert.equal(await rate.getAttribute('aria-pressed'), 'true')
  assert.equal((await idsInOrder())[0], 'artiste-930')
  await rate.click()
  assert.deepEqual(await idsInOrder(), originalArtists)
  await page.goto(origin + '/?categorie=voyage-arch&tarif=croissant#artiste-82')
  await page.locator('#artiste-82 .folio-name a:focus').waitFor()
  assert.equal(await page.locator('[data-category="all"]').getAttribute('aria-pressed'), 'true')
  assert.equal(await rate.getAttribute('aria-pressed'), 'true')
  assert.equal(page.url(), origin + '/?tarif=croissant#artiste-82')
  await page.goto(origin + '/photographer.html?id=243&categorie=voyage-arch')
  const marcel = page.locator('.artist-chip[href*="id=195"]')
  await marcel.waitFor()
  assert.match(await marcel.getAttribute('href'), /categorie=voyage-arch/)
  assert.doesNotMatch(await page.locator('.artist-chip[href*="id=82"]').getAttribute('href'), /categorie=/)
  await marcel.click()
  await page.locator('.artist-chip[aria-current][href*="id=195"]').waitFor()
  await page.locator('.back-link').click()
  await page.locator('#artiste-195 .folio-name a:focus').waitFor()
  assert.equal(await page.locator('[data-category="voyage-arch"]').getAttribute('aria-pressed'), 'true')
}

async function checkTiedLikes(page) {
  await page.goto(origin + '/photographer.html?id=925')
  const cards = page.locator('.media-card')
  const ids = () => cards.evaluateAll(list => list.map(el => el.dataset.mediaId))
  await cards.first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const original = await ids()
  const card = page.locator('[data-media-id="' + original[4] + '"]')
  const like = card.locator('.like-button')
  const ranked = [original[0], original[4], ...original.slice(1, 4), ...original.slice(5)]
  await like.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const top = (await like.boundingBox()).y
  await like.press('Enter')
  assert.deepEqual(await ids(), ranked)
  assert(await like.evaluate(el => el === document.activeElement))
  assert(Math.abs((await like.boundingBox()).y - top) < 2)
  await like.press('Enter')
  assert.deepEqual(await ids(), original)

  const title = card.locator('.media-title-btn')
  await title.press('Enter')
  const position = page.locator('#lightbox-position')
  const initial = await position.innerText()
  await page.locator('#like-work').press('Enter')
  assert.deepEqual(await ids(), ranked)
  assert.equal(await position.innerText(), initial)
  await page.keyboard.press('Escape')
  await card.locator('.media-title-btn:focus').waitFor()
  await title.press('Enter')
  assert.match(await position.innerText(), /^2 /)
  await page.keyboard.press('Escape')
  await page.locator('#sort-select').selectOption('date')
  const byDate = await ids()
  await like.press('Enter')
  assert.deepEqual(await ids(), byDate)
}

async function checkPortfolio(page, width) {
  await page.goto(origin + '/photographer.html?id=195')
  await page.locator('.media-title').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const current = await page.locator('.artist-chip[aria-current]').boundingBox()
  assert(current.x >= 0 && current.x + current.width <= width)
  await page.locator('.artist-chip').last().focus()
  for (let i = 0; i < 5; i++) {
    // WebKit on Windows omits anchors from the default Tab sequence.
    if (engine === 'webkit') await page.locator('.artist-chip').nth(4 - i).focus()
    else await page.keyboard.press('Shift+Tab')
    assert(await page.locator('.artist-chip:focus').evaluate(el => {
      const rect = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }))
  }
  const image = await page.locator('.media-button img').first().elementHandle()
  const distant = page.locator('.media-button img').last()
  if (width === 320) assert.equal(await distant.getAttribute('src'), null)
  await distant.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.querySelector('.media-card:last-child .media-button img')?.naturalWidth > 0)
  await page.locator('#sort-select').selectOption('price')
  const prices = await page.locator('.media-sub').allTextContents()
  assert.match(prices[0], /60\s*€$/)
  assert.match(prices.at(-1), /65\s*€$/)
  // Pause in the same task as the reorder. Even fast browsers must
  // produce a stable paper layout while cards are still moving.
  const sorted = await page.locator('#sort-select').evaluate(sort => {
    sort.value = 'title'
    sort.dispatchEvent(new Event('change'))
    const moves = document.getAnimations().filter(a => a.effect.target.matches('.media-card'))
    for (const move of moves) {
      move.pause()
      move.currentTime = 20
    }
    return moves.length
  })
  assert.equal(sorted > 0, motion)
  assert(await image.evaluate(el => el.isConnected))
  // Ctrl+P before selecting a work must not print a private draft.
  await page.locator('.profile-actions button').click()
  await page.locator('#message').fill('Brouillon privé')
  await page.emulateMedia({ media: 'print' })
  assert(await page.locator('#contact-modal').isHidden())
  assert(await page.locator('.media-title').first().isVisible())
  assert(await page.locator('.media-button').first().isHidden())
  assert(await page.locator('.media-card').evaluateAll(cards =>
    cards.every(card => getComputedStyle(card).transform === 'none')))
  await checkPaper(page, 'portfolio list')
  if (motion) await page.evaluate(() => {
    for (const card of document.querySelectorAll('.media-card')) {
      for (const animation of card.getAnimations()) animation.finish()
    }
  })
  await page.emulateMedia({ media: 'screen' })
  assert.equal(await page.locator('#message').inputValue(), 'Brouillon privé')
  await page.keyboard.press('Escape')
  // Synchronous reopening leaves the old close event in the browser queue.
  await page.locator('.media-title-btn').first().click()
  await page.evaluate(async () => {
    const dialog = document.querySelector('#lightbox')
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }))
    dialog.close()
    document.querySelectorAll('.media-title-btn')[1].click()
    await closed
  })
  assert.equal(await page.locator('#lightbox-media :is(img,video)').count(), 1)
  assert.equal(new URL(page.url()).searchParams.get('oeuvre'), await page.locator('.proof-toggle').nth(1).getAttribute('data-id'))
  await page.keyboard.press('Escape')
}

async function checkWorkReview(page) {
  const workId = await page.locator('.proof-toggle').first().getAttribute('data-id')
  await page.locator('.proof-toggle').first().click()
  const title = await page.locator('.media-title').first().innerText()
  const review = page.locator('#proof-review')
  const like = page.locator('.media-card[data-media-id="' + workId + '"] .like-button')
  const numberIn = async locator => Number.parseInt(await locator.textContent(), 10)
  const total = page.locator('#hero-total-likes')
  const boardJump = page.locator('.proof-jump:visible')
  assert.equal(await boardJump.count(), 1)
  await boardJump.press('Enter')
  await page.locator('#proof-review:focus').waitFor()
  assert((await page.locator('#proof-return').innerText()).includes(title))
  const beforeLikes = await numberIn(total)
  const beforeWork = await numberIn(like.locator('.like-count'))
  await page.locator('#proof-return').press('Enter')
  await page.locator('#project-' + workId + ':focus').waitFor()
  assert(await page.locator('#proof-return').isHidden())
  await like.click()
  assert.equal(await numberIn(total), beforeLikes + 1)
  await page.locator('.proof-toggle').nth(1).click()
  await page.locator('#sort-select').selectOption('date')
  await page.locator('#proof-order summary').click()
  const strip = page.locator('#proof-strip button')
  const secondId = await strip.last().getAttribute('data-id')
  await page.locator('.proof-toggle[aria-pressed=false]').first().click()
  const before = await strip.evaluateAll(items => items.map(item => item.dataset.id))
  const last = before.pop()
  const photo = await strip.last().locator('img').elementHandle()
  await page.locator('#proof-order li:last-child .move-first').focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await page.locator('#proof-order li:first-child .move-down:focus').waitFor()
  assert(await photo.evaluate(el => el === document.querySelector('#proof-strip img')))
  assert.equal(new URL(await page.locator('#proof-link').inputValue()).searchParams.get('references'),
    [last, ...before].join(','))
  assert.equal(await page.locator('#proof-order li:first-child img').getAttribute('src'),
    await strip.first().locator('img').getAttribute('src'))
  await audit(page, 'Sélection')
  if (page.viewportSize().width === 320) {
    const largeOrder = await page.addStyleTag({ content: '#proof-order {font-size:2rem;letter-spacing:.12em}' })
    assert(await page.locator('#proof-order li').evaluateAll(rows => rows.every(row =>
      row.querySelector('span').getBoundingClientRect().bottom <= row.querySelector('button').getBoundingClientRect().top)))
    await largeOrder.evaluate(style => style.remove())
  }
  await page.locator('#proof-order li:nth-child(2) .move-down').press('Enter')
  await page.locator('#proof-order li:last-child .move-up:focus').waitFor()
  await page.locator('#proof-clear').click()
  await page.locator('#project-' + workId).click()
  assert(await page.locator('#proof-undo').isHidden())
  assert.equal(await page.locator('#proof-strip button').count(), 1)
  await page.locator('#project-' + secondId).click()
  await review.click()
  assert.equal(await page.locator('.lightbox-frame').count(), 2)
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await page.emulateMedia({ media: 'print' })
  assert(await page.locator('#proof-strip').isHidden())
  assert(await page.locator('.work-print img').isVisible())
  assert((await page.locator('.work-print figcaption').innerText()).includes(title))
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: null })
  assert.equal(await page.locator('.work-print').count(), 0)
  const viewerLike = page.locator('#like-work')
  assert.equal(await viewerLike.getAttribute('aria-pressed'), 'true')
  assert.equal(await numberIn(viewerLike.locator('.like-count')), beforeWork + 1)
  await viewerLike.press('Enter')
  assert.equal(await like.getAttribute('aria-pressed'), 'false')
  assert.equal(await numberIn(total), beforeLikes)
  assert.equal(await numberIn(page.locator('#total-likes')), beforeLikes)
  assert((await page.locator('#lightbox-title').innerText()).includes(title))
  await page.keyboard.press('ArrowRight')
  await page.locator('#choose-work').click()
  await page.keyboard.press('Escape')
  await page.locator('#proof-review:focus').waitFor()
  await review.click()
  assert.equal(await page.locator('.lightbox-frame').count(), 1)
  assert(await page.locator('#lightbox-next').isDisabled())
  await page.locator('#choose-work').click()
  await page.keyboard.press('Escape')
  await page.locator('#media-filters [aria-pressed=true]:focus').waitFor()
  assert(await review.isHidden())
  return { workId, title, review }
}

async function checkProofBoard(page, width, { review, title }) {
  await page.locator('#sort-select').selectOption('title')
  await page.locator('.proof-toggle').first().click()
  await page.locator('.proof-toggle').nth(1).click()
  const ordered = page.locator('#proof-strip button')
  const ids = () => ordered.evaluateAll(buttons => buttons.map(button => button.dataset.id))
  const originalOrder = await ids()
  const undo = page.locator('#proof-undo')
  const boardPrice = page.locator('#proof-count')
  assert.match(await boardPrice.innerText(), /120\s€/)
  const boardUrl = await page.locator('#proof-link').inputValue()
  await ordered.first().press('Enter')
  assert.deepEqual(await ids(), originalOrder.slice(1))
  assert.match(await boardPrice.innerText(), /60\s€/)
  assert.deepEqual(await page.evaluate(() => history.state.referenceIds.map(String)), originalOrder.slice(1))
  await undo.press('Enter')
  assert.deepEqual(await ids(), originalOrder)
  assert(await ordered.first().evaluate(el => el.matches(':focus')))
  assert.equal(await page.locator('#proof-link').inputValue(), boardUrl)
  assert(await undo.isHidden())
  await review.click()
  await page.locator('#choose-work').click()
  await page.locator('#choose-work').click()
  await page.keyboard.press('Escape')
  assert.deepEqual(await ids(), originalOrder)
  assert(await undo.isHidden())
  await page.locator('#proof-order summary').click()
  await page.locator('#proof-order button:enabled').first().click()
  assert.deepEqual(await ids(), [...originalOrder].reverse())
  assert.equal(new URL(await page.locator('#proof-link').inputValue()).searchParams.get('references'),
    [...originalOrder].reverse().join(','))
  assert.match(await page.locator('#proof-order [role=status]').innerText(), /position 2 sur 2/)
  assert.equal(await page.locator('#proof-order li:last-child button:focus').count(), 1)
  await page.locator('#proof-clear').press('Enter')
  assert(await undo.evaluate(el => el.matches(':focus')))
  assert.deepEqual(await ids(), [])
  assert.deepEqual(await page.evaluate(() => history.state.referenceIds), [])
  assert.equal(await page.locator('#proof-link').inputValue(), '')
  assert.equal(await page.locator('.proof-toggle[aria-pressed=true]').count(), 0)
  await undo.press('Enter')
  assert(await review.evaluate(el => el.matches(':focus')))
  assert.deepEqual(await ids(), [...originalOrder].reverse())
  assert.equal(new URL(await page.locator('#proof-link').inputValue()).searchParams.get('references'),
    [...originalOrder].reverse().join(','))
  await page.locator('#proof-order summary').click()
  await page.locator('#proof-order li:last-child button:enabled').press('Enter')
  assert.deepEqual(await ids(), originalOrder)
  await page.locator('#proof-order summary').click()
  await page.locator('.proofs .proof-share summary').click()
  const boardField = page.locator('#proof-link')
  await boardField.click()
  await page.waitForFunction(() => {
    const field = document.querySelector('#proof-link')
    return field.selectionStart === 0 && field.selectionEnd === field.value.length && field.value
  })
  const boardSize = await page.addStyleTag({ content:
    'html{font-size:200%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
  assert(await page.locator('.proofs').evaluate(board => board.scrollWidth <= board.clientWidth))
  await boardSize.evaluate(el => el.remove())
  const sharedSelection = await boardField.inputValue()
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async value => { window.copiedSelection = value } },
  }))
  await page.locator('.proofs .copy-row button').click()
  assert.equal(await page.evaluate(() => window.copiedSelection), sharedSelection)
  assert.equal(await page.locator('.proofs .proof-share [role=status]').innerText(), 'Lien copié')
  await page.locator('#proof-pair').press('Enter')
  const pair = page.locator('#diptych select')
  const pairIds = () => pair.evaluateAll(selects => selects.map(el => el.value))
  assert.deepEqual(await pairIds(), originalOrder)
  if (width === 320) {
    const viewport = page.viewportSize()
    for (const w of [480, 540, 568, 812]) {
      await page.setViewportSize({ width: w, height: 320 })
      assert(await page.locator('#diptych').evaluate(dialog => {
        const [left, right] = [...dialog.querySelectorAll('figure img')]
        const a = left.getBoundingClientRect()
        const b = right.getBoundingClientRect()
        return a.right <= b.left && a.top === b.top && a.top >= 0 &&
          a.height >= 160 && a.bottom <= innerHeight && b.bottom <= innerHeight &&
          [left, right].every(img => getComputedStyle(img).objectFit === 'contain') &&
          dialog.scrollWidth <= dialog.clientWidth
      }), 'Show both uncropped works side by side at ' + w)
    }
    await page.setViewportSize(viewport)
    assert.deepEqual(await pairIds(), originalOrder)
  }
  const pairField = page.locator('#diptych-link')
  assert.equal(await pairField.inputValue(), sharedSelection + '&vue=diptyque')
  await pair.first().selectOption(originalOrder[1])
  await page.locator('#diptych summary').click()
  await pairField.click()
  await page.waitForFunction(() => {
    const field = document.querySelector('#diptych-link')
    return field.selectionStart === 0 && field.selectionEnd === field.value.length && field.value
  })
  const pairLink = await pairField.inputValue()
  const copyPair = page.locator('#diptych .copy-row button')
  const copyStatus = page.locator('#diptych .proof-share [role=status]')
  await copyPair.press('Enter')
  assert.equal(await page.evaluate(() => window.copiedSelection), pairLink)
  assert.equal(await copyStatus.innerText(), 'Lien copié')
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => new Promise(resolve => { window.finishCopy = resolve })
  })
  await copyPair.press('Enter')
  await page.evaluate(() => {
    const summary = document.querySelector('#diptych summary')
    summary.click()
    summary.click()
    window.finishCopy()
  })
  assert.equal(await copyStatus.innerText(), '')
  await copyPair.press('Enter')
  await pair.first().selectOption(originalOrder[0])
  await pair.first().selectOption(originalOrder[1])
  await page.evaluate(() => window.finishCopy())
  assert.equal(await copyStatus.innerText(), '')
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error('denied') }
  })
  await copyPair.click()
  await page.locator('#diptych-link:focus').waitFor()
  assert.equal(await pairField.evaluate(input => input.value.slice(input.selectionStart, input.selectionEnd)), pairLink)
  assert.match(await copyStatus.innerText(), /manuellement/)
  assert(await copyStatus.evaluate(status => {
    const dialog = status.closest('dialog')
    const bounds = dialog.getBoundingClientRect()
    return status.getBoundingClientRect().bottom <= bounds.bottom + 1 &&
      dialog.querySelector('.diptych-head button').getBoundingClientRect().top >= bounds.top - 1
  }))
  assert.equal(new URL(pairLink).searchParams.get('references'), [...originalOrder].reverse().join(','))
  assert.deepEqual(await pairIds(), [...originalOrder].reverse())
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('#diptych img')]
    return images.length === 2 && images.every(img => img.naturalWidth && img.alt)
  })
  assert.equal(await page.locator('#diptych video').count(), 0)
  await audit(page, 'Diptyque')
  await page.emulateMedia({ media: 'print' })
  assert(await page.locator('#proof-strip').isHidden())
  assert(await page.locator('#diptych .proof-share').isHidden())
  assert(await page.locator('#diptych-print').isHidden())
  assert.equal(await page.locator('.diptych-credit').innerText(), await page.locator('.profile-title').textContent())
  const printedPair = page.locator('#diptych figcaption .sr-only')
  assert.equal(await printedPair.count(), 2)
  assert.equal(await printedPair.last().textContent(), title + ' · ')
  assert(await printedPair.last().evaluate(el => getComputedStyle(el).clipPath === 'none'))
  await checkPaper(page, 'diptych')
  await page.emulateMedia({ media: 'screen' })
  assert(await page.locator('#diptych-print').isVisible())
  await page.keyboard.press('Escape')
  await page.locator('#proof-pair:focus').waitFor()
  assert.deepEqual(await ids(), originalOrder)
  assert.equal(await boardField.inputValue(), sharedSelection)
  await page.emulateMedia({ media: 'print' })
  const prints = page.locator('#proof-strip strong:visible')
  assert.equal(await prints.count(), 2)
  assert.equal(await prints.first().textContent(), title)
  assert(await page.locator('.profile-title').isVisible())
  assert(await page.locator('#media-gallery').isHidden())
  assert(await page.locator('#proof-link').isHidden())
  assert(await page.locator('#proof-print').isHidden())
  await checkPaper(page, 'contact sheet')
  await page.emulateMedia({ media: 'screen' })
  assert(await page.locator('#proof-print').isVisible())
  return { originalOrder, boardField, sharedSelection, pairIds, pairLink }
}

async function checkBrief(page, { workId, title }, { sharedSelection }) {
  await page.locator('#proof-contact').click()
  await page.locator('#contact-title:focus').waitFor()
  assert((await page.locator('#contact-references').innerText()).includes(title))
  await page.locator('#work-notes summary').press('Enter')
  const previews = page.locator('#work-fields img, #proof-strip img')
  assert(await previews.evaluateAll(images => images.length > 1 && images.every(img => getComputedStyle(img).objectFit === 'contain')))
  const photo = await page.locator('#work-fields img').first().boundingBox()
  const note = page.locator('#work-notes textarea').first()
  const field = await note.boundingBox()
  if (page.viewportSize().width === 1366) {
    assert(photo.width >= 120 && photo.x + photo.width <= field.x && photo.y + photo.height > field.y)
  } else {
    assert(photo.y + photo.height <= field.y)
  }
  await note.fill('Lumière <douce>')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#first-name').fill(' \u200b ')
  await page.locator('#last-name').fill('\u3164\u2800')
  await page.locator('#message').fill('\u0301')
  await page.locator('#email').fill('incomplete')
  await page.locator('#contact-form button[type=submit]').click()
  assert.equal(await page.locator('#contact-form [aria-invalid=true]').count(), 4)
  assert.match(await page.locator('#email-error').innerText(), /format/)
  assert(await page.locator('#first-name').evaluate(el => el.matches(':focus')))
  await page.locator('#first-name').fill('Ada')
  assert.equal(await page.locator('#contact-issues').innerText(), '3 champs à corriger.')
  const view = page.viewportSize()
  if (view.width === 320) {
    await page.setViewportSize({ width: 320, height: 460 })
    const spacing = await page.addStyleTag({ content:
      'html{font-size:200%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
    for (const [field, value] of [['last-name', 'Test'], ['email', 'demo@example.org'], ['message', 'Test']]) {
      await page.locator('#contact-form button[type=submit]').click()
      const current = page.locator('#' + field + ':focus')
      assert(await current.evaluate(el => {
        const dialog = el.closest('dialog')
        const bounds = dialog.getBoundingClientRect()
        const group = el.closest('.contact-field').getBoundingClientRect()
        return dialog.scrollWidth <= dialog.clientWidth && group.top >= bounds.top && group.bottom <= bounds.bottom
      }), 'The label, field and error should fit together for ' + field)
      await current.fill(value)
    }
    await spacing.evaluate(el => el.remove())
    await page.setViewportSize(view)
  }
  for (const [id, value] of Object.entries({
    'first-name': 'ليلى (Léa)', 'last-name': 'منصور', email: 'demo@example.org', message: 'Test <studio>\nصورة؟',
  })) await page.locator('#' + id).fill(value)
  await page.locator('#contact-form button[type=submit]').click()
  await page.mouse.click(2, 2)
  assert(await page.locator('#contact-review').isVisible())
  const brief = await page.locator('#contact-preview').innerText()
  assert(brief.includes('Test <studio>\nصورة؟'))
  assert(brief.includes('ليلى (Léa) منصور · demo@example.org'))
  assert.equal(await page.locator('#first-name').evaluate(el => getComputedStyle(el).direction), 'rtl')
  assert.equal(await page.locator('#contact-preview').evaluate(el => getComputedStyle(el).unicodeBidi), 'plaintext')
  assert(brief.includes('Lumière <douce>'))
  // Some Windows engines return native line endings for selected text.
  const selectedBrief = () => page.evaluate(() => getSelection().toString().replaceAll('\r\n', '\n'))
  await page.locator('#select-contact').press('Enter')
  assert.equal(await selectedBrief(), brief)
  await page.locator('#edit-contact').click()
  assert.equal(await page.locator('#contact-export').textContent(), '')
  assert.equal(await page.locator('#contact-preview').textContent(), '')
  assert.equal(await note.inputValue(), 'Lumière <douce>')
  const choices = page.locator('#work-fields input')
  const bulk = page.locator('#include-all input')
  assert(await bulk.isChecked())
  const price = page.locator('#included-price')
  assert.match(await price.innerText(), /120\s€/)
  await bulk.press('Space')
  assert.equal(await page.locator('#included-count').innerText(), '· 0 / 2')
  assert(await price.isHidden())
  assert.equal(await page.locator('#work-fields textarea:visible').count(), 0)
  await choices.last().check()
  assert(await bulk.evaluate(box => box.indeterminate))
  assert.match(await price.innerText(), /60\s€/)
  assert.match(await page.locator('#proof-count').textContent(), /120\s€/)
  await bulk.press('Space')
  assert.equal(await note.inputValue(), 'Lumière <douce>')
  assert.equal(await page.locator('#included-count').innerText(), '· 2 / 2')
  await choices.first().uncheck()
  assert(await note.isHidden())
  await page.locator('#contact-form button[type=submit]').click()
  const subset = await page.locator('#contact-preview').innerText()
  assert(!subset.includes('Lumière') && !subset.includes('oeuvre=' + workId))
  assert(!subset.includes('references=') && subset.includes('oeuvre='))
  await page.locator('#edit-contact').click()
  await choices.last().uncheck()
  await page.locator('#contact-form button[type=submit]').click()
  assert.doesNotMatch(await page.locator('#contact-preview').innerText(), /Références|oeuvre=/)
  await page.locator('#edit-contact').click()
  await choices.last().check()
  await choices.first().check()
  assert.equal(await note.inputValue(), 'Lumière <douce>')
  await page.locator('#contact-form button[type=submit]').click()
  assert.equal(await page.locator('#contact-preview').innerText(), brief)
  assert(brief.includes(origin + '/photographer.html?id=195&oeuvre=' + workId))
  await page.locator('#save-contact').evaluate(button => {
    const create = URL.createObjectURL
    URL.createObjectURL = () => { throw new DOMException('Denied', 'SecurityError') }
    try { button.click() } finally { URL.createObjectURL = create }
  })
  assert.match(await page.locator('#contact-export').innerText(), /Téléchargement indisponible/)
  assert.equal(await selectedBrief(), brief)
  const download = page.waitForEvent('download')
  await page.locator('#save-contact').click()
  const file = await download
  assert.equal(file.suggestedFilename(), 'projet-fisheye.txt')
  assert.equal(await page.locator('#contact-export').textContent(), '')
  assert.equal(require('node:fs').readFileSync(await file.path(), 'utf8'), brief)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#message').value)
  assert.equal(await page.locator('#contact-form [aria-invalid]').count(), 0)
  assert.equal(await page.locator('#work-notes textarea').count(), 0)
  assert.equal(await page.locator('#contact-issues').textContent(), '')
  const board = brief.split('\n').find(line => line.includes('&references='))
  assert.equal(board, sharedSelection)
  assert(board.startsWith(origin + '/photographer.html?id=195&references=' + workId + '%2C'))
  return board
}

async function checkSharedBoard(page, { workId, title, review }, board, { boardField }) {
  await page.goto(board + '&references=99999999')
  await page.locator('#proof-review:focus').waitFor()
  assert(await page.locator('#proof-notice').isVisible())
  assert.equal(await page.locator('#proof-artist').textContent(), await page.locator('.profile-title').textContent())
  assert(await page.locator('#proof-count').evaluate(el => {
    const rect = el.getBoundingClientRect()
    return document.elementFromPoint(rect.left + 2, rect.top + 2) === el
  }))
  assert.equal(await boardField.inputValue(), board)
  await page.locator('#proof-strip button').last().click()
  assert(await page.locator('#proof-notice').isHidden())
  await page.goto(board + '&extra=private')
  await page.locator('#proof-review:focus').waitFor()
  assert.equal(await page.locator('.proof-toggle[aria-pressed=true]').count(), 2)
  await review.click()
  assert((await page.locator('#lightbox-title').innerText()).includes(title))
  assert.equal(await page.locator('#choose-work').getAttribute('aria-pressed'), 'true')
  assert(await page.locator('#lightbox').evaluate(el => el.scrollWidth <= el.clientWidth))
  // A delayed clipboard response must not steal focus after another visit
  // to the same work. Use a stub so the real clipboard is never touched.
  const interrupted = await page.evaluate(async () => {
    let reject
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => new Promise((_, fail) => { reject = fail }) },
    })
    document.querySelector('#share-work').click()
    document.querySelector('#lightbox-next').click()
    document.querySelector('#lightbox-prev').click()
    document.querySelector('#choose-work').focus()
    reject(new Error('denied'))
    await Promise.resolve()
    return !document.querySelector('#work-link').hidden || document.activeElement.id !== 'choose-work'
  })
  assert.equal(interrupted, false)
  // The visitor may continue working on this same photo while the
  // permission prompt is pending. The fallback stays available on return.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => new Promise((_, reject) => { window.rejectCopy = reject })
  })
  await page.locator('#share-work').press('Enter')
  await page.locator('#choose-work').focus()
  await page.evaluate(() => window.rejectCopy(new Error('denied')))
  await page.locator('#work-link').waitFor()
  assert(await page.locator('#choose-work').evaluate(el => el.matches(':focus')))
  await page.locator('#work-link').click()
  await page.waitForFunction(() => {
    const field = document.querySelector('#work-link')
    return field.selectionStart === 0 && field.selectionEnd === field.value.length && field.value
  })
  await page.locator('#lightbox-next').click()
  await page.locator('#lightbox-prev').click()
  // Simulate denied clipboard access without writing to the system clipboard.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => { throw new Error('denied') } },
  }))
  await page.locator('#share-work').click()
  const manual = page.locator('#work-link')
  assert.equal(await manual.inputValue(), origin + '/photographer.html?id=195&oeuvre=' + workId)
  await audit(page, 'Visionneuse')
  assert(await manual.evaluate(el => el.matches(':focus') && el.selectionEnd === el.value.length))
  const original = page.url()
  await page.locator('#lightbox-next').press('Shift+ArrowLeft')
  assert.equal(page.url(), original)
  await manual.focus()
  await page.keyboard.press('ArrowLeft')
  assert.equal(page.url(), original)
  await page.locator('#lightbox-next').click()
  assert(await manual.isHidden())
  assert(await page.locator('#share-work').isVisible())
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('End')
  const work = await page.locator('#lightbox-title').innerText()
  await page.reload()
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(await page.locator('#lightbox-title').innerText(), work)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !location.search.includes('oeuvre'))
  const retained = await page.locator('#proof-strip button').first().elementHandle()
  await page.locator('#proof-strip button').last().click()
  assert(await retained.evaluate(el => el.isConnected && el.matches(':focus')))
  assert.equal(await boardField.inputValue(), origin + '/photographer.html?id=195&references=' + workId)
  await page.locator('#proof-contact').click()
  await page.locator('#message').fill('Brouillon privé')
  await audit(page, 'Contact')
  const largeType = await page.addStyleTag({ content: 'html{font-size:200%!important}' })
  const groups = page.locator('.name-fields:visible')
  await groups.first().waitFor()
  assert(await groups.evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth)))
  await largeType.evaluate(el => el.remove())
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  assert(await page.locator('#contact-modal').isHidden())
  assert.equal(await page.locator('#message').inputValue(), '')
  assert.equal(await page.locator('#proof-strip button').count(), 1)

  await page.locator('#proof-contact').click()
  await page.locator('#message').fill('Navigation privée')
  await page.locator('#work-notes summary').click()
  assert(await page.locator('#include-all').isHidden())
  await page.locator('#work-notes textarea').fill('Note confidentielle')
  const visit = await page.evaluate(() => JSON.stringify(history.state))
  assert(!visit.includes('Navigation privée') && !visit.includes('Note confidentielle'))
}

async function checkSelectionHistory(page, { originalOrder, boardField, pairIds, pairLink }) {
  await page.goto(origin)
  await page.goBack()
  await page.locator('#proof-review').waitFor()
  await page.waitForFunction(() => document.readyState === 'complete' &&
    document.querySelector('#message')?.value === '' && !document.querySelector('#contact-modal').open)
  await page.locator('#proof-contact').click()
  assert.equal(await page.locator('#message').inputValue(), '')
  assert.equal(await page.locator('#work-notes textarea').count(), 1)
  assert.equal(await page.locator('#work-notes textarea').inputValue(), '')
  await page.keyboard.press('Escape')
  const sharedUrl = page.url()
  await page.locator('#proof-strip button').click()
  await page.locator('#proof-undo:focus').press('Enter')
  assert.equal(await page.locator('#proof-strip button:focus').count(), 1)
  await page.locator('#proof-strip button').click()
  await page.reload()
  assert(await page.locator('#proof-undo').isHidden())
  await page.locator('.media-title').first().waitFor()
  assert.equal(await page.locator('#proof-strip button').count(), 0)
  await page.locator('.proof-toggle').nth(1).click()
  await page.locator('.proof-toggle').first().click()
  const localLink = await boardField.inputValue()
  assert.equal(page.url(), sharedUrl)
  await page.reload()
  await page.locator('#proof-review').waitFor()
  assert.equal(await boardField.inputValue(), localLink)
  await page.goto(pairLink)
  await page.locator('#diptych[open]').waitFor()
  assert.deepEqual(await pairIds(), [...originalOrder].reverse())
  await page.keyboard.press('Escape')
  await page.locator('#proof-pair:focus').waitFor()
  await page.waitForURL(url => !url.searchParams.has('vue'))
  await page.reload()
  await page.locator('#proof-review').waitFor()
  assert(await page.locator('#diptych').isHidden())
  await page.goto(pairLink + '&vue=diptyque')
  await page.locator('#proof-review').waitFor()
  assert(await page.locator('#diptych').isHidden())
}

async function checkWorkSearch(page) {
  await page.goto(origin)
  const open = page.locator('#open-search')
  // The key press can race the catalogue fetch. Only a visible trigger
  // is reachable from the keyboard, even after the document loads.
  await open.waitFor()
  await open.press('Enter')
  const query = page.locator('#work-query')
  await page.locator('#work-query:focus').waitFor()
  const y = (await query.boundingBox()).y
  const hits = page.locator('#search-hits a')
  const examples = page.locator('.search-examples button')
  assert.equal(await examples.count(), 6)
  await audit(page, 'Sujets')
  const vertical = page.locator('#search-formats button').filter({ hasText: 'Vertical' })
  await vertical.press('Enter')
  assert.equal(await hits.count(), 31)
  await page.locator('#work-query:focus').waitFor()
  // Firefox may reject decode() before the first lazy request has begun.
  await page.waitForFunction(() => document.querySelector('#search-hits img')?.naturalWidth > 0)
  assert(await hits.first().locator('img').evaluate(image =>
    image.naturalWidth < image.naturalHeight && getComputedStyle(image).objectFit === 'contain'))
  await query.fill('portraits N&B')
  assert.equal(await hits.count(), 5)
  await query.fill('photos en format carré')
  assert.equal(await hits.count(), 1)
  await query.fill('')
  for (const example of await examples.all()) {
    const total = Number(await example.locator('small').innerText())
    const subject = await example.locator('span').innerText()
    await example.click()
    assert.equal(await query.inputValue(), subject)
    assert.equal(await hits.count(), total)
    await query.fill('')
  }
  await query.fill('photos')
  const artistFilter = page.locator('#search-artist')
  const price = page.locator('#search-price')
  const works = () => hits.evaluateAll(links => links.map(a => a.dataset.work))
  const catalogueOrder = await works()
  const horizontal = page.locator('#search-formats [data-shape=Horizontal]')
  assert.match(await horizontal.innerText(), /21/)
  await horizontal.press('Enter')
  assert.equal(await hits.count(), 21)
  assert.equal(await artistFilter.locator('[value="243"]').innerText(), 'Mimi Keel · 2')
  await artistFilter.selectOption('243')
  assert.equal(await hits.count(), 2)
  assert.equal(await horizontal.getAttribute('aria-pressed'), 'true')
  await vertical.press('Enter')
  assert.equal(await hits.count(), 7)
  assert.equal(await artistFilter.inputValue(), '243')
  await artistFilter.selectOption('')
  assert.equal(await hits.count(), 31)
  await horizontal.press('Enter')
  assert.equal(await hits.count(), 21)
  assert.equal(await query.inputValue(), 'photos')
  assert(await hits.evaluateAll(links => links.every(a => a.textContent.includes('horizontal'))))
  await horizontal.press('Enter')
  assert.deepEqual(await works(), catalogueOrder)
  const square = page.locator('#search-formats [data-shape=Carré]')
  await artistFilter.selectOption('527')
  await square.press('Enter')
  assert.equal(await hits.count(), 1)
  assert.equal(await artistFilter.inputValue(), '527')
  await artistFilter.selectOption('')
  assert.equal(await hits.count(), 1)
  await square.press('Enter')
  assert.deepEqual(await works(), catalogueOrder)
  const originalImage = await hits.first().locator('img').elementHandle()
  await query.fill('photo')
  assert(await originalImage.evaluate(image => image === document.querySelector('#search-hits img')))
  await query.fill('photos')
  await price.press('Enter')
  const amounts = await hits.locator('small').evaluateAll(nodes =>
    nodes.map(node => Number(node.textContent.match(/(\d+)\s*€$/)[1])))
  assert.deepEqual(amounts, [...amounts].sort((a, b) => a - b))
  assert.equal(amounts[0], 45)
  assert.equal(amounts.at(-1), 80)
  await price.press('Enter')
  assert.deepEqual(await works(), catalogueOrder)
  assert(await originalImage.evaluate(image => image === document.querySelector('#search-hits img')))
  await originalImage.dispose()
  await price.press('Enter')
  assert.equal(await hits.count(), 53)
  assert.equal(await artistFilter.locator('option').count(), 7)
  if (page.viewportSize().width === 320) {
    const largeText = await page.addStyleTag({ content:
      'html{font-size:200%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
    const ellie = artistFilter.locator('option').filter({ hasText: 'Ellie-Rose' })
    await artistFilter.selectOption(await ellie.getAttribute('value'))
    await artistFilter.focus()
    const label = page.locator('.artist-filter span')
    assert.equal(await label.innerText(), await ellie.textContent())
    assert(await label.evaluate(el => el.scrollWidth <= el.clientWidth))
    assert(await artistFilter.evaluate(el => {
      const area = el.nextElementSibling.getBoundingClientRect()
      return document.elementFromPoint(area.x + 5, area.bottom - 5) === el
    }))
    await artistFilter.selectOption('')
    await largeText.evaluate(el => el.remove())
  }
  assert.equal(await artistFilter.locator('[value="243"]').innerText(), 'Mimi Keel · 9')
  await query.press('Enter')
  await page.keyboard.press('End')
  assert(await hits.last().evaluate(a => a.matches(':focus')))
  assert.equal((await query.boundingBox()).y, y)
  await page.keyboard.press('Home')
  assert(await hits.first().evaluate(a => a.matches(':focus')))
  await artistFilter.selectOption('243')
  assert.equal(await hits.count(), 9)
  assert(await hits.evaluateAll(links => links.every(a => a.textContent.includes('Mimi Keel'))))
  await vertical.press('Enter')
  assert.equal(await hits.count(), 7)
  assert(await vertical.evaluate(el => el.matches(':focus')))
  await hits.last().press('Enter')
  await page.locator('#lightbox[open]').waitFor()
  await page.goBack()
  await page.locator('#search-hits a:focus').waitFor()
  assert.equal(await artistFilter.inputValue(), '243')
  assert.equal(await price.getAttribute('aria-pressed'), 'true')
  assert.equal(await vertical.getAttribute('aria-pressed'), 'true')
  assert.equal(await hits.count(), 7)
  await vertical.press('Enter')
  assert.equal(await hits.count(), 9)
  assert(!await page.evaluate(() => JSON.stringify(history.state).includes('photos')))
  await artistFilter.selectOption('')
  assert.equal(await hits.count(), 53)
  await page.locator('#search-reset').press('Enter')
  await page.locator('#work-query:focus').waitFor()
  assert.equal(await hits.count(), 0)
  assert.equal(await price.getAttribute('aria-pressed'), 'false')
  assert(await vertical.isVisible() && await examples.first().isVisible())
  assert(!await page.evaluate(() => history.state?.searchResults))
  await query.fill('crinière')
  assert(await price.isHidden())
  assert(await artistFilter.isHidden())
  assert.match(await hits.first().innerText(), /crinière/)
  await query.fill('photos de Mimi')
  assert.equal(await hits.count(), 9)
  await query.fill('vidéos chevaux montagnes')
  assert.equal(await hits.count(), 1)
  assert.match(await hits.first().innerText(), /Wild horses in the mountains/)
  await query.fill('vidéos du lac')
  const suggestion = page.locator('#search-suggestions button')
  assert.deepEqual(await suggestion.allTextContents(), ['lac · 2 œuvres', 'vidéos · 6 œuvres'])
  assert.equal(await hits.count(), 0)
  assert.equal(await query.inputValue(), 'vidéos du lac')
  await suggestion.first().press('Enter')
  await page.locator('#work-query:focus').waitFor()
  assert.equal(await hits.count(), 2)
  assert.equal(await suggestion.count(), 0)
  await query.fill('introuvable')
  await page.getByText(/Aucune œuvre trouvée/).waitFor()
  await page.locator('.search-examples button').first().click()
  assert.equal(await hits.count(), 4)
  assert(await page.locator('.search-examples').isHidden())
  assert.equal((await query.boundingBox()).y, y)
  await query.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  assert(await hits.nth(1).evaluate(link => link === document.activeElement))
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.locator('#work-query:focus').waitFor()
  assert(await page.locator('#work-search').evaluate(el => el.scrollWidth <= el.clientWidth))
  await audit(page, 'Recherche')
  await query.press('Escape')
  await page.locator('#open-search:focus').waitFor()
  await page.locator('[data-category="portrait-mode"]').click()
  await page.locator('#rate-order').click()
  await open.press('Enter')
  await query.fill('lac')
  assert.match(await hits.first().getAttribute('href'), /categorie=portrait-mode&tarif=croissant/)
  assert.doesNotMatch(await hits.last().getAttribute('href'), /categorie=/)
  assert.equal(await hits.count(), 2)
  await query.press('Enter')
  const selected = page.locator('#search-hits a:focus')
  const description = await selected.locator('span span').textContent()
  const title = await selected.locator('strong').textContent()
  await selected.press('Enter')
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(await page.locator('#lightbox-title').textContent(), title)
  assert.equal(await page.locator('#lightbox-media img').getAttribute('alt'), description)
  assert(!page.url().includes('lac'))
  await page.goBack()
  await selected.waitFor()
  assert.equal(await hits.count(), 2)
  assert.equal(await selected.locator('strong').textContent(), title)
  assert(!await page.evaluate(() => JSON.stringify(history.state).includes('lac')))
  await selected.press('Enter')
  await page.locator('#lightbox[open]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.back-link').click()
  await page.locator('#rate-order[aria-pressed=true]').waitFor()
  await page.locator('[data-category="portrait-mode"][aria-pressed=true]').waitFor()
  const artist = page.locator('.folio-card:has(.folio-name a:focus)')
  assert.equal(await artist.locator('.triptych-lead-label').textContent(), title)
  assert.equal(await artist.locator('.triptych-lead').getAttribute('aria-description'), description)
}

async function checkCatalogueRecovery(page) {
  await page.goto(origin + '/photographer.html?id=925&oeuvre=73852953')
  await page.locator('#lightbox[open]').waitFor()
  const details = page.locator('[data-media-id="73852953"] .media-sub')
  assert.match(await details.textContent(), /février 2013 · 70/)
  assert.equal(await page.locator('#lightbox-details').textContent(), await details.textContent())
  for (const id of ['082', '82&id=195']) {
    await page.goto(origin + '/photographer.html?id=' + id)
    await page.getByText('Ce portfolio est introuvable.').waitFor()
    assert.equal(await page.locator('.back-link').evaluate(link => link.hash), '')
  }
  const profile = origin + '/photographer.html?id=82'
  await page.goto(profile + '&oeuvre=342550&oeuvre=8328953')
  await page.getByText(/Ce lien désigne plusieurs œuvres/).waitFor()
  assert.equal(await page.locator('#lightbox[open]').count(), 0)
  assert(await page.locator('.media-title').first().isVisible())
  await page.goto(profile)
  await page.locator('#media-filters button').nth(1).click()
  await page.locator('#sort-select').selectOption('title')
  const compact = page.locator('button[data-density="2"]')
  if (await compact.isVisible()) await compact.click()
  const titles = await page.locator('.media-title').allTextContents()
  await page.locator('.media-title').first().click()
  await page.locator('#lightbox[open]').waitFor()
  const sharedWork = page.url()
  // Keep the address usable even after exceeding WebKit's history limit.
  const finalWork = await page.evaluate(() => {
    const next = document.querySelector('#lightbox-next')
    for (let i = 0; i < 121; i++) next.click()
    const title = document.querySelector('#lightbox-title').textContent
    return Array.from(document.querySelectorAll('.media-card')).find(card =>
      card.querySelector('.media-title').textContent === title).dataset.mediaId
  })
  await page.waitForFunction(id => new URL(location.href).searchParams.get('oeuvre') === id, finalWork)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !location.search.includes('oeuvre'))
  await page.locator('.media-title').first().click()
  await page.waitForURL(sharedWork)
  await page.reload()
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(await page.locator('#sort-select').inputValue(), 'title')
  assert.deepEqual(await page.locator('.media-title').allTextContents(), titles)
  if (await compact.isVisible()) assert.equal(await compact.getAttribute('aria-pressed'), 'true')
  await page.goto(origin)
  await page.goto(sharedWork)
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(await page.locator('#sort-select').inputValue(), 'popularity')
  assert(await page.locator('.media-title').count() > titles.length)

  // Leave before the held-arrow debounce expires and return to the last frame.
  const lastFrame = await page.evaluate(() => {
    const next = document.querySelector('#lightbox-next')
    for (let i = 0; i < 13; i++) next.click()
    const title = document.querySelector('#lightbox-title').textContent
    location.assign('/')
    return title
  })
  await page.waitForURL(origin + '/')
  await page.goBack()
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(await page.locator('#lightbox-title').textContent(), lastFrame)

  const direct = origin + '/photographer.html?id=82&oeuvre=342550'
  await page.route('**/scripts/utils/lightbox.js', route => route.abort(), { times: 1 })
  await page.goto(direct)
  await page.getByRole('button', { name: 'Recharger la page' }).click()
  await page.locator('#lightbox[open]').waitFor()
  assert.equal(page.url(), direct)
  if (page.viewportSize().width === 320) {
    for (const [url, ready] of [[origin, '.folio-card'], [direct, '#lightbox[open]']]) {
      let resume
      const held = new Promise(resolve => { resume = resolve })
      await page.route('**/scripts/catalogue.js', async route => {
        await held
        await route.fallback()
      }, { times: 1 })
      await page.goto(url, { waitUntil: 'commit' })
      try {
        await page.locator('#restart:visible').focus()
      } finally {
        resume()
      }
      await page.locator(ready).first().waitFor()
      assert(await page.locator('#restart').isHidden())
    }
  }
  const data = '**/data/photographers.json'
  const { photographers, media } = require('../data/photographers.json')
  const works = media.filter(work => work.photographerId === 82)
  for (const size of [0, 1, 2]) {
    const json = { photographers, media: works.slice(0, size) }
    await page.route(data, route => route.fulfill({ json }), { times: 1 })
    await page.goto(origin)
    await page.locator('#artiste-82').waitFor()
    assert.equal(await page.locator('.triptych-lead').count(), Number(size > 0))
    assert.equal(await page.locator('.triptych-thumb').count(), Number(size === 2))
    assert.equal(await page.locator('#open-search').isVisible(), size > 0)
  }
  await page.route(data, route => route.fulfill({ json: { photographers, media: [] } }), { times: 1 })
  await page.goto(origin + '/photographer.html?id=82')
  await page.getByText('Aucun média dans ce portfolio.').waitFor()
  assert(await page.locator('.gallery-toolbar').isHidden())
  await page.getByText('Confier un projet').click()
  await page.locator('#contact-form').waitFor()

  const retry = page.getByRole('button', { name: 'Réessayer' })
  for (const target of ['/?categorie=voyage-arch', '/photographer.html?id=82&oeuvre=342550']) {
    await page.route(data, route => route.fulfill({ json: { photographers: [null], media: [] } }), { times: 1 })
    await page.route(data, route => route.fulfill({ status: 503 }), { times: 1 })
    await page.goto(origin + target)
    await retry.click()
    await page.locator('button.filter-pill:focus').waitFor()
    await retry.press('Enter')
    if (target.startsWith('/?')) {
      await page.locator('[data-category="voyage-arch"][aria-pressed=true]').waitFor()
      await page.locator('main:focus').waitFor()
    } else {
      await page.locator('#lightbox[open]').waitFor()
    }
    assert.equal(page.url(), origin + target)
    assert.equal(await retry.count(), 0)
  }
}

async function checkLightDirectory(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
  })
  await page.goto(origin)
  const side = page.locator('.triptych-thumb').first()
  await side.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.querySelector('.triptych-thumb img')?.naturalWidth)
  const thumb = await side.locator('img').evaluate(img => img.currentSrc)
  assert(thumb.includes('/thumbs/'))
  assert.equal(await side.locator('img').getAttribute('srcset'), null)
  await side.click()
  await page.waitForFunction(src => {
    const lead = document.querySelector('.triptych-lead img')
    return lead?.naturalWidth && lead.currentSrc === src
  }, thumb.replace('/thumbs/', '/previews/'))
}

async function checkDataSaver(page) {
  await checkLightDirectory(page)
  const originals = []
  page.on('request', request => {
    if (/\/photographers\/82\/.*\.jpg$/i.test(request.url())) originals.push(request.url())
  })
  await page.goto(origin + '/photographer.html?id=82&oeuvre=342550')
  const upgrade = page.locator('#load-original')
  await upgrade.waitFor()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth)
  const zoom = page.getByRole('button', { name: 'Zoom 2×' })
  const surface = page.locator('#lightbox-media')
  const point = await surface.locator('img').evaluate(photo => {
    const rect = photo.getBoundingClientRect()
    const height = Math.min(rect.height, rect.width * photo.naturalHeight / photo.naturalWidth)
    const width = height * photo.naturalWidth / photo.naturalHeight
    const x = rect.x + rect.width / 2
    const y = rect.y + rect.height / 2
    return {
      detail: [x, y - height * 0.12],
      margin: rect.width - width > 4 ? [rect.x + 1, y] : [x, rect.y + 1],
    }
  })
  await page.mouse.click(...point.margin)
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false')
  await page.mouse.click(...point.detail)
  await page.locator('#lightbox-media.zoomed:focus').waitFor()
  const fraction = await surface.evaluate(el => (el.scrollTop + el.clientHeight / 2) / el.scrollHeight)
  assert(Math.abs(fraction - 0.38) < 0.015, 'Center on the clicked detail, excluding letterboxing')
  await page.keyboard.press('Escape')
  await zoom.press('Enter')
  await page.locator('#lightbox-media.zoomed:focus').waitFor()
  await audit(page, 'Zoom sur aperçu')
  await page.emulateMedia({ media: null })
  const beforePrint = await surface.evaluate(el => el.scrollTop)
  await checkPaper(page, 'photographie')
  assert.equal(await surface.evaluate(el => el.scrollTop), beforePrint)
  assert.equal(await page.locator('.work-print').count(), 0)
  const vertical = await surface.evaluate(el => el.scrollTop)
  assert(vertical > 0)
  assert.deepEqual(originals, [])
  const focusPoint = () => surface.evaluate(el => (el.scrollTop + el.clientHeight / 2) / el.scrollHeight)
  await surface.evaluate(el => { el.scrollTop = (el.scrollHeight - el.clientHeight) * 0.7 })
  await page.waitForFunction(() => {
    const el = document.getElementById('lightbox-media')
    return el.scrollTop > (el.scrollHeight - el.clientHeight) * 0.6
  })
  const detail = await focusPoint()
  await upgrade.press('Enter')
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src$=".jpg"]')?.naturalWidth)
  assert.equal(originals.length, 1)
  assert.match(originals[0], /Fashion_Yellow_Beach/)
  await page.locator('#lightbox-media.zoomed:focus').waitFor()
  await surface.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert(Math.abs(await focusPoint() - detail) < 0.01)
  const startY = await surface.evaluate(el => el.scrollTop)
  await page.keyboard.press('ArrowDown')
  await page.waitForFunction(y => document.querySelector('#lightbox-media').scrollTop > y, startY)
  await page.keyboard.press('ArrowRight')
  assert(page.url().includes('oeuvre=342550'))
  await page.keyboard.press('Escape')
  await page.locator('#photo-zoom:focus').waitFor()
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false')
  await zoom.press('Enter')
  await page.keyboard.press('Escape')
  assert(await page.locator('#lightbox').isVisible())
  await zoom.press('Enter')
  await page.locator('#lightbox-next').click()
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('ArrowLeft')
  await upgrade.waitFor()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src$=".webp"]')?.naturalWidth)
  assert.equal(originals.length, 1)

  await page.keyboard.press('End')
  await page.locator('#lightbox-media img').evaluate(image => image.decode())
  await zoom.waitFor()
  await page.waitForFunction(() => {
    const frame = document.querySelector('.lightbox-frame[aria-pressed=true]:last-child')
    return frame && frame.getBoundingClientRect().right <= frame.parentElement.getBoundingClientRect().right + 1
  })
  await page.goto(origin + '/photographer.html?id=82&oeuvre=342550')
  await upgrade.waitFor()
  const preview = '**/previews/82/Fashion_Yellow_Beach.webp'
  const thumbnail = '**/thumbs/82/Fashion_Yellow_Beach.webp'
  const offline = route => route.abort()
  await page.route(preview, offline)
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src*="/thumbs/"]')?.naturalWidth)
  await page.getByText('Miniature uniquement').waitFor()
  assert(await zoom.isHidden())
  await page.route(thumbnail, offline)
  await page.reload()
  await page.getByText(/Aperçu indisponible · Modèle/).waitFor()
  assert.equal(originals.length, 1)
  await page.unroute(preview, offline)
  await page.unroute(thumbnail, offline)
  await page.locator('#lightbox-media button').click()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src*="/previews/"]')?.naturalWidth)
  assert.equal(originals.length, 1)

  await zoom.press('Enter')
  await page.route('**/photographers/82/*.jpg', offline, { times: 1 })
  await upgrade.press('Enter')
  await page.getByRole('button', { name: /Original indisponible/ }).waitFor()
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true')
  assert(await surface.locator('img[src$=".webp"]').isVisible())
  await upgrade.press('Enter')
  await surface.locator('img[src$=".jpg"]').waitFor()
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true')
}

async function checkMediaRecovery(page) {
  const largePreviews = '**/previews/**/*.webp'
  const missingLarge = route => route.abort()
  await page.route(largePreviews, missingLarge)
  await page.goto(origin)
  await page.waitForFunction(() => {
    const image = document.querySelector('.triptych-lead img')
    return image?.naturalWidth > 0 && image.currentSrc.includes('/thumbs/')
  })
  await page.unroute(largePreviews, missingLarge)
  await page.locator('.triptych-lead').first().press('ArrowRight')
  await page.waitForFunction(() => {
    const image = document.querySelector('.triptych-lead img')
    return image?.naturalWidth > 0 && image.currentSrc.includes('/previews/')
  })
  const smallPreviews = '**/thumbs/**/*.webp'
  const missingSmall = route => route.abort()
  await page.route(smallPreviews, missingSmall)
  await page.goto(origin)
  await page.waitForFunction(() => {
    const image = document.querySelector('.triptych-thumb img')
    return image?.naturalWidth > 0 && image.currentSrc.includes('/previews/')
  })
  await page.locator('#open-search').click()
  await page.locator('.search-examples button').filter({ hasText: 'Lac' }).click()
  await page.waitForFunction(() => {
    const image = document.querySelector('#search-hits a img')
    return image?.naturalWidth > 0 && image.currentSrc.includes('/previews/')
  })
  await page.route('**/previews/**/*.webp', missingSmall)
  await page.locator('#work-query').fill('concert')
  const concert = page.locator('#search-hits a').first()
  await concert.waitFor()
  await concert.locator('img').waitFor({ state: 'detached' })
  await page.unroute('**/previews/**/*.webp', missingSmall)
  await page.unroute(smallPreviews, missingSmall)
  await page.locator('#work-query').fill('concerts')
  await page.waitForFunction(() => document.querySelector('#search-hits img')?.naturalWidth > 0)
  const previews = '**/*.webp'
  const offline = route => route.abort()
  await page.route(previews, offline)
  await page.goto(origin)
  await page.locator('.folio-avatar.monogram').first().waitFor()
  const lead = page.locator('.triptych-lead').first()
  await lead.locator('img[hidden]').waitFor({ state: 'attached' })
  const thumb = page.locator('.triptych-thumb').first()
  const next = await thumb.getAttribute('data-title')
  await thumb.click()
  assert.equal(await lead.innerText(), next)
  await lead.locator('img[hidden]').waitFor({ state: 'attached' })
  await page.unroute(previews, offline)
  await lead.press('End')
  await page.waitForFunction(() => document.querySelector('.triptych-lead img:not([hidden])')?.naturalWidth)
  await page.route(previews, offline)
  await page.goto(origin + '/photographer.html?id=243')
  await page.locator('.profile-portrait .monogram').waitFor()
  const card = page.locator('.media-button').first()
  assert.equal(await card.locator('.media-description').innerText(), await card.getAttribute('aria-description'))
  await page.unroute(previews, offline)

  const full = '**/82/Fashion_Yellow_Beach.jpg'
  const preview = '**/previews/82/Fashion_Yellow_Beach.webp'
  const reject = route => route.abort()
  const retry = page.getByRole('button', { name: 'Réessayer' })
  // Hold one request open until the independent interaction succeeds.
  let release
  const pending = new Promise(resolve => { release = resolve })
  await page.route(full, async route => {
    await pending
    await route.fallback()
  }, { times: 1 })
  try {
    await page.goto(origin + '/photographer.html?id=82&oeuvre=342550', { waitUntil: 'domcontentloaded' })
    const photo = page.locator('#lightbox-media img')
    await photo.waitFor()
    assert.match(await photo.evaluate(el => el.style.backgroundImage), /previews.*Yellow_Beach/)
  } finally {
    release()
  }
  await page.waitForFunction(() => {
    const photo = document.querySelector('#lightbox-media img')
    return photo.naturalWidth && !photo.style.backgroundImage
  })

  await page.route(full, reject)
  await page.goto(origin + '/photographer.html?id=82&oeuvre=342550')
  await page.locator('#lightbox-media img[src*="previews"]').waitFor()
  await page.locator('#choose-work').click()
  const thumbnail = '**/thumbs/82/Fashion_Yellow_Beach.webp'
  await page.route(thumbnail, reject)
  await page.route(preview, reject)
  await page.reload()
  await page.getByText(/Photo indisponible · Modèle en tenue jaune/).waitFor()
  await page.locator('#proof-strip button:not(:has(img)) strong').waitFor({ state: 'attached' })
  const unavailableFrame = page.locator('.lightbox-frame[aria-pressed=true]')
  await unavailableFrame.filter({ hasText: /^\d+$/ }).waitFor()
  assert.equal(await unavailableFrame.textContent(), (await page.locator('#lightbox-position').innerText()).split(' ')[0])
  await retry.press('ArrowRight')
  await page.locator('#lightbox-close:focus').waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.getByText(/Photo indisponible · Modèle en tenue jaune/).waitFor()
  assert.equal(await page.locator('#choose-work').getAttribute('aria-pressed'), 'true')
  await page.unroute(full, reject)
  await page.unroute(preview, reject)
  await page.unroute(thumbnail, reject)
  await retry.click()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth > 0)
  assert(await retry.isHidden())
  assert.equal(await page.locator('#choose-work').getAttribute('aria-pressed'), 'true')
  assert(page.url().endsWith('oeuvre=342550'))
  const active = page.locator('.lightbox-frame[tabindex="0"]')
  await active.press('ArrowRight')
  assert(await active.evaluate(el => el.matches(':focus') && el.getAttribute('aria-pressed') === 'true'))

  const videoLink = origin + '/photographer.html?id=82&oeuvre=8328953'
  const clips = []
  await page.route('**/*.mp4', route => {
    clips.push(route.request().url())
    return reject(route)
  })
  await page.goto(origin + '/photographer.html?id=82')
  const description = page.locator('.film-description')
  await description.locator('summary').press('Enter')
  const scene = await description.locator('p:visible').innerText()
  assert.match(scene, /crinière/)
  assert.deepEqual(clips, [])
  const posterPattern = '**/previews/82/Art_Wooden_Horse_Sculpture.webp'
  await page.route(posterPattern, reject)
  await page.goto(videoLink)
  await page.waitForFunction(() => document.querySelector('#lightbox-media video')?.poster.includes('/thumbs/'))
  assert.equal(await page.locator('#lightbox-media video').getAttribute('aria-description'), scene)
  await page.emulateMedia({ media: null })
  await checkPaper(page, 'affiche vidéo')
  await page.locator('#lightbox[open]').waitFor()
  assert.match(await page.locator('#lightbox-details').innerText(), /11 s · 1,2 Mo/)
  assert.equal(await page.locator('#lightbox-media video').getAttribute('preload'), 'none')
  assert(await page.locator('#photo-zoom').isHidden())
  assert.deepEqual(clips, [])
  await page.locator('#lightbox-media').evaluate(container => {
    const video = container.querySelector('video')
    if (video) {
      video.muted = true
      video.play().catch(() => {})
    }
  })
  await page.getByText('Vidéo indisponible').waitFor({ timeout: 20000 })
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth > 0)
  await page.locator('#lightbox-next').click()
  assert(!page.url().includes('oeuvre=8328953'))
  await page.evaluate(() => {
    history.replaceState = () => { throw new DOMException('Denied', 'SecurityError') }
  })
  const title = await page.locator('#lightbox-title').innerText()
  await page.locator('#lightbox-next').click()
  assert.notEqual(await page.locator('#lightbox-title').innerText(), title)
  await page.keyboard.press('Escape')
  await page.locator('#sort-select').selectOption('title')
  assert.equal(await page.locator('#sort-select').inputValue(), 'title')

  // With neither size of still, printing must not fetch the film.
  const thumbPattern = '**/thumbs/82/Art_Wooden_Horse_Sculpture.webp'
  await page.route(thumbPattern, reject)
  await page.goto(videoLink)
  await page.locator('#lightbox[open] video').waitFor()
  const before = clips.length
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  assert.equal(await page.locator('.work-print img').count(), 0)
  assert((await page.locator('.work-print').textContent()).includes(scene))
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  assert.equal(clips.length, before)
  await page.locator('#lightbox-media video').evaluate(video => {
    video.muted = true
    video.play().catch(() => {})
  })
  // WebKit can spend about 14 seconds in the resumable stalled state
  // before reporting a terminal playback error.
  await page.locator('.media-notice').filter({ hasText: scene }).waitFor({ timeout: 20000 })
  await page.unroute(thumbPattern)
  await page.unroute(posterPattern)
  await page.locator('.media-notice button').click()
  await page.waitForFunction(() => document.querySelector('#lightbox-media video')?.poster.includes('/previews/'))
  await page.unroute('**/*.mp4')
  let finish
  const held = new Promise(resolve => { finish = resolve })
  await page.route('**/*.mp4', async route => {
    await held
    await route.abort()
  })
  try {
    await page.goto(origin + '/photographer.html?id=925&oeuvre=83958935', { waitUntil: 'domcontentloaded' })
    const retained = await page.locator('#lightbox-media video').elementHandle()
    await retained.dispatchEvent('stalled')
    const stalled = page.getByText('Chargement de la vidéo interrompu')
    await stalled.waitFor()
    await retained.dispatchEvent('loadeddata')
    assert(await stalled.isHidden())
    await page.locator('#lightbox-next').click()
    assert(await retained.evaluate(video => video.paused && !video.hasAttribute('src')))
  } finally {
    finish()
    await page.unroute('**/*.mp4')
  }
}

async function checkTouch(page) {
  const originals = []
  page.on('request', request => {
    if (request.url().includes('/assets/photographers/')) originals.push(request.url())
  })
  await page.goto(origin)
  await page.waitForFunction(() => document.querySelector('.triptych-lead img')?.naturalWidth > 0)
  await page.goto(origin + '/photographer.html?id=243')
  assert(await page.locator('#sort-select').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 16))
  // Lonesome is a still photo. The most-liked item is a video.
  const first = page.locator('#project-623534343')
  await first.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  assert(await page.getByRole('button', { name: /Ajouter au projet .+/ }).first().isVisible())
  const before = await first.boundingBox()
  await page.touchscreen.tap(before.x + before.width / 2, before.y + before.height / 2)
  await page.locator('#proof-review').waitFor()
  assert(Math.abs((await first.boundingBox()).y - before.y) < 4)
  assert(await page.getByRole('button', { name: /Dans mon projet .+/ }).isVisible())
  assert.deepEqual(originals, [])
  await page.locator('.proof-jump:visible').tap()
  await page.locator('#proof-review:focus').waitFor()
  await page.locator('#proof-return').tap()
  assert(await first.evaluate(el => el === document.activeElement))
  await page.locator('#proof-review').tap()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth > 0)
  assert.equal(originals.length, 1)
  await page.setViewportSize({ width: 320, height: 480 })
  const viewer = page.locator('#lightbox')
  await page.locator('#photo-zoom').tap()
  await page.locator('#lightbox-media.zoomed').waitFor()
  await page.locator('#photo-zoom').tap()
  assert(await viewer.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
  await page.locator('#like-work').tap()
  assert.equal(await page.locator('#like-work').getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 667, height: 320 })
  assert(await viewer.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
  const media = page.locator('#lightbox-media')
  const landscape = await media.boundingBox()
  assert(landscape.height >= 270)
  for (const selector of ['#photo-zoom', '#share-work', '#lightbox-close', '#lightbox-next', '#lightbox-prev']) {
    const rect = await page.locator(selector).boundingBox()
    assert(rect.x >= landscape.x + landscape.width && rect.height >= 44)
  }
  await page.locator('#photo-zoom').tap()
  await page.locator('#lightbox-media.zoomed').waitFor()
  await page.setViewportSize({ width: 360, height: 820 })
  await page.waitForFunction(() => {
    const surface = document.querySelector('#lightbox-media.zoomed')
    return surface && surface.scrollWidth > surface.clientWidth
  })
  await page.locator('#photo-zoom').tap()
  const close = page.locator('#lightbox-close')
  assert((await close.boundingBox()).width >= 44)
  await close.tap()
  await page.locator('#proof-contact').tap()
  await page.locator('#contact-form button[type=submit]').tap()
  assert.equal(await page.locator('[aria-invalid=true]').count(), 4)
  await page.locator('#contact-close').tap()
  // Repeated orientation changes alter Chromium's simulated viewport scale.
  // Run the large-text layout checks after the touch interactions.
  await page.goto(origin + '/photographer.html?id=243&oeuvre=623534343')
  await page.locator('#photo-zoom').waitFor()
  const enlarged = await page.addStyleTag({ content:
    'html{font-size:200%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
  for (const [width, height] of [[320, 480], [480, 320], [520, 320], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height })
    const zoom = page.locator('#photo-zoom')
    assert(await zoom.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight >= 42))
    const rect = await zoom.boundingBox()
    for (const id of ['#share-work', '#choose-work', '#lightbox-close']) {
      const other = await page.locator(id).boundingBox()
      assert(rect.x + rect.width <= other.x || rect.x >= other.x + other.width ||
        rect.y >= other.y + other.height || rect.y + rect.height <= other.y, 'Zoom overlaps ' + id + ' at ' + width)
    }
  }
  await enlarged.evaluate(el => el.remove())
}

async function run() {
  const browser = await browserType.launch({
    executablePath: engine === 'chromium' ? process.env.CHROMIUM_PATH : undefined,
  })
  try {
    const cases = process.argv.includes('--touch') ? [] : [{ width: 320 }, { width: 1366 }]
    cases.push({ width: 360, touch: true })
    for (const { width, touch = false } of cases) {
      const page = await browser.newPage({
        viewport: { width, height: 820 },
        hasTouch: touch,
        isMobile: touch && engine !== 'firefox',
        deviceScaleFactor: touch ? 3 : 1,
        reducedMotion: motion ? 'no-preference' : 'reduce',
      })
      page.setDefaultTimeout(5000)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      // Serve only the checkout. The test never depends on remote services.
      await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        if (url.protocol === 'blob:') return route.continue()
        const relative = decodeURIComponent(url.pathname)
        const file = path.resolve(root, '.' + relative, relative.endsWith('/') ? 'index.html' : '')
        if (!file.startsWith(root + path.sep)) return route.abort()
        return route.fulfill({ path: file })
      })
      if (touch) {
        await checkTouch(page)
        await checkLightDirectory(page)
      } else {
        await check(page, width)
        await checkWorkSearch(page)
        await checkCatalogueRecovery(page)
        await checkMediaRecovery(page)
        await checkDataSaver(page)
      }
      assert.deepEqual(errors, [])
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await page.close()
      console.log(engine, width + 'px', touch ? 'touch OK' : 'OK')
    }
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})

const assert = require('node:assert/strict')
const path = require('node:path')
const engine = process.argv[2] ?? 'chromium'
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
  await page.goto(origin)
  const spacing = await page.addStyleTag({ content:
    'html{font-size:150%!important} *{letter-spacing:.12em!important;line-height:1.5!important;word-spacing:.16em!important}' })
  await page.waitForFunction(() => getComputedStyle(document.documentElement).fontSize === '24px')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await spacing.evaluate(el => el.remove())
  const lead = page.locator('.triptych-lead').first()
  const label = await lead.innerText()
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
  assert.equal(await page.locator('.folio-card').first().evaluate(el => getComputedStyle(el).transitionDuration), '0s')
  const count = page.locator('#directory-count')
  assert(await count.isVisible())
  assert.match(await count.innerText(), /06 photographes\s+59 œuvres/)
  await audit(page, 'Annuaire')
  await page.locator('[data-category="voyage-arch"]').click()
  await page.emulateMedia({ forcedColors: 'active' })
  assert.equal(await page.locator('.filter-pill[aria-pressed=true]').evaluate(el => getComputedStyle(el).textDecorationLine), 'underline')
  await page.emulateMedia({ forcedColors: 'none' })
  assert.match(await count.innerText(), /04 photographes/)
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
  await page.locator('#sort-select').selectOption('title')
  assert(await image.evaluate(el => el.isConnected))
  // Ctrl+P before selecting a work must not print a private draft.
  await page.locator('.profile-actions button').click()
  await page.locator('#message').fill('Brouillon privé')
  await page.emulateMedia({ media: 'print' })
  assert(await page.locator('#contact-modal').isHidden())
  assert(await page.locator('.media-title').first().isVisible())
  assert(await page.locator('.media-button').first().isHidden())
  await checkPaper(page, 'portfolio list')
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
  const workId = await page.locator('.proof-toggle').first().getAttribute('data-id')
  await page.locator('.proof-toggle').first().click()
  const title = await page.locator('.media-title').first().innerText()
  const review = page.locator('#proof-review')
  const like = page.locator('.media-card[data-media-id="' + workId + '"] .like-button')
  const numberIn = async locator => Number.parseInt(await locator.textContent(), 10)
  const total = page.locator('#hero-total-likes')
  const beforeLikes = await numberIn(total)
  const beforeWork = await numberIn(like.locator('.like-count'))
  await like.click()
  assert.equal(await numberIn(total), beforeLikes + 1)
  await page.locator('.proof-toggle').nth(1).click()
  await page.locator('#sort-select').selectOption('date')
  await page.locator('#proof-order summary').click()
  await audit(page, 'Sélection')
  await page.locator('#proof-order summary').click()
  await review.click()
  assert.equal(await page.locator('.lightbox-frame').count(), 2)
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
  await page.locator('#sort-select').selectOption('title')
  await page.locator('.proof-toggle').first().click()
  await page.locator('.proof-toggle').nth(1).click()
  const ordered = page.locator('#proof-strip button')
  const ids = () => ordered.evaluateAll(buttons => buttons.map(button => button.dataset.id))
  const originalOrder = await ids()
  await page.locator('#proof-order summary').click()
  await page.locator('#proof-order button:enabled').first().click()
  assert.deepEqual(await ids(), [...originalOrder].reverse())
  assert.equal(new URL(await page.locator('#proof-link').inputValue()).searchParams.get('references'),
    [...originalOrder].reverse().join(','))
  assert.match(await page.locator('#proof-order [role=status]').innerText(), /position 2 sur 2/)
  await page.locator('#proof-order li:last-child button:focus').press('Enter')
  assert.deepEqual(await ids(), originalOrder)
  await page.locator('#proof-order summary').click()
  await page.locator('.proof-share summary').click()
  const boardField = page.locator('#proof-link')
  await boardField.click()
  await page.waitForFunction(() => {
    const field = document.querySelector('#proof-link')
    return field.selectionStart === 0 && field.selectionEnd === field.value.length && field.value
  })
  const sharedSelection = await boardField.inputValue()
  await page.locator('#proof-pair').press('Enter')
  const pair = page.locator('#diptych select')
  const pairIds = () => pair.evaluateAll(selects => selects.map(el => el.value))
  assert.deepEqual(await pairIds(), originalOrder)
  await pair.first().selectOption(originalOrder[1])
  assert.deepEqual(await pairIds(), [...originalOrder].reverse())
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('#diptych img')]
    return images.length === 2 && images.every(img => img.naturalWidth && img.alt)
  })
  assert.equal(await page.locator('#diptych video').count(), 0)
  await audit(page, 'Diptyque')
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
  await page.locator('#proof-contact').click()
  await page.locator('#contact-title:focus').waitFor()
  assert((await page.locator('#contact-references').innerText()).includes(title))
  await page.locator('#work-notes summary').press('Enter')
  const note = page.locator('#work-notes textarea').first()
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
  for (const [id, value] of Object.entries({
    'first-name': 'Ada', 'last-name': 'Test', email: 'demo@example.org', message: 'Test <studio>',
  })) await page.locator('#' + id).fill(value)
  await page.locator('#contact-form button[type=submit]').click()
  await page.mouse.click(2, 2)
  assert(await page.locator('#contact-review').isVisible())
  const brief = await page.locator('#contact-preview').innerText()
  assert(brief.includes('Test <studio>'))
  assert(brief.includes('Lumière <douce>'))
  await page.locator('#edit-contact').click()
  assert.equal(await note.inputValue(), 'Lumière <douce>')
  const choices = page.locator('#work-fields input')
  const bulk = page.locator('#include-all input')
  assert(await bulk.isChecked())
  await bulk.press('Space')
  assert.equal(await page.locator('#included-count').innerText(), '· 0 / 2')
  assert.equal(await page.locator('#work-fields textarea:visible').count(), 0)
  await choices.last().check()
  assert(await bulk.evaluate(box => box.indeterminate))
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
  const download = page.waitForEvent('download')
  await page.locator('#save-contact').click()
  const file = await download
  assert.equal(file.suggestedFilename(), 'projet-fisheye.txt')
  assert.equal(require('node:fs').readFileSync(await file.path(), 'utf8'), brief)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#message').value)
  assert.equal(await page.locator('#contact-form [aria-invalid]').count(), 0)
  assert.equal(await page.locator('#work-notes textarea').count(), 0)
  assert.equal(await page.locator('#contact-issues').textContent(), '')
  const board = brief.split('\n').find(line => line.includes('&references='))
  assert.equal(board, sharedSelection)
  assert(board.startsWith(origin + '/photographer.html?id=195&references=' + workId + '%2C'))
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
  await page.reload()
  await page.locator('.media-title').first().waitFor()
  assert.equal(await page.locator('#proof-strip button').count(), 0)
  await page.locator('.proof-toggle').nth(1).click()
  await page.locator('.proof-toggle').first().click()
  const localLink = await boardField.inputValue()
  assert.equal(page.url(), sharedUrl)
  await page.reload()
  await page.locator('#proof-review').waitFor()
  assert.equal(await boardField.inputValue(), localLink)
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
  for (const example of await examples.all()) {
    const total = Number(await example.locator('small').innerText())
    const subject = await example.locator('span').innerText()
    await example.click()
    assert.equal(await query.inputValue(), subject)
    assert.equal(await hits.count(), total)
    await query.fill('')
  }
  await query.fill('crinière')
  assert.match(await hits.first().innerText(), /crinière/)
  await query.fill('photos de Mimi')
  assert.equal(await hits.count(), 9)
  await query.fill('vidéos chevaux montagnes')
  assert.equal(await hits.count(), 1)
  assert.match(await hits.first().innerText(), /Wild horses in the mountains/)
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

async function checkDataSaver(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
  })
  const originals = []
  page.on('request', request => {
    if (/\/photographers\/82\/.*\.jpg$/i.test(request.url())) originals.push(request.url())
  })
  await page.goto(origin + '/photographer.html?id=82&oeuvre=342550')
  const upgrade = page.locator('#load-original')
  await upgrade.waitFor()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth)
  assert.deepEqual(originals, [])
  await upgrade.press('Enter')
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src$=".jpg"]')?.naturalWidth)
  assert.equal(originals.length, 1)
  assert.match(originals[0], /Fashion_Yellow_Beach/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await upgrade.waitFor()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src$=".webp"]')?.naturalWidth)
  assert.equal(originals.length, 1)

  const preview = '**/previews/82/Fashion_Yellow_Beach.webp'
  const thumbnail = '**/thumbs/82/Fashion_Yellow_Beach.webp'
  const offline = route => route.abort()
  await page.route(preview, offline)
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src*="/thumbs/"]')?.naturalWidth)
  await page.getByText('Miniature uniquement').waitFor()
  await page.route(thumbnail, offline)
  await page.reload()
  await page.getByText(/Aperçu indisponible · Modèle/).waitFor()
  assert.equal(originals.length, 1)
  await page.unroute(preview, offline)
  await page.unroute(thumbnail, offline)
  await page.locator('#lightbox-media button').click()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img[src*="/previews/"]')?.naturalWidth)
  assert.equal(originals.length, 1)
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
  await page.unroute(smallPreviews, missingSmall)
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
  await page.goto(videoLink)
  assert.equal(await page.locator('#lightbox-media video').getAttribute('aria-description'), scene)
  await page.locator('#lightbox[open]').waitFor()
  assert.match(await page.locator('#lightbox-details').innerText(), /11 s · 1,2 Mo/)
  assert.equal(await page.locator('#lightbox-media video').getAttribute('preload'), 'none')
  assert.deepEqual(clips, [])
  await page.locator('#lightbox-media').evaluate(container => {
    const video = container.querySelector('video')
    if (video) {
      video.muted = true
      video.play().catch(() => {})
    }
  })
  await page.getByText('Vidéo indisponible').waitFor({ timeout: 15000 })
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
  await page.locator('#proof-review').tap()
  await page.waitForFunction(() => document.querySelector('#lightbox-media img')?.naturalWidth > 0)
  assert.equal(originals.length, 1)
  await page.setViewportSize({ width: 320, height: 480 })
  const viewer = page.locator('#lightbox')
  assert(await viewer.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
  await page.locator('#like-work').tap()
  assert.equal(await page.locator('#like-work').getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 667, height: 320 })
  assert(await viewer.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
  assert((await page.locator('#lightbox-media').boundingBox()).height >= 160)
  await page.setViewportSize({ width: 360, height: 820 })
  const close = page.locator('#lightbox-close')
  assert((await close.boundingBox()).width >= 44)
  await close.tap()
  await page.locator('#proof-contact').tap()
  await page.locator('#contact-form button[type=submit]').tap()
  assert.equal(await page.locator('[aria-invalid=true]').count(), 4)
  await page.locator('#contact-close').tap()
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
        reducedMotion: 'reduce',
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

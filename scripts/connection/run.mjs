/**
 * The real app in a real browser, against the local test database and rules,
 * over a connection each scenario can break the way a phone's breaks. Covers
 * what a dropped or dead connection used to do: Revoke that said nothing for
 * 45 s, a kitchen renamed and the kitchen list emptied at sign-in, groceries
 * that couldn't be added in a shop. Takes about 45 s.
 *
 *   npm run test:connection                    all scenarios, side by side
 *   npm run test:connection --scenario=shop    just one
 *
 * Needs Java (like test:rules) and Playwright, which Claude's cloud sessions
 * have; it isn't one of the app's own packages.
 */
import net from 'node:net'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const { chromium } = createRequire(import.meta.url)('playwright')
const only = process.argv[2]?.split(',')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// The phone's connection. dead: sockets open at that moment never answer again
// (new ones work); refuse: no connection at all.
function wire(port) {
  const sockets = new Set()
  let refuse = false, trip = null
  net.createServer((a) => {
    if (refuse) return a.destroy()
    const b = net.connect(8080, '127.0.0.1'); let dead = false
    const me = { kill: () => { dead = true }, end: () => { a.destroy(); b.destroy() } }
    sockets.add(me)
    a.on('data', (d) => { if (!dead) b.write(d) })
    b.on('data', (d) => { if (dead) return; a.write(d); if (trip && d.includes(trip)) { trip = null; refuse = true; setTimeout(() => { for (const s of sockets) s.end(); sockets.clear() }, 30) } })
    for (const s of [a, b]) { s.on('error', () => {}); s.on('close', () => { if (!dead) { a.destroy(); b.destroy(); sockets.delete(me) } }) }
  }).listen(port, '127.0.0.1')
  return { port, stall: () => sockets.forEach((s) => s.kill()), refuse: (v) => { refuse = v; if (v) { for (const s of sockets) s.end(); sockets.clear() } }, refuseAfter: (text) => { trip = text } }
}
const results = []
const check = (name, ok, got) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${got !== undefined ? `  [${got}]` : ''}`) }

const app = initializeApp({ projectId: 'ck-connection-test' }), db = getFirestore(app), auth = getAuth(app)
const vite = spawn('npx', ['vite', '-c', fileURLToPath(new URL('./vite.config.ts', import.meta.url))], { stdio: 'ignore', detached: true })
for (let i = 0; i < 60; i++) { if (await fetch('http://localhost:5299/').then((r) => r.ok, () => false)) break; await sleep(250) }
const browser = await chromium.launch()

// One person: their own shared kitchen, a second kitchen, and one they visit.
const seed = async (uid, { active, ownMembers = [], ids }) => {
  await auth.createUser({ uid, email: `${uid}@x.test`, password: 'secret12' })
  const own = `hh_${uid.slice(0, 12)}`, two = `two_${uid}`, visit = `visit_${uid}`
  const names = { own, two, visit }
  await db.doc(`households/${own}`).set({ name: 'My Own', ownerUid: uid, memberUids: [uid, ...ownMembers], friendUids: [], createdAt: new Date(1e12) })
  await db.doc(`households/${two}`).set({ name: 'Second', ownerUid: uid, memberUids: [uid], friendUids: [], createdAt: new Date(1e12) })
  await db.doc(`households/${visit}`).set({ name: 'Theirs', ownerUid: 'boss', memberUids: ['boss', uid], friendUids: [], createdAt: new Date(1e12) })
  await db.doc(`users/${uid}`).set({ displayName: 'Test', email: `${uid}@x.test`, photoURL: null, householdIds: (ids ?? ['own', 'two', 'visit']).map((k) => names[k]), defaultHouseholdId: names[active] })
  return names
}
let nextPort = 8100
const open = async (uid, line, path = '/settings') => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block' })
  await ctx.addInitScript((port) => { window.__port = port }, line.port)
  const page = await ctx.newPage(); page.setDefaultTimeout(9000)
  await page.goto('http://localhost:5299' + path)
  await page.getByLabel(/email/i).fill(`${uid}@x.test`); await page.getByLabel(/password/i).first().fill('secret12')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  return page
}
const panel = (page, which) => page.locator('div.rounded-xl', { has: page.getByRole('heading', { name: `Invite a ${which}` }) }).last()
const invite = (code, householdId, role = 'member') => db.doc(`invites/${code}`).set({ householdId, householdName: 'x', role, createdBy: 'z', createdAt: new Date() })
const has = async (code) => (await db.doc(`invites/${code}`).get()).exists

const tests = {
  async switch(line) {
    const k = await seed('switcher00001', { active: 'own' }); await invite('CODE-own', k.own)
    const page = await open('switcher00001', line); const p = panel(page, 'member')
    await p.getByText('CODE-own').waitFor()
    await page.getByRole('button', { name: /^Second/ }).click()
    await page.getByRole('button', { name: /^Second.*Active/ }).waitFor()
    await sleep(1500)
    check('after switching, the other kitchen’s link is not shown', !(await p.innerText()).includes('CODE-own'))
    const btn = p.getByRole('button', { name: 'Revoke' })
    if (await btn.count()) { await btn.click(); await sleep(1500); console.log(`      tapped Revoke there: link on screen ${(await p.innerText()).includes('CODE-own')}, still works ${await has('CODE-own')}`) }
    await page.context().close()
  },
  async revoke(line) {
    const k = await seed('revoker000001', { active: 'own' }); await invite('CODE-rev', k.own); await invite('CODE-old', k.own)
    const page = await open('revoker000001', line); const p = panel(page, 'member')
    await p.getByRole('button', { name: 'Revoke' }).waitFor(); await sleep(1500)
    const before = await p.innerText()
    line.stall(); const t0 = Date.now(); await p.getByRole('button', { name: 'Revoke' }).click()
    await sleep(400); const soon = await p.innerText()
    check('tapping Revoke says something at once', soon !== before, soon.split('\n').slice(-3).join(' | ').slice(0, 120))
    let gone = null, last = soon
    while (Date.now() - t0 < 50000) { const now = await p.innerText(); if (now !== last) { console.log(`      ${((Date.now() - t0) / 1000).toFixed(1)}s: ${now.split('\n').slice(2).join(' | ').slice(0, 210)}`); last = now } if (/Create member/.test(now)) { gone = Date.now() - t0; break } await sleep(200) }
    check('it finishes by itself within 12 s on a dead connection', gone !== null && gone < 12000, gone === null ? 'still waiting after 50 s' : `${(gone / 1000).toFixed(1)} s`)
    check('when the screen says it’s gone, every link is', gone === null || !(await has('CODE-rev') || await has('CODE-old')))
    await page.context().close()
  },
  async offline(line) {
    const k = await seed('offliner00001', { active: 'own' }); await invite('CODE-off', k.own)
    const page = await open('offliner00001', line); const p = panel(page, 'member')
    await p.getByRole('button', { name: 'Revoke' }).waitFor(); await sleep(1500)
    line.refuse(true); await page.context().setOffline(true); await p.getByRole('button', { name: 'Revoke' }).click()
    await sleep(14000); const text = await p.innerText()
    check('with no signal, it never claims the link is gone', !/Create member/.test(text))
    check('with no signal, it says so', /connection|signal/i.test(text), text.split('\n').slice(-2).join(' | ').slice(0, 170))
    line.refuse(false); await page.context().setOffline(false); await page.context().close()
  },
  async removed(line) {
    const k = await seed('removed000001', { active: 'visit', ownMembers: ['mate'] })
    await db.doc(`households/${k.visit}`).update({ memberUids: ['boss'] })
    const page = await open('removed000001', line); await sleep(5000)
    const text = await page.locator('body').innerText(), me = (await db.doc('users/removed000001').get()).data(), own = (await db.doc(`households/${k.own}`).get()).data()
    check('removed from the active kitchen: you land in one of your own', /My Own/.test(text), text.replace(/\n+/g, ' | ').slice(0, 130))
    check('…and your other kitchens stay on your list', me.householdIds.includes(k.two) && me.householdIds.includes(k.own), me.householdIds)
    check('…and your own kitchen is untouched', own.name === 'My Own' && own.memberUids.length === 2)
    await page.context().close()
  },
  async dropped(line) {
    const k = await seed('dropped000001', { active: 'two' })
    line.refuseAfter('defaultHouseholdId')
    const page = await open('dropped000001', line); await sleep(15000)
    const during = (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 170)
    line.refuse(false); await sleep(12000)
    const me = (await db.doc('users/dropped000001').get()).data(), own = (await db.doc(`households/${k.own}`).get()).data()
    console.log(`      while cut off: ${during}`)
    check('a dropped connection at sign-in doesn’t rename your kitchen', own.name === 'My Own', own.name)
    check('…or drop kitchens from your list', me.householdIds.length === 3, me.householdIds)
    check('…and the app recovers by itself', /Second/.test(await page.locator('body').innerText()), (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 100))
    await page.context().close()
  },
  async shop(line) {
    const k = await seed('shopper000001', { active: 'own' })
    const page = await open('shopper000001', line, '/list'); const box = page.getByLabel('Add an item')
    await box.waitFor(); await sleep(1500); await box.fill('2 lemons'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.getByText('emon').first().waitFor(); await sleep(800)
    line.refuse(true); await page.context().setOffline(true); await sleep(500)
    await box.fill('milk'); await page.getByRole('button', { name: 'Add', exact: true }).click()
    await sleep(16000)
    check('in a shop with no signal, an added item shows on the list', await page.locator('li', { hasText: /milk/i }).count() > 0)
    check('…and the box is ready for the next one', (await box.inputValue()) === '', await box.inputValue())
    line.refuse(false); await page.context().setOffline(false); await sleep(14000)
    const items = (await db.collection(`lists/${k.own}/items`).get()).docs.map((d) => d.data().name)
    check('…and it reaches everyone once there’s signal', items.some((n) => /milk/i.test(n)) && items.some((n) => /lemon/i.test(n)), [...new Set(items)])
    await page.context().close()
  },
  async newcomer(line) {
    await auth.createUser({ uid: 'newcomer00001', email: 'newcomer00001@x.test', password: 'secret12' })
    const page = await open('newcomer00001', line); await panel(page, 'member').waitFor({ timeout: 9000 }).catch(() => {})
    const own = await db.doc('households/hh_newcomer0000').get()
    check('a new account still gets its starter kitchen', own.exists && own.data().memberUids[0] === 'newcomer00001')
    await page.context().close()
  },
}
await Promise.all(Object.entries(tests).filter(([n]) => !only || only.includes(n)).map(async ([name, run]) => {
  const line = wire(nextPort++)
  try { await run(line) } catch (e) { check(`${name} ran`, false, String(e.message).split('\n')[0]) }
}))
await browser.close(); try { process.kill(-vite.pid) } catch {}
console.log(`${results.filter(Boolean).length} passed, ${results.filter((x) => !x).length} failed`); process.exit(results.every(Boolean) ? 0 : 1)

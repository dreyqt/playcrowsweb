// Local browser QA. Every request outside the local preview is mocked or blocked.
const { chromium, expect } = require('@playwright/test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { spawn } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const base = 'http://127.0.0.1:8458'
const api = 'https://v3-beta-qa.invalid'
const links = ['https://download.playcrows.com/p/261207-PlayCrows_v3.zip', 'https://download.playcrows.com/p/261207-PlayCrows_v3.apk', 'https://accountdev.playcrows.com/register.php']
const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const results = []
let browser
async function setup({ width = 1280, status = 'open', authorized = false, session = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } })
  const state = { calls: [], claims: [], uploads: [], unexpected: [], errors: [], enabled: status !== 'closed', eligibility: { allowed: true, reason: 'open', retry_reference: null }, publicRows: [], eligibilityCalls: [], failSubmit: false }
  const user = { id: adminId, email: 'qa@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const rows = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb', reference_code: 'V3-QA-CLAIM', player_id: 'V3-PLAYER', nickname: 'QA Gunner', discord_id: 'qa.discord!', event_type: 'invite_discord', locale: 'en', claim_date: '2026-12-04', proof_links: ['https://discord.gg/qaTest'], screenshot_path: '2026-12-04/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png', status: 'for_review', rejection_reason: null, created_at: '2026-12-04T01:00:00Z' }]
  await context.addInitScript(() => { localStorage.setItem('playcrows-language', 'en'); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.__copiedText = value } } }) })
  if (session) {
    const expires = Math.floor(Date.now()/1000) + 3600
    const token = Buffer.from('{"alg":"HS256"}').toString('base64url') + '.' + Buffer.from(JSON.stringify({ sub: adminId, exp: expires, role: 'authenticated' })).toString('base64url') + '.mock'
    await context.addInitScript(value => localStorage.setItem('sb-v3-beta-qa-auth-token', JSON.stringify(value)), { access_token: token, refresh_token: 'mock-refresh', expires_at: expires, expires_in: 3600, token_type: 'bearer', user })
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    const json = (body, code = 200) => route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.origin === base) return route.continue()
    state.calls.push({ path: url.pathname, method: req.method() })
    if (url.origin !== api) { state.unexpected.push(req.url()); return route.abort('blockedbyclient') }
    if (url.pathname.endsWith('/rpc/get_v3_beta_claim_status')) {
      if (status === 'loading') return new Promise(resolve => state.releaseStatus = () => { json([{ enabled: status !== 'closed', eligibility: { allowed: true, reason: 'open', retry_reference: null }, publicRows: [], eligibilityCalls: [], failSubmit: false }]).then(resolve).catch(resolve) })
      if (status === 'error') return json({ message: 'Mock status unavailable', code: 'QA_ERROR' }, 503)
      return json([{ enabled: state.enabled }])
    }
    if (url.pathname.endsWith('/rpc/get_v3_beta_public_results')) return json(state.publicRows)
    if (url.pathname.endsWith('/rpc/get_v3_beta_claim_eligibility')) { state.eligibilityCalls.push(req.postDataJSON()); return json([state.eligibility]) }
    if (url.pathname.endsWith('/rpc/submit_v3_beta_claim')) {
      if(state.failSubmit) return json({message:'Temporary submission failure',code:'QA_RETRY'},503)
      state.claims.push(req.postDataJSON()); return json([{ id: 'qa-' + state.claims.length, reference_code: 'V3-' + String(state.claims.length).padStart(12,'0') }])
    }
    if (url.pathname.startsWith('/storage/v1/object/v3-beta-proofs/') && req.method() === 'POST') { state.uploads.push(url.pathname); return json({ Key: url.pathname.replace('/storage/v1/object/', ''), Id: 'qa-upload' }) }
    if (url.pathname.startsWith('/storage/v1/object/sign/v3-beta-proofs/')) return json({ signedURL: '/object/sign/v3-beta-proofs/qa.png?token=mock' })
    if (url.pathname.endsWith('/auth/v1/user')) return json(user)
    if (url.pathname.endsWith('/auth/v1/logout')) return json({})
    if (url.pathname.endsWith('/rest/v1/admin_users')) return json(authorized ? { user_id: adminId } : null)
    if (url.pathname.endsWith('/rest/v1/v3_beta_claims')) {
      assert.ok(authorized, 'Unauthorized browser never reads claims')
      if (req.method() === 'PATCH') { Object.assign(rows[0], req.postDataJSON()); return json(null) }
      return json(rows)
    }
    if (url.pathname.endsWith('/rest/v1/v3_beta_claim_settings')) {
      assert.ok(authorized, 'Unauthorized browser never reads settings')
      if (req.method() === 'PATCH') { state.enabled = req.postDataJSON().enabled; return json(null) }
      return json({ enabled: state.enabled })
    }
    if (url.pathname.endsWith('/rpc/get_mount_preorder_campaign')) return json({ active: false, starts_at: null })
    if (url.pathname.endsWith('/rpc/get_donation_event_bonus_catalog')) return json([])
    if (url.pathname.endsWith('/rest/v1/events')) return json([])
    state.unexpected.push(req.url()); return route.abort('blockedbyclient')
  })
  const page = await context.newPage()
  page.on('pageerror', error => state.errors.push(error.message))
  page.on('dialog', dialog => dialog.accept('QA rejection reason'))
  return { context, page, state }
}
async function checkLinks(page) {
  await expect(page.locator('#v3-launch-title')).toContainText('Gunner')
  for (const link of links) await expect(page.locator(`a[href="${link}"]`)).toBeVisible()
  await expect(page.locator('time[datetime="2026-12-07"]')).toHaveText('2026-12-07')
  const text = await page.locator('body').innerText()
  assert.ok(!/account002|PlayV2-PC|PlayAZ-v2|2,000,000|2 000 000|50x|30x|50배|30倍/.test(text))
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Viewport has no horizontal overflow')
}
async function close(test, name) {
  assert.deepEqual(test.state.errors, [], 'No browser exceptions')
  assert.deepEqual(test.state.unexpected, [], 'No unexpected external requests')
  assert.ok(!test.state.calls.some(call => /v2_beta|v2-beta/.test(call.path)), 'No V2 APIs are called')
  await test.context.close(); results.push(name); console.log('PASS ' + name)
}

const screenshotFile={name:'tracker.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5H8AAAAASUVORK5CYII=','base64')}
const eventNames={share_fb:'f Share Facebook',invite_discord:'◈ Invite Discord',share_livestream:'● Share Livestream'}
async function fill(page,event) {
  await page.getByRole('button',{name:eventNames[event],exact:true}).click()
  const urls=page.locator('input[type="url"]')
  for(let i=0;i<await urls.count();i++) await urls.nth(i).fill(event==='invite_discord'?'https://discord.gg/retryTest':`https://proof.example/${event}/${i}`)
  if(event==='invite_discord') await page.locator('input[type="file"]').setInputFiles(screenshotFile)
  await page.getByLabel('V3 Player ID',{exact:false}).fill('Retry-Player')
  await page.getByLabel('V3 Nickname',{exact:false}).fill('Retry Character')
  await page.getByPlaceholder('Discord username / ID / display name').fill('retry.discord')
  await page.getByRole('checkbox').check()
}
async function submitForm(page) {await page.getByRole('button',{name:'Submit Beta Claim',exact:true}).click()}
const rejected=event=>({discord_id:'retry.discord',event_type:event,public_status:'rejected',review_note:'Please correct your proof'})
async function run(){
  const preview=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','8458','--strictPort'],{cwd:root,windowsHide:true,stdio:'ignore',env:{...process.env,PORT:'8458',VITE_SUPABASE_URL:api,VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock_only'}})
  try{
    const deadline=Date.now()+30000
    while(true){try{if((await fetch(base)).ok)break}catch{}assert.ok(Date.now()<deadline,'Preview started');await new Promise(r=>setTimeout(r,200))}
    browser=await chromium.launch({headless:true,channel:'msedge'})
    for(const event of Object.keys(eventNames)) {
      const t=await setup(),{page,state}=t
      await page.goto(base+'/v3-beta-claim')
      await fill(page,event);await submitForm(page)
      await expect(page.getByRole('heading',{name:'Claim Submitted!',exact:true})).toBeVisible()
      state.enabled=false;state.publicRows=[rejected(event)]
      state.eligibility={allowed:true,reason:'retry',retry_reference:'V3-000000000001'}
      await page.getByRole('button',{name:'📋 Results',exact:true}).click()
      await page.getByRole('button',{name:'Correct and resubmit',exact:true}).click()
      await expect(page.locator('form')).toBeVisible()
      await expect(page.getByText('New claims are closed. If your claim was rejected, you can still correct and resubmit it.',{exact:true})).toBeVisible()
      await expect(page.getByRole('checkbox')).not.toBeChecked()
      await expect(page.getByLabel('V3 Player ID',{exact:false})).toHaveValue('Retry-Player')
      await expect(page.getByRole('status').filter({hasText:'Review the rejection note'})).toContainText('Please correct your proof')
      await page.getByLabel('V3 Nickname',{exact:false}).fill('Corrected Character')
      await page.getByRole('checkbox').check();await submitForm(page)
      await expect(page.getByRole('heading',{name:'Claim Submitted!',exact:true})).toBeVisible()
      assert.equal(state.claims.length,2);assert.equal(state.claims[1].p_nickname,'Corrected Character')
      assert.equal(state.eligibilityCalls.length,2)
      if(event==='invite_discord') {assert.equal(state.uploads.length,1);assert.equal(state.claims[0].p_screenshot_path,state.claims[1].p_screenshot_path)}
      // The generic tab also clears an old success screen.
      await page.getByRole('button',{name:'📋 Results',exact:true}).click()
      await page.getByRole('button',{name:'🎁 Submit Claim',exact:true}).click()
      await expect(page.locator('form')).toBeVisible()
      await expect(page.getByRole('checkbox')).not.toBeChecked()
      await close(t,event+': success → rejected → corrected retry while closed')
    }
    {
      const t=await setup({status:'closed',width:390}),{page,state}=t
      state.publicRows=[rejected('invite_discord')]
      state.eligibility={allowed:true,reason:'retry',retry_reference:'V3-ABCDEF123456'}
      state.failSubmit=true
      await page.goto(base+'/v3-beta');await fill(page,'invite_discord');await submitForm(page)
      await expect(page.getByText('Temporary submission failure',{exact:true})).toBeVisible()
      assert.match(state.uploads[0],/\/retry\/V3-ABCDEF123456\/\d{4}-\d{2}-\d{2}\//)
      state.failSubmit=false;await submitForm(page)
      await expect(page.getByRole('heading',{name:'Claim Submitted!',exact:true})).toBeVisible()
      assert.equal(state.uploads.length,1,'Network retry reuses uploaded proof')
      assert.equal(state.claims.length,1)
      await checkLinks(page)
      await close(t,'Closed Discord retry uploads private retry path; failed submission reuses file')
    }
    for(const reason of ['closed','approved','under_review']) {
      const t=await setup({status:'closed'}),{page,state}=t
      state.eligibility={allowed:false,reason,retry_reference:null}
      await page.goto(base+'/v3-beta');await fill(page,'invite_discord');await submitForm(page)
      const message=reason==='approved'?'This event is on a 24-hour cooldown from the submission time of your approved claim. Please try again after the cooldown ends.':reason==='closed'?'New claims are closed. Only previously rejected claims can be resubmitted.':'Your claim for this event is still under review. Please wait for its result before submitting again.'
      await expect(page.getByText(message,{exact:true})).toBeVisible()
      assert.equal(state.uploads.length,0);assert.equal(state.claims.length,0)
      await close(t,reason+' eligibility prevents uploads and duplicate submissions')
    }
    {
      const t=await setup(),{page,state}=t
      state.eligibility={allowed:false,reason:'approved',retry_reference:null}
      await page.goto(base+'/v3-beta');await fill(page,'share_livestream');await submitForm(page)
      await expect(page.getByText('This event is on a 24-hour cooldown from the submission time of your approved claim. Please try again after the cooldown ends.',{exact:true})).toBeVisible()
      assert.equal(state.claims.length,0)
      // Simulate the server reaching the exact cooldown expiry. The browser
      // must recheck eligibility on retry, without a reload or permanent lock.
      state.eligibility={allowed:true,reason:'open',retry_reference:null}
      await submitForm(page)
      await expect(page.getByRole('heading',{name:'Claim Submitted!',exact:true})).toBeVisible()
      assert.equal(state.claims.length,1);assert.equal(state.eligibilityCalls.length,2)
      await close(t,'Expired approval cooldown permits another submission without reloading')
    }
    {
      const t=await setup(),{page,state}=t
      await page.goto(base+'/v3-beta');await fill(page,'share_livestream')
      state.publicRows=[{...rejected('share_fb'),discord_id:'another.player'}]
      await page.getByRole('button',{name:'📋 Results',exact:true}).click()
      await page.getByRole('button',{name:'Correct and resubmit',exact:true}).click()
      await expect(page.getByLabel('V3 Player ID',{exact:false})).toHaveValue('')
      await expect(page.getByLabel('V3 Nickname',{exact:false})).toHaveValue('')
      await expect(page.getByPlaceholder('Discord username / ID / display name')).toHaveValue('another.player')
      for(const input of await page.locator('input[type="url"]').all())await expect(input).toHaveValue('')
      await expect(page.getByRole('checkbox')).not.toBeChecked()
      assert.ok(!state.calls.some(x=>x.path.includes('/rest/v1/v3_beta_claims')))
      await close(t,'Other public result clears private draft and never reads private claims')
    }
    for(const locale of ['en','ko','th','pt','zh-TW','ru']) {
      const t=await setup({status:'closed',width:390}),{page,state}=t
      state.publicRows=[rejected('share_fb')]
      await page.addInitScript(code=>localStorage.setItem('playcrows-language',code),locale)
      await page.goto(base+'/v3-beta')
      await expect(page.locator('form')).toBeVisible()
      await expect(page.locator('form')).toContainText('24')
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.locator('nav button').nth(1).click()
      const retry=page.locator('tbody button')
      await expect(retry).toBeVisible()
      if(locale!=='en')assert.notEqual(await retry.textContent(),'Correct and resubmit')
      await retry.click();await expect(page.locator('form')).toBeVisible()
      await close(t,locale+' mobile localized closed claim and rejected retry')
    }
    {
      const t=await setup({status:'error'});await t.page.goto(base+'/v3-beta')
      await expect(t.page.getByText('Unable to load the claim page. Please try again.',{exact:true})).toBeVisible()
      assert.equal(await t.page.locator('form').count(),0)
      await close(t,'Status failure cannot expose a submittable form')
    }
    {
      const t=await setup({status:'closed',authorized:true,session:true})
      await t.page.goto(base+'/admin/v3-beta-claims')
      await expect(t.page.getByText(/New claims: Closed/)).toBeVisible()
      await expect(t.page.getByText(/Rejected claims can still be corrected and resubmitted while new claims are closed/)).toBeVisible()
      await t.page.getByRole('button',{name:'Open new V3 claims',exact:true}).click()
      await expect(t.page.getByRole('button',{name:'Close new V3 claims',exact:true})).toBeVisible()
      assert.equal(t.state.enabled,true)
      await close(t,'Admin switch explicitly controls new claims; retries remain explained')
    }
    console.log(`${results.length} browser scenarios passed; all remote requests mocked or blocked.`)
  }finally{await browser?.close();preview.kill()}
}
run().catch(error=>{console.error(error);process.exitCode=1})


import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const requireWeb = createRequire(new URL('../../frontend/package.json', import.meta.url))
const headers = ['Ngày số','Ngày (YYYY-MM-DD)','Buổi (Sáng/Chiều/Tối)','Giờ bắt đầu','Hoạt động','Địa điểm','Ghi chú']
const workbookMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function excel(sheets) {
  const { default: write } = await import(pathToFileURL(requireWeb.resolve('write-excel-file/node')))
  return write(sheets.map(([sheet, rows]) => ({sheet,data:rows.map(row => row.map(value => ({value})))}))).toBuffer()
}

export async function exerciseTripActions({page,browser,profile,name,base,id,evidence,shot,wait,verify}) {
  const tripUrl = new URL('/api/trips/' + id, base).href
  const listUrl = new URL('/api/trips', base).href
  const sessionUrl = new URL('/api/session', base).href
  const dialog = page.getByRole('dialog')
  const button = (label,scope=page) => scope.getByRole('button',{name:label,exact:true})
  const get = async ctx => (await ctx.request.get(tripUrl)).json()
  const check = async (input) => {
    if (await input.isChecked()) return
    if (profile.isMobile) {
      await input.scrollIntoViewIfNeeded()
      await input.tap()
      assert.equal(await input.isChecked(),true)
    } else await input.check()
  }

  const tools = button('Itinerary tools')
  await tools.click()
  const importReady = button('Import Excel')
  await importReady.click()
  await dialog.waitFor()
  const input = dialog.getByLabel('Workbook',{exact:true})
  const downloading = page.waitForEvent('download')
  await button('Download template',dialog).click()
  const downloaded = await downloading
  assert.match(downloaded.suggestedFilename(),/\.xlsx$/i)
  const { default: read } = await import(pathToFileURL(requireWeb.resolve('read-excel-file/node')))
  const actualTemplate = await read(await downloaded.path())
  assert.equal(actualTemplate.length,1)
  assert.equal(actualTemplate[0].sheet,'Itinerary')
  assert.deepEqual(actualTemplate[0].data[0],['Day number','Date (YYYY-MM-DD)','Period (Morning/Afternoon/Evening)','Start time','Activity','Location','Notes'])

  const set = (name,buffer,mimeType=workbookMime) => input.setInputFiles({name,buffer,mimeType})
  await set('invalid.txt',Buffer.from('test'),'text/plain')
  await dialog.getByRole('alert').filter({hasText:/valid .xlsx workbook/i}).waitFor()
  const before = await get(page)
  const withUnsupported = await excel([
    ['Lịch trình',[headers,[1,'2027-02-12','Sáng','08:15','Excel-only activity','Synthetic place','Test notes']]],
    ['Chi phí',[['Tên khoản chi','Số tiền'],['Synthetic item',1000]]],
  ])
  await set('has-unsupported-data.xlsx',withUnsupported)
  await dialog.getByRole('alert').filter({hasText:/worksheet contains data we cannot import/i}).waitFor()
  assert.deepEqual((await get(page)).days,before.days,'Invalid workbook changes no stored days')

  const ok = await excel([['Lịch trình',[headers,[1,'2027-02-12','Sáng','08:15','Excel-only activity','Synthetic place','Test notes']]]])
  await set('append-itinerary.xlsx',ok)
  const consent = dialog.getByRole('checkbox',{name:/I understand/i})
  await consent.waitFor()
  await check(dialog.getByRole('radio',{name:/^Append/i}))
  assert.equal(await button('Import activities',dialog).isDisabled(),true,'Explicit consent required')
  await check(consent)
  await shot('excel-preview')
  const appended = wait('POST',/\/itinerary-import$/)
  await button('Import activities',dialog).click()
  const appendResult = await verify(appended,200)
  assert.equal(appendResult.days[0].activities.length,2)
  assert.ok(appendResult.days[0].activities.some(a=>a.title==='Excel-only activity'))
  await dialog.waitFor({state:'hidden'})
  await page.getByText('Excel-only activity',{exact:true}).first().waitFor()

  await importReady.click()
  const replacement = await excel([['Lịch trình',[headers,[2,'2027-02-13','Chiều','14:00','Replaced second-day activity','Test museum','Test-only details']]]])
  await set('replace-itinerary.xlsx',replacement)
  await consent.waitFor()
  await check(dialog.getByRole('radio',{name:/^Append/i}))
  await check(consent)
  await check(dialog.getByRole('radio',{name:/^Replace/i}))
  assert.equal(await button('Import activities',dialog).isDisabled(),true,'Changing mode clears confirmation')
  await check(consent)
  const later = await page.request.post(tripUrl+'/days/2027-02-13/activities',{
    data:{title:'Saved after Excel preview',time:'11:00',location:'',notes:''}
  })
  assert.equal(later.status(),201)
  const staleReplace = wait('POST',/\/itinerary-import$/)
  await button('Import activities',dialog).click()
  assert.equal((await staleReplace).status(),409)
  await dialog.getByRole('alert').waitFor()
  assert.ok((await get(page)).days[1].activities.some(x=>x.title==='Saved after Excel preview'))
  await button('Reload trip',dialog).click()
  await dialog.waitFor({state:'hidden'})
  await importReady.click()
  await set('fresh-replacement.xlsx',replacement)
  await consent.waitFor()
  await check(dialog.getByRole('radio',{name:/^Replace/i}))
  await check(consent)
  const replacing = wait('POST',/\/itinerary-import$/)
  await button('Import activities',dialog).click()
  const replaced = await verify(replacing,200)
  assert.deepEqual(replaced.days[1].activities.map(x=>x.title),['Replaced second-day activity'])
  assert.deepEqual(replaced.days.filter((_,i)=>i!==1),appendResult.days.filter((_,i)=>i!==1))
  await dialog.waitFor({state:'hidden'})
  await page.reload()
  await button('All days').click()
  await page.getByText('Replaced second-day activity',{exact:true}).first().waitFor()

  await button('Share trip').click()
  const createdLink = wait('POST',/\/share-link$/)
  await button('Create link',dialog).click()
  await button('Confirm create link',dialog).click()
  const firstKey = (await verify(createdLink,200)).key
  const field = dialog.getByLabel('Read-only link',{exact:true})
  const firstLink = new URL(await field.inputValue())
  assert.equal(firstLink.origin,base.origin)
  assert.equal(firstLink.pathname,'/trips/'+id)
  assert.ok(firstLink.searchParams.get('key') === firstKey)
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:base.origin})
  await button('Copy link',dialog).click()
  await dialog.getByRole('status').waitFor()
  assert.ok(await page.evaluate(async expected => await navigator.clipboard.readText() === expected, firstLink.href),'Clipboard contains the generated demo URL')
  await page.context().clearPermissions()
  const guest = await browser.newContext({...profile,locale:'en-US',reducedMotion:'reduce'})
  try {
    const visitor = await guest.newPage()
    visitor.setDefaultTimeout(10000)
    await visitor.goto(firstLink.href)
    await visitor.getByRole('heading',{name:'Plan each day',exact:true}).waitFor()
    await visitor.getByText('Excel-only activity',{exact:true}).first().waitFor()
    for(const label of ['Add activity','Edit activity','Delete activity','Import Excel','Sign out']) {
      assert.equal(await button(label,visitor).count(),0)
    }
    assert.equal((await guest.request.get(listUrl)).status(),401)
    const raw=await guest.request.get(tripUrl,{headers:{'X-Trip-View-Key':firstKey}})
    assert.equal(raw.status(),200)
    assert.equal((await raw.json()).access,'viewer')
    await visitor.screenshot({path:join(evidence,name+'-read-only.png'),animations:'disabled'})

    const rotation = wait('POST',/\/share-link$/)
    await button('Rotate link',dialog).click()
    const secondKey = (await verify(rotation,200)).key
    assert.notEqual(secondKey,firstKey)
    assert.equal((await guest.request.get(tripUrl,{headers:{'X-Trip-View-Key':firstKey}})).status(),404)
    const read = await guest.request.get(tripUrl,{headers:{'X-Trip-View-Key':secondKey}})
    assert.equal(read.status(),200)
    const denied = await guest.request.post(tripUrl+'/itinerary-import',{
      headers:{'X-Trip-View-Key':secondKey},
      data:{mode:'append',days:[]},
    })
    assert.equal(denied.status(),401)
    // Escape closes the dialog without exposing the disposable capability in evidence.
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
  } finally {
    await guest.close()
  }

  const signingOut = wait('DELETE',/^\/api\/session$/)
  await button('Sign out').click()
  assert.equal((await signingOut).status(),200)
  await button('Sign in').waitFor()
  assert.deepEqual(await (await page.request.get(sessionUrl)).json(),{signedIn:false})
  assert.equal((await page.request.get(listUrl)).status(),401)
  assert.equal((await page.request.get(tripUrl)).status(),404)
  await shot('signed-out')
  await page.goto(new URL('/trips/'+id,base).href)
  await page.getByText('This trip could not be found.',{exact:true}).waitFor()
  await button('Sign in').waitFor()
  assert.equal(await button('Import Excel').count(),0)
  const recover = wait('GET',new RegExp('/api/trips/'+id+'$'))
  await button('Sign in').click()
  assert.equal((await recover).status(),200)
  await tools.click()
  await button('Import Excel').waitFor()
  return {templateDownloaded:true,invalidWorkbooksRejected:true,appendAndReplacePersisted:true,readOnlyLinkRotates:true,linkCopied:true,viewerCannotWrite:true,serverSignoutVerified:true,staleReplaceRejected:true,bookmarkSignInRecovers:true}
}

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
if (!fs.existsSync(chrome)) throw new Error('Set CHROME_PATH to an installed Chrome executable.');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8').replace(/\r\n/g, '\n');
const preview = source.slice(source.indexOf('async function previewSpreadsheet('), source.indexOf("\ndocument.addEventListener('click', (event) => {", source.indexOf('async function previewSpreadsheet(')));
const handlerStart = source.indexOf("document.addEventListener('click', (event) => {\n  if (event.target.closest('[data-retry-recap]'))");
const handlerEnd = source.indexOf("\ndocument.addEventListener('change', (event) => {\n  if (event.target.matches('[data-recap-period]'))", handlerStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart);
const handler = source.slice(handlerStart, handlerEnd);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-xlsx-browser-'));
const fixture = path.join(directory, 'index.html');
const css = ['styles.css', 'overrides.css'].map((name) => `<link rel="stylesheet" href="${pathToFileURL(path.join(__dirname, '..', name)).href}">`).join('');
const stub = `const pdfPreviewDialog=document.querySelector('dialog'), pdfPreviewDialogContent=document.querySelector('#content'); let pdfPreviewObjectUrl='',pdfPreviewFilename=''; function clearPdfPreview(){if(pdfPreviewObjectUrl) URL.revokeObjectURL(pdfPreviewObjectUrl); pdfPreviewDialogContent.innerHTML='';} function closePdfPreview(){pdfPreviewDialog.close();} function escapeHtml(x){return String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));} function showToast(){} function apiError(){return 'error'} function fetch(){return Promise.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({data:{filename:'rekap.xlsx',xlsx:btoa('PK-test'),rows:[['Departemen','Selling'],['Nama','Nilai (%)'],['<Staff>',90]]}})});} const oldClick=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){if(this.download){window.savedDownload={filename:this.download,href:this.href};return;}oldClick.call(this);};`;
fs.writeFileSync(fixture, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css}<a id="open" href="/spreadsheet" data-export-spreadsheet>Preview Excel</a><dialog class="pdf-preview-dialog"><div id="content"></div></dialog><script>${stub}${preview}${handler}</script>`);
const browser = spawn(chrome, ['--headless', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${path.join(directory, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });

(async () => {
  const portFile = path.join(directory, 'profile', 'DevToolsActivePort');
  let port = '';
  for (let i = 0; i < 100 && !port; i++) {
    try { port = fs.readFileSync(portFile, 'utf8').split('\n')[0]; } catch (error) {
      if (!['ENOENT', 'EBUSY'].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.ok(port, 'Chrome harus memulai debugger');
  const [tab] = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map(); let id = 0;
  socket.onmessage = (event) => { const message = JSON.parse(event.data); if (pending.has(message.id)) { const [resolve, reject] = pending.get(message.id); pending.delete(message.id); message.error ? reject(Error(message.error.message)) : resolve(message.result); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const requestId = ++id; pending.set(requestId, [resolve, reject]); socket.send(JSON.stringify({ id: requestId, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(fixture).href });
  await new Promise((resolve) => setTimeout(resolve, 500));
  await evaluate("document.querySelector('#open').click()");
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(await evaluate("document.querySelector('dialog').open && document.querySelector('table').textContent.includes('<Staff>')"), true);
  assert.equal(await evaluate("document.querySelector('table').querySelector('staff') === null"), true);
  assert.equal(await evaluate("document.querySelector('[data-download-spreadsheet-preview]').textContent"), 'Unduh Excel');
  assert.equal(await evaluate("pdfPreviewFilename"), 'rekap.xlsx');
  assert.equal(await evaluate("document.querySelector('.spreadsheet-preview-frame').clientWidth <= document.querySelector('dialog').clientWidth"), true);
  assert.equal(await evaluate("document.activeElement.hasAttribute('data-close-pdf-preview')"), true);
  await evaluate("document.querySelector('[data-download-spreadsheet-preview]').click()");
  assert.equal(await evaluate("window.savedDownload.filename"), 'rekap.xlsx');
  assert.equal(await evaluate("window.savedDownload.href.startsWith('blob:')"), true);
  await evaluate("document.querySelector('[data-close-pdf-preview]').click()");
  assert.equal(await evaluate("document.querySelector('dialog').open"), false);
  socket.close();
  console.log('Spreadsheet preview browser: passed');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => browser.kill());

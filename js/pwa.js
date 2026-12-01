'use strict';
/* ইনস্টল, অফলাইন প্রস্তুতি ও আপডেট। service worker শুধু https বা localhost-এ চলে। */
Object.assign(STR, {
  appInstall:['অফলাইন ও ইনস্টল','Offline and install'], install:['অ্যাপ ইনস্টল করুন','Install app'],
  installed:['অ্যাপ হিসেবে চলছে।','Running as an installed app.'],
  installHelp:['ব্রাউজারের মেনু থেকে "Install app" বা "Add to Home screen" বেছে নিন। iPhone-এ Safari-র Share বাটন → "Add to Home Screen"।','Use your browser menu: "Install app" or "Add to Home screen". On iPhone: Safari Share button → "Add to Home Screen".'],
  offReady:['অফলাইনে ব্যবহারের জন্য প্রস্তুত।','Ready to use offline.'], offWait:['অফলাইন ফাইল প্রস্তুত হয়নি। ইন্টারনেট থাকা অবস্থায় পাতাটি রিফ্রেশ করুন।','Offline files are not ready. Refresh the page while online.'],
  offFile:['ফাইল থেকে সরাসরি খোলা হয়েছে, তাই ইন্টারনেট ছাড়াই চলে। অ্যাপ হিসেবে ইনস্টল করতে https বা localhost লাগে।','Opened directly from a file, so it works without internet. Installing needs https or localhost.'],
  newVersion:['নতুন সংস্করণ পাওয়া গেছে','A new version is available'], update:['আপডেট করুন','Update']
});

const PWA = {ready:false, prompt:null, waiting:null, supported:'serviceWorker' in navigator && location.protocol !== 'file:' && window.isSecureContext};
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function installCard(){
  const status = !PWA.supported ? t('offFile') : PWA.ready ? '✅ ' + t('offReady') : '⏳ ' + t('offWait');
  const action = standalone() ? `<p>${t('installed')}</p>` : !PWA.supported ? '' : PWA.prompt ? btn('install', '📲 ' + t('install'), 'primary') : `<p class="muted">${t('installHelp')}</p>`;
  return card('📲 ' + t('appInstall'), `<p style="margin-bottom:10px">${status}</p>${action}${PWA.waiting ? `<div style="margin-top:10px">${btn('update', '🔄 ' + t('update'), 'primary')}</div>` : ''}`);
}
const refreshSettings = () => { if (ui.page === 'settings') render(); };

function showUpdate(worker){
  PWA.waiting = worker;
  if (!$('#updateBar')) document.body.insertAdjacentHTML('beforeend', `<div id="updateBar" role="status"><span>${t('newVersion')}</span>${btn('update', t('update'), 'primary sm')}</div>`);
  refreshSettings();
}

function initPWA(){
  ACTIONS.install = async () => {
    const prompt = PWA.prompt;
    if (!prompt) return;
    PWA.prompt = null;
    prompt.prompt();
    await prompt.userChoice;
    refreshSettings();
  };
  let updating = false;
  ACTIONS.update = () => { if (PWA.waiting) { updating = true; PWA.waiting.postMessage('update'); } };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; refreshSettings(); });
  addEventListener('appinstalled', () => { PWA.prompt = null; refreshSettings(); });
  if (!PWA.supported) return;

  /* জায়গা কম পড়লে ব্রাউজার যেন হিসাবের ডেটা মুছে না ফেলে */
  if (standalone()) navigator.storage?.persist?.().catch(() => {});

  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate(worker);
      });
    });
  }).catch(e => console.warn('service worker:', e));
  navigator.serviceWorker.ready.then(() => { PWA.ready = true; refreshSettings(); });
}

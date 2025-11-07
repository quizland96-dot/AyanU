// app.js - AyanFX PWA frontend with preloader and chart drawing (uses AlphaVantage backend)
const CONFIG = {
  apiBase: localStorage.getItem("fx_apiBase") || "",
  userId: localStorage.getItem("fx_userId") || "user1",
  vapidPublic: localStorage.getItem("fx_vapid_public") || ""
};

let priceChart = null;

function $(id){ return document.getElementById(id); }
function show(el){ el.classList.remove('hidden'); }
function hide(el){ el.classList.add('hidden'); }

function init(){
  // hide splash after short delay
  setTimeout(()=>{
    document.getElementById('splash').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
  }, 900);

  // wire events
  $('analyzeBtn').addEventListener('click', analyze);
  $('settingsBtn').addEventListener('click', openSettings);
  $('saveSettings').addEventListener('click', (e)=>{ e.preventDefault(); saveSettings(); });
  $('cancelSettings').addEventListener('click', ()=>{ $('settingsDialog').close(); });
  registerSW();
  // try auto-subscribe if vapid present
  setTimeout(()=> subscribeForPush().catch(()=>{}), 1200);
}

// Chart drawing (candlestick)
function drawCandlestick(candles){
  try {
    const ctx = $('priceChart').getContext('2d');
    const ds = candles.map(c => ({ x: new Date(c.t), o: c.open, h: c.high, l: c.low, c: c.close }));
    if(priceChart) priceChart.destroy();
    priceChart = new Chart(ctx, {
      type: 'candlestick',
      data: { datasets: [{ label: 'Price', data: ds }] },
      options: {
        plugins:{ legend:{ display: false } },
        scales: {
          x: { type: 'time', time: { tooltipFormat: 'yyyy-MM-dd HH:mm' } }
        }
      }
    });
  } catch(e){
    console.error('drawCandlestick error', e);
  }
}

function setSignalDisplay(sig){
  $('signalLabel').textContent = sig.signal ? sig.signal.toUpperCase() : '—';
  $('confidence').textContent = `Confidence: ${(sig.confidence*100||0).toFixed(0)}%`;
  $('entry').textContent = sig.suggested_levels ? sig.suggested_levels.entry : '—';
  $('stop').textContent = sig.suggested_levels ? sig.suggested_levels.stop : '—';
  $('tp').textContent = sig.suggested_levels ? sig.suggested_levels.take_profit : '—';
}

function renderIndicators(ind){
  const p = $('indicators'); p.innerHTML = '';
  for(const k of Object.keys(ind)){
    const d = document.createElement('div'); d.className='item';
    d.innerHTML = `<strong>${k}</strong><div>${ind[k]}</div>`;
    p.appendChild(d);
  }
}

function renderExplanation(t){ $('explanation').textContent = t || ''; }

function cacheKey(pair, timeframe){ return `cache:${pair}:${timeframe}`; }

async function analyze(){
  const pair = $('pair').value.trim() || 'EURUSD';
  const timeframe = $('timeframe').value;
  const lookback = parseInt($('lookback').value,10) || 200;
  if(!CONFIG.apiBase){
    alert('Set Backend API base in Settings first.');
    openSettings();
    return;
  }
  show($('result'));
  const payload = { user_id: CONFIG.userId, pair, timeframe, lookback };
  // show cached if available
  const cached = localStorage.getItem(cacheKey(pair, timeframe));
  if(cached){
    try{ const j = JSON.parse(cached); setSignalDisplay({signal:j.signal,confidence:j.confidence,suggested_levels:j.suggested_levels}); renderIndicators(j.indicators||{}); renderExplanation(j.explanation||''); if(j.candles) drawCandlestick(j.candles);}catch(e){}
  }
  try{
    const resp = await fetch(`${CONFIG.apiBase.replace(/\/+$/,'')}/analyze`, {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload)
    });
    if(!resp.ok) throw new Error(await resp.text());
    const data = await resp.json();
    localStorage.setItem(cacheKey(pair,timeframe), JSON.stringify(data));
    setSignalDisplay({signal:data.signal,confidence:data.confidence,suggested_levels:data.suggested_levels});
    renderIndicators(data.indicators||{}); renderExplanation(data.explanation||'');
    if(data.candles && data.candles.length) drawCandlestick(data.candles);
  }catch(err){ console.error(err); alert('Analyze failed: '+(err.message||err)); }
}

function openSettings(){
  $('apiBase').value = CONFIG.apiBase || '';
  $('userId').value = CONFIG.userId || 'user1';
  $('vapidPublic').value = CONFIG.vapidPublic || '';
  $('settingsDialog').showModal();
}

function saveSettings(){
  CONFIG.apiBase = $('apiBase').value.trim() || CONFIG.apiBase;
  CONFIG.userId = $('userId').value.trim() || CONFIG.userId;
  CONFIG.vapidPublic = $('vapidPublic').value.trim() || '';
  localStorage.setItem('fx_apiBase', CONFIG.apiBase);
  localStorage.setItem('fx_userId', CONFIG.userId);
  localStorage.setItem('fx_vapid_public', CONFIG.vapidPublic);
  $('settingsDialog').close();
  alert('Settings saved');
  subscribeForPush().catch(()=>{});
}

function registerSW(){
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('/service-worker.js').then(()=>console.log('SW registered')).catch(console.error);
  }
}

function urlBase64ToUint8Array(base64String){ const padding='='.repeat((4-base64String.length%4)%4); const base64=(base64String+padding).replace(/\-/g,'+').replace(/_/g,'/'); const raw=atob(base64); const out=new Uint8Array(raw.length); for(let i=0;i<raw.length;++i) out[i]=raw.charCodeAt(i); return out; }

async function subscribeForPush(){
  if(!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const vapid = CONFIG.vapidPublic || localStorage.getItem('fx_vapid_public') || '';
  if(!vapid) return;
  try{
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey: urlBase64ToUint8Array(vapid) });
    await fetch(`${CONFIG.apiBase.replace(/\/+$/,'')}/push/subscribe`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(sub) });
    console.log('Push subscribed');
  }catch(e){ console.error('Push subscribe', e); }
}

window.addEventListener('load', init);

// Presentation assets only; no simulation or platform business logic.
const api = typeof tt !== 'undefined' ? tt : typeof wx !== 'undefined' ? wx : null;
const embedded = typeof window !== 'undefined' && window.__JCW_MEDIA || {};
export function url(path) { return embedded[path] || (api ? path : '../' + path); }
export function image(path) {
  const im = api ? api.createImage() : new Image();
  im.src = url(path); return im;
}
export function loadTitleFont(done) {
  try {
    if (api && api.loadFont) { const name = api.loadFont(url('fonts/zcool-kuaile-subset.ttf')); if(name) done(name); }
    else if (typeof FontFace !== 'undefined') {
      const font = new FontFace('JCWTitle', 'url("' + url('fonts/zcool-kuaile-subset.ttf') + '")');
      font.load().then(f => { document.fonts.add(f); done('JCWTitle'); }).catch(() => {});
    }
  } catch (_) { /* System bold fallback. */ }
}
const sounds = {};
let enabled = true;
export function setSound(value) { enabled=value; if(!value) Object.values(sounds).forEach(s=>{if(s.stop)s.stop();else s.pause();}); }
export function play(name) {
  if(!enabled) return;
  try {
    let s=sounds[name];
    if(!s) { s=api ? api.createInnerAudioContext() : new Audio(); s.src=url('audio/'+name+'.wav'); if(api)s.obeyMuteSwitch=true; sounds[name]=s; }
    if(api) { s.stop(); s.play(); } else { s.currentTime=0; const p=s.play(); if(p)p.catch(()=>{}); }
  } catch (_) { /* Audio must never interrupt a turn. */ }
}

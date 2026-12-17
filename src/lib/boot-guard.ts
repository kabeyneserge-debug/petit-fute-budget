/**
 * Garde-fou de démarrage (script en ligne, exécuté avant React).
 *
 * Si l'app ne démarre pas — fichier JavaScript qui ne se charge pas, ancien
 * cache du téléphone, erreur inattendue — l'écran de démarrage ne reste plus
 * bloqué :
 *   1. un fichier de l'app manque ou rien ne démarre en 12 s → réparation
 *      automatique (une fois) : on retire le service worker et ses caches, puis
 *      on recharge. Le budget (localStorage) n'est JAMAIS effacé ;
 *   2. si ça ne suffit pas → une carte « Réparer l'app / Réessayer » s'affiche,
 *      avec le détail de l'erreur pour le support.
 * Écrit en ES5 pour fonctionner même sur un vieux navigateur.
 */
export const BOOT_GUARD = `(function(){try{
var K='pfb-reparation',w=window,lance=false;w.__pfbErreurs=[];
function base(){var p=location.pathname,i=p.indexOf('/installer');return i>=0?p.slice(0,i+1):p.replace(/[^\\/]*$/,'');}
function dejaTente(){try{var t=+sessionStorage.getItem(K);return t&&Date.now()-t<120000;}catch(e){return false;}}
function reparer(){if(lance)return;lance=true;try{sessionStorage.setItem(K,String(Date.now()));}catch(e){}
var ps=[],fini=false,go=function(){if(fini)return;fini=true;location.replace(base()+'?reparation='+Date.now());};
try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)ps.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister();}));}));}catch(e){}
try{if(w.caches)ps.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k);}));}));}catch(e){}
Promise.all(ps).then(go,go);setTimeout(go,3000);}
function aide(){if(w.__pfbPret||document.getElementById('pfb-aide')||!document.body)return;
var d=document.createElement('div'),err=w.__pfbErreurs.slice(-2).join(' \\u00b7 ').replace(/[<>&"]/g,'');d.id='pfb-aide';d.setAttribute('role','alert');
d.style.cssText='position:fixed;left:16px;right:16px;bottom:24px;z-index:9999;max-width:448px;margin:0 auto;background:#fff;border:2px solid #E0D0AE;border-radius:18px;padding:16px;font:14px/1.45 system-ui,sans-serif;color:#4A3F55;box-shadow:0 8px 24px rgba(74,63,85,.18)';
d.innerHTML='<b style="font-size:15px">L\\u2019app a du mal \\u00e0 d\\u00e9marrer.</b><br>V\\u00e9rifie ta connexion, puis touche \\u00ab\\u00a0R\\u00e9parer\\u00a0\\u00bb. Ton budget est conserv\\u00e9.'+(err?'<div style="margin-top:6px;font-size:11px;color:#6B6070;word-break:break-word">D\\u00e9tail\\u00a0: '+err+'</div>':'')+'<div style="display:flex;gap:8px;margin-top:12px"><button id="pfb-rep" style="flex:1;height:44px;border:0;border-radius:12px;background:#8D704A;color:#fff;font-weight:700;font-size:15px">R\\u00e9parer l\\u2019app</button><button id="pfb-rel" style="flex:1;height:44px;border:1.5px solid #E0D0AE;border-radius:12px;background:#fff;color:#5A4830;font-weight:700;font-size:15px">R\\u00e9essayer</button></div>';
document.body.appendChild(d);document.getElementById('pfb-rep').onclick=function(){lance=false;try{sessionStorage.removeItem(K);}catch(e){}reparer();};document.getElementById('pfb-rel').onclick=function(){location.reload();};}
w.addEventListener('error',function(e){var t=e.target;
if(t&&t!==w&&(t.tagName==='SCRIPT'||t.tagName==='LINK')){var u=t.src||t.href||'';w.__pfbErreurs.push('fichier non charg\\u00e9 '+u.split('/').pop());
if(u.indexOf('/_next/')>=0&&!w.__pfbPret){if(!dejaTente())reparer();else setTimeout(aide,300);}}
else if(e.message){w.__pfbErreurs.push(String(e.message).slice(0,160));}},true);
w.addEventListener('unhandledrejection',function(e){var r=e.reason;w.__pfbErreurs.push(String(r&&r.message||r).slice(0,160));});
setTimeout(function(){if(w.__pfbPret)return;if(!dejaTente())reparer();else aide();},12000);
}catch(e){}})();`;

/** À appeler dès qu'un vrai écran de l'app s'affiche : le garde-fou se retire. */
export function markBootReady() {
  if (typeof window === "undefined") return;
  (window as unknown as { __pfbPret?: boolean }).__pfbPret = true;
  document.getElementById("pfb-aide")?.remove();
  try { sessionStorage.removeItem("pfb-reparation"); } catch { /* navigation privée */ }
}

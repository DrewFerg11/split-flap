const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/index-rScOpSrP.2k3lloMP.js","_astro/preload-helper.BTz1ND9W.js","_astro/install-dialog-ChRWE6GU.VbxZeuaD.js","_astro/styles-BiOOVrm2.DkdsgZJt.js","_astro/no-port-picked-DPUnbpty.BksoZ_7k.js"])))=>i.map(i=>d[i]);
import{t as e}from"./preload-helper.BTz1ND9W.js";var t=()=>`usb`in navigator&&(!(`serial`in navigator)||/Android/.test(navigator.userAgent)),n,r=()=>n??=e(()=>import(`./index-rScOpSrP.2k3lloMP.js`).then((function(e){return e.i})),__vite__mapDeps([0,1])),i=async n=>{let a;e(()=>import(`./install-dialog-ChRWE6GU.VbxZeuaD.js`),__vite__mapDeps([2,3,1]));try{a=await(async()=>{if(!t())return navigator.serial.requestPort();let{requestUsbSerialPort:e}=await r();return e()})()}catch(t){t.name===`NotFoundError`?e(()=>import(`./no-port-picked-DPUnbpty.BksoZ_7k.js`).then((e=>e.openNoPortPickedDialog((()=>i(n))))),__vite__mapDeps([4,3])):alert(`Error: ${t.message}`);return}if(!a)return;try{await a.open({baudRate:115200,bufferSize:8192})}catch(e){alert(e.message);return}let o=document.createElement(`ewt-install-dialog`);o.port=a,o.manifestPath=n.manifest||n.getAttribute(`manifest`),o.overrides=n.overrides,o.addEventListener(`closed`,(()=>{a.close()}),{once:!0}),document.body.appendChild(o)},a=class e extends HTMLElement{connectedCallback(){if(this.renderRoot)return;if(this.renderRoot=this.attachShadow({mode:`open`}),!e.isSupported||!e.isAllowed)return this.toggleAttribute(`install-unsupported`,!0),void(this.renderRoot.innerHTML=e.isAllowed?`<slot name='unsupported'>Your browser does not support installing things on ESP devices. Use Mozilla Firefox, Google Chrome, Microsoft Edge or Google Chrome on Android.</slot>`:`<slot name='not-allowed'>You can only install ESP devices on HTTPS websites or on the localhost.</slot>`);this.toggleAttribute(`install-supported`,!0),t()&&r().catch((()=>{n=void 0}));let a=document.createElement(`slot`);a.addEventListener(`click`,(async e=>{e.preventDefault(),i(this)})),a.name=`activate`;let o=document.createElement(`button`);if(o.innerText=`Connect`,a.append(o),`adoptedStyleSheets`in Document.prototype&&`replaceSync`in CSSStyleSheet.prototype){let t=new CSSStyleSheet;t.replaceSync(e.style),this.renderRoot.adoptedStyleSheets=[t]}else{let t=document.createElement(`style`);t.innerText=e.style,this.renderRoot.append(t)}this.renderRoot.append(a)}};a.isSupported=`serial`in navigator||`usb`in navigator,a.isAllowed=window.isSecureContext,a.style=`
  button {
    position: relative;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    padding: 10px 24px;
    color: var(--esp-tools-button-text-color, #fff);
    background-color: var(--esp-tools-button-color, #03a9f4);
    border: none;
    border-radius: var(--esp-tools-button-border-radius, 9999px);
  }
  button::before {
    content: " ";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    right: 0;
    opacity: 0.2;
    border-radius: var(--esp-tools-button-border-radius, 9999px);
  }
  button:hover::before {
    background-color: rgba(255,255,255,.8);
  }
  button:focus {
    outline: none;
  }
  button:focus::before {
    background-color: white;
  }
  button:active::before {
    background-color: grey;
  }
  :host([active]) button {
    color: rgba(0, 0, 0, 0.38);
    background-color: rgba(0, 0, 0, 0.12);
    box-shadow: none;
    cursor: unset;
    pointer-events: none;
  }
  .hidden {
    display: none;
  }`,customElements.define(`esp-web-install-button`,a);function o(e){window.goatcounter?.count?.({path:e,title:e,event:!0})}var s;customElements.whenDefined(`ewt-install-dialog`).then(e=>{let t=Object.getOwnPropertyDescriptor(e.prototype,`_installState`),{get:n,set:r}=t??{};n&&r&&Object.defineProperty(e.prototype,"_installState",{...t,set(e){let t=n.call(this)?.state;r.call(this,e),s&&e?.state===`finished`&&t!==`finished`&&o(`flash/done/`+s)}})});async function c(e){let t=e.querySelector(`fieldset`),n=e.querySelector(`[data-status]`),r=e.querySelector(`[data-component]`),i=e.querySelector(`[data-version]`),a=e.querySelector(`[data-board]`),c=e.querySelector(`esp-web-install-button`),l=new URL(e.dataset.siteRoot??`/`,location.origin),u=new URL(`firmware/`,l);function d(e,t){e.replaceChildren(...t.map(([e,t])=>new Option(t,e)))}try{let e=await fetch(new URL(`index.json`,u));if(e.status===404){n.textContent=`No firmware has been published for browser installation yet.`;return}if(!e.ok)throw Error(`Firmware catalog request failed`);let f=await e.json();if(f.schema!==1||!f.components){n.textContent=`This page cannot read the published firmware catalog format.`;return}let p=Object.fromEntries(Object.entries(f.components).map(([e,t])=>[e,{...t,versions:t.versions.filter(e=>Object.keys(e.envs??{}).length)}]).filter(([,e])=>e.versions.length));if(!Object.keys(p).length){n.textContent=`No firmware has been published for browser installation yet.`;return}function m(){let e=p[r.value].versions.find(e=>e.version===i.value)?.envs[a.value]?.manifest,t=e?new URL(e,l):void 0;!t||t.origin!==u.origin||!t.pathname.startsWith(u.pathname)?(c.hidden=!0,n.hidden=!1,n.textContent=`This board does not have an installation manifest.`):(c.setAttribute(`manifest`,t.href),c.hidden=!1,n.hidden=!0)}function h(){let e=p[r.value].versions.find(e=>e.version===i.value),t=Object.entries(e?.envs??{});d(a,t.map(([e,t])=>[e,t.name])),e?.envs.controller&&(a.value=`controller`),m()}function g(){let e=p[r.value].versions,t=[...e.filter(e=>!e.prerelease),...e.filter(e=>e.prerelease)];d(i,t.map(e=>[e.version,`v${e.version}${e.prerelease?` (pre-release)`:``}`])),h()}d(r,Object.entries(p).map(([e,t])=>[e,t.name])),p.controller&&(r.value=`controller`),r.addEventListener(`change`,g),i.addEventListener(`change`,h),a.addEventListener(`change`,m),c.querySelector(`[slot="activate"]`)?.addEventListener(`click`,()=>{s=[r.value,i.value,a.value].join(`/`),o(`flash/start/`+s)}),g(),t.hidden=!1}catch{n.textContent=`The firmware catalog could not be loaded. Refresh this page to try again.`}}for(let e of document.querySelectorAll(`.firmware-flasher`))c(e);
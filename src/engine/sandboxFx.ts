import type { CustomAnimDef, CustomFxDef, CustomTransDef } from '../types/studio';

export const BUILTIN_FX: Array<{ id: string; label: string; params: Record<string, number> }> = [
  { id: 'snow', label: 'Snow', params: { density: 0.55, speed: 1 } },
  { id: 'embers', label: 'Embers', params: { density: 0.5, speed: 1 } },
  { id: 'vignette', label: 'Vignette', params: { strength: 0.45 } },
  { id: 'filmGrain', label: 'Film Grain', params: { intensity: 0.35 } },
  { id: 'lightLeak', label: 'Light Leak', params: { hue: 220, intensity: 0.45 } },
  { id: 'shake', label: 'Camera Shake', params: { amp: 6, freq: 14 } },
  { id: 'letterbox', label: 'Letterbox', params: { size: 0.1 } },
  { id: 'glitch', label: 'Glitch', params: { intensity: 0.45 } },
  { id: 'confetti', label: 'Confetti', params: { count: 36 } },
  { id: 'progressBar', label: 'Progress Bar', params: { height: 5 } },
];

export const DEFAULT_VAULT: Record<string, CustomFxDef> = {
  royalPulse: {
    params: { glow: 0.55 },
    code: "const g=ctx.createRadialGradient(width/2,height*.42,10,width/2,height*.42,width*.7);const a=(.12+.08*Math.sin(t*3))*params.glow;g.addColorStop(0,`rgba(37,99,235,${a})`);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);",
  },
  goldEmbers: {
    params: { count: 24, speed: 85 },
    code: "for(let i=0;i<params.count;i++){const x=(rand()*width+Math.sin(t*2+i)*18+width)%width,y=((rand()*height-t*params.speed)%height+height)%height;ctx.fillStyle=`rgba(255,195,90,${.4+rand()*.5})`;ctx.beginPath();ctx.arc(x,y,1.5+rand()*2.5,0,6.283);ctx.fill();}",
  },
  scanlines: {
    params: { alpha: 0.14, step: 6 },
    code: "ctx.fillStyle=`rgba(0,0,0,${params.alpha})`;for(let y=0;y<height;y+=Math.max(3,params.step))ctx.fillRect(0,y,width,2);",
  },
};

export const DEFAULT_ANIM_VAULT: Record<string, CustomAnimDef> = {
  kineticDrift: {
    name: 'Kinetic Drift',
    description: 'Authoritative push-in with subtle settle',
    ease: 'expoOut',
    from: { scale: 1.0, x: -16, y: 12, rot: -1.2, opacity: 0.9 },
    to: { scale: 1.14, x: 10, y: -6, rot: 0.4, opacity: 1 },
    keyframes: [
      { at: 0, scale: 1.0, x: -16, y: 12, rot: -1.2, opacity: 0.85, ease: 'expoOut' },
      { at: 0.35, scale: 1.1, x: 0, y: 0, rot: 0, opacity: 1, ease: 'easeInOut' },
      { at: 1, scale: 1.14, x: 10, y: -6, rot: 0.4, opacity: 1 },
    ],
  },
  elasticPop: {
    name: 'Elastic Punch',
    description: 'Spring snap entrance that settles smoothly',
    ease: 'spring',
    from: { scale: 0.86, x: 0, y: 26, rot: -2, opacity: 0.25 },
    to: { scale: 1.05, x: 0, y: 0, rot: 0, opacity: 1 },
    keyframes: [
      { at: 0, scale: 0.86, x: 0, y: 26, rot: -2, opacity: 0.25, ease: 'spring' },
      { at: 0.32, scale: 1.04, x: 0, y: 0, rot: 0, opacity: 1, ease: 'easeOut' },
      { at: 1, scale: 1.08, x: 0, y: -4, rot: 0, opacity: 1 },
    ],
  },
  floatBreath: {
    name: 'Organic Float',
    description: 'Gentle continuous breathing sway',
    ease: 'easeInOut',
    from: { scale: 1.06, x: 0, y: 0, rot: 0, opacity: 1 },
    to: { scale: 1.1, x: 0, y: 0, rot: 0, opacity: 1 },
    pulse: { freq: 0.55, ampX: 8, ampY: 10, ampScale: 0.025, ampRot: 0.9 },
  },
};

export const DEFAULT_TRANS_VAULT: Record<string, CustomTransDef> = {
  circleIris: {
    name: 'Circle Iris',
    description: 'Expanding radial reveal from center',
    sec: 0.38,
    ease: 'expoOut',
    clipShape: 'circleIris',
    prev: { scale: 1.08, opacity: 0.7 },
    next: { scale: 1.12, opacity: 1 },
  },
  whipFlash: {
    name: 'Whip & Flash',
    description: 'Fast horizontal whip with crisp light flash',
    sec: 0.28,
    ease: 'expoOut',
    clipShape: 'wipeLeft',
    prev: { x: -120, scale: 1.06, opacity: 0.4 },
    next: { x: 110, scale: 1.12, opacity: 1 },
    flashColor: '#FFFFFF',
    flashPeak: 0.55,
  },
  diagonalWipe: {
    name: 'Diagonal Slash',
    description: 'Angled editorial reveal across the frame',
    sec: 0.34,
    ease: 'easeInOut',
    clipShape: 'diagonal',
    prev: { x: -24, scale: 1.04, opacity: 0.85 },
    next: { x: 24, scale: 1.06, opacity: 1 },
  },
  splitCurtain: {
    name: 'Split Curtain',
    description: 'Symmetrical center-out horizontal reveal',
    sec: 0.36,
    ease: 'expoOut',
    clipShape: 'splitH',
    prev: { scale: 0.96, opacity: 0.65 },
    next: { scale: 1.08, opacity: 1 },
  },
};

const FX_WORKER_SRC = `const fetch=undefined,XMLHttpRequest=undefined,WebSocket=undefined,EventSource=undefined,indexedDB=undefined,caches=undefined,BroadcastChannel=undefined,importScripts=undefined,navigator=undefined;for(const k of ['fetch','XMLHttpRequest','WebSocket','EventSource','indexedDB','caches','BroadcastChannel','importScripts','navigator','location','indexedDB'])try{Object.defineProperty(self,k,{value:undefined,configurable:false,writable:false})}catch{}const C=new Map();let cv=null,cx=null;const mkR=sd=>{let s=(sd>>>0)||123456789;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};};const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,p)=>a+(b-a)*p;self.onmessage=e=>{const{jobId,width,height,t,localT,progress,frame,seed,params,fxId,code}=e.data;try{if(typeof OffscreenCanvas==='undefined')throw new Error('No OffscreenCanvas');if(!cv||cv.width!==width||cv.height!==height){cv=new OffscreenCanvas(width,height);cx=cv.getContext('2d');}cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,width,height);let fn=C.get(fxId);if(!fn||fn._s!==code){fn=new Function('ctx','state','self','globalThis','Function','eval','importScripts','postMessage','with(state){'+code+'}');fn._s=code;C.set(fxId,fn);}fn(cx,{width,height,t,localT,progress,frame:frame||0,seed,params:params||{},rand:mkR(seed),clamp,lerp},undefined,undefined,undefined,undefined,undefined,undefined);const bmp=cv.transferToImageBitmap();self.postMessage({jobId,bmp},[bmp]);}catch(err){self.postMessage({jobId,error:err?.message||String(err)});}};`;

let fxWorker: Worker | null = null;
let fxSeq = 1;
export const disabledCustomFx = new Set<string>();

const UNSAFE_FX_TOKENS =
  /\b(window|document|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|EventSource|caches|BroadcastChannel|importScripts|navigator|eval|Function|self|globalThis|constructor|__proto__|prototype|postMessage|Worker|Blob|URL|location|parent|top|frames|opener|import)\b/;

export function checkUnsafeFxCode(code: string): string | null {
  const src = String(code || '');
  if (src.length > 20000) return 'code too long';
  // Template-literal / string-concatenation escapes of global names.
  if (/\[["'`](?:self|globalThis|fetch|indexedDB|constructor)["'`]\]/.test(src)) return 'computed global access';
  const m = src.match(UNSAFE_FX_TOKENS);
  if (m) return m[1];
  return null;
}

export function runSandboxedFx(
  fxId: string,
  code: string,
  st: {
    width: number;
    height: number;
    t: number;
    localT: number;
    progress: number;
    frame: number;
    seed: number;
    params: Record<string, number>;
  },
  onNotify?: (msg: string, isErr?: boolean) => void
): Promise<ImageBitmap | null> {
  if (disabledCustomFx.has(fxId) || typeof OffscreenCanvas === 'undefined') {
    return Promise.resolve(null);
  }
  if (!fxWorker) {
    try {
      // data: URL gives the worker an opaque origin (no app-origin fetch or
      // storage even if user code escapes the scope); blob fallback if blocked.
      try {
        fxWorker = new Worker(`data:text/javascript;charset=utf-8,${encodeURIComponent(FX_WORKER_SRC)}`);
      } catch {
        fxWorker = new Worker(URL.createObjectURL(new Blob([FX_WORKER_SRC], { type: 'text/javascript' })));
      }
    } catch {
      disabledCustomFx.add(fxId);
      return Promise.resolve(null);
    }
  }
  return new Promise((resolve) => {
    const w = fxWorker!;
    const j = fxSeq++;
    let done = false;
    const cleanup = () => {
      w.removeEventListener('message', onM);
      w.removeEventListener('error', onErr);
      clearTimeout(tm);
    };
    const tm = setTimeout(() => {
      if (done) return;
      done = true;
      cleanup();
      w.terminate();
      fxWorker = null;
      disabledCustomFx.add(fxId);
      onNotify?.(`Disabled "${fxId}": exceeded 250ms budget`, true);
      resolve(null);
    }, 250);
    const onErr = () => {
      if (done) return;
      done = true;
      cleanup();
      w.terminate();
      fxWorker = null;
      disabledCustomFx.add(fxId);
      resolve(null);
    };
    const onM = (ev: MessageEvent) => {
      if (ev.data?.jobId !== j) return;
      cleanup();
      if (done) {
        ev.data.bmp?.close?.();
        return;
      }
      done = true;
      if (ev.data.error) {
        disabledCustomFx.add(fxId);
        onNotify?.(`FX "${fxId}": ${ev.data.error}`, true);
        resolve(null);
      } else {
        resolve(ev.data.bmp || null);
      }
    };
    w.addEventListener('message', onM);
    w.addEventListener('error', onErr);
    w.postMessage({ jobId: j, fxId, code, ...st });
  });
}

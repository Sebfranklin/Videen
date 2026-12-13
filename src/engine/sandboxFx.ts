import type { CustomFxDef } from '../types/studio';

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

const FX_WORKER_SRC = `const fetch=undefined,XMLHttpRequest=undefined,WebSocket=undefined,EventSource=undefined,indexedDB=undefined,caches=undefined,BroadcastChannel=undefined,importScripts=undefined,navigator=undefined;const C=new Map();let cv=null,cx=null;const mkR=sd=>{let s=(sd>>>0)||123456789;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};};const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,p)=>a+(b-a)*p;self.onmessage=e=>{const{jobId,width,height,t,localT,progress,frame,seed,params,fxId,code}=e.data;try{if(typeof OffscreenCanvas==='undefined')throw new Error('No OffscreenCanvas');if(!cv||cv.width!==width||cv.height!==height){cv=new OffscreenCanvas(width,height);cx=cv.getContext('2d');}cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,width,height);let fn=C.get(fxId);if(!fn||fn._s!==code){fn=new Function('ctx','state','with(state){'+code+'}');fn._s=code;C.set(fxId,fn);}fn(cx,{width,height,t,localT,progress,frame:frame||0,seed,params:params||{},rand:mkR(seed),clamp,lerp});const bmp=cv.transferToImageBitmap();self.postMessage({jobId,bmp},[bmp]);}catch(err){self.postMessage({jobId,error:err?.message||String(err)});}};`;

let fxWorker: Worker | null = null;
let fxSeq = 1;
export const disabledCustomFx = new Set<string>();

export function checkUnsafeFxCode(code: string): string | null {
  const m = String(code || '').match(
    /\b(window|document|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|importScripts|navigator|eval|Function)\b/
  );
  return m ? m[1] : null;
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
      fxWorker = new Worker(URL.createObjectURL(new Blob([FX_WORKER_SRC], { type: 'text/javascript' })));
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

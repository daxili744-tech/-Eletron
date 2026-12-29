import {detect,type Scan} from "./clean";
self.onmessage=(event:MessageEvent<Scan>)=>{
  const result=Uint32Array.from(detect(event.data));
  self.postMessage(result,{transfer:[result.buffer]});
};

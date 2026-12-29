import {analyze,countSecond,type Input} from "./spectrum";
self.onmessage=({data}:MessageEvent<Input>)=>{
  self.postMessage({result:analyze(data),second:countSecond(data)});
};

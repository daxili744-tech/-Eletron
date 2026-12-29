import { baseline } from "../backend/dist/shared/statistics.js";
import { DatabaseSync } from "node:sqlite";
import { importExperiment, exportExperiment } from "../backend/dist/shared/experiment.js";

const header = "timestamp_ms,channel_id,sensor_type,v1,v2,v3,quality\r\n";
const iso = ms => new Date(ms).toISOString();
const definitions = [
  ["acceleration", ["g","g","g"], 200],
  ["displacement", ["mm"], 10],
  ["temperature_humidity", ["℃","%RH"], 0.5],
  ["tilt", ["0/1"], null]
];
export class Records {
  active = null;
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS experiments(
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, meta TEXT, state TEXT);
      CREATE TABLE IF NOT EXISTS chunks(
        id INTEGER PRIMARY KEY, experiment INTEGER REFERENCES experiments(id) ON DELETE CASCADE, csv TEXT);
      CREATE TABLE IF NOT EXISTS revisions(
        id INTEGER PRIMARY KEY, experiment INTEGER REFERENCES experiments(id) ON DELETE CASCADE,
        channel TEXT NOT NULL, flags BLOB NOT NULL);
      CREATE INDEX IF NOT EXISTS by_channel ON revisions(experiment,channel,id);
      CREATE INDEX IF NOT EXISTS by_record ON chunks(experiment,id);
      UPDATE experiments SET state='中断' WHERE state='记录中';
    `);
    this.insert = this.db.prepare("INSERT INTO experiments(name,meta,state) VALUES(?,?,?)");
    this.append = this.db.prepare("INSERT INTO chunks(experiment,csv) VALUES(?,?)");
    this.update = this.db.prepare("UPDATE experiments SET meta=? WHERE id=?");
  }
  transaction(fn) {
    this.db.exec("BEGIN");
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  list() {
    return this.db.prepare("SELECT * FROM experiments ORDER BY id DESC").all().map(row => {
      const meta = JSON.parse(row.meta);
      return {id:row.id, calibration:row.id===this.active?.id && this.active.calibrate?10000:meta.baseline_ms, limits:row.id===this.active?.id?this.active.limits:undefined, name:row.name, state:row.state, start:meta.start_time,
        duration:Date.parse(meta.end_time)-Date.parse(meta.start_time)};
    });
  }
  start(start = Date.now(), calibrate=false) {
    if (this.active) throw Error("正在记录");
    const meta = {version:"1.0",model_id:"Arduino UNO",start_time:iso(start),end_time:iso(start),channels:[]};

    const id = this.insert.run("实验 " + new Date(start).toLocaleString("zh-CN"),JSON.stringify(meta),"记录中").lastInsertRowid;
    this.active = {id,start,meta,calibrate,lastTemp:-2000,lastAccel:-1};
    return id;
  }
  record(frame) {
    const a = this.active;
    if (!a) return;
    const t = Math.max(0,frame.receivedAt-a.start,a.lastTime ?? 0);
    a.lastTime=t;
    if (t > 3600000) return this.stop();
    const rows = [];
    function add(index,time,values,rate) {
      const [sensor_type,units,hz] = definitions[index];
      const channel_id = "CH"+(index+1);
      if (!a.meta.channels.some(c=>c.channel_id===channel_id))
        a.meta.channels.push({channel_id,sensor_type,units,sample_rate_hz:rate ?? hz,position:"未设置"});
      rows.push([time,channel_id,sensor_type,values[0],values[1],values[2],0].join(","));
    }
    const batch = frame.accelerationBatch;
    if (batch?.length) {
      if (a.sequence!==undefined && ((batch[0].sequence-a.sequence) >>> 0)>720000) {
        return this.stop("中断");
      }
      for (const [i,p] of batch.entries()) {
        const time = a.sequence === undefined ? t-(batch.length-1-i)*5 : a.lastAccel + ((p.sequence-a.sequence) >>> 0)*5;
        if (time < 0) continue;
        if (time > 3600000) break;
        a.sequence=p.sequence;
        a.lastAccel=time;
        add(0,a.lastAccel,[p.x,p.y,p.z].map(v=>v/9.80665));
      }
    } else if (a.sequence === undefined && Object.values(frame.acceleration).every(Number.isFinite)) {
      const {x,y,z} = frame.acceleration;
      add(0,t,[x,y,z].map(v=>v/9.80665),2);
      a.lastAccel = t;
    }
    if (Number.isFinite(frame.distanceCm)) {
      a.meta.distance_origin_cm ??= frame.distanceCm;
      add(1,t,[(frame.distanceCm-a.meta.distance_origin_cm)*10]);
    }
    if (t-a.lastTemp>=2000 && Number.isFinite(frame.temperatureC) &&
        Number.isFinite(frame.humidityPercent) && frame.humidityPercent>=0 && frame.humidityPercent<=100) {
      add(2,t,[frame.temperatureC,frame.humidityPercent]);
      a.lastTemp=t;
    }
    if (a.tilt!==frame.tilted) {
      add(3,t,[Number(frame.tilted)]);
      a.tilt=frame.tilted;
    }
    a.meta.end_time=iso(a.start+Math.max(t,a.lastAccel));
    if (a.calibrate && t>=10000) a.meta.baseline_ms=10000;
    this.transaction(()=>{
      if (rows.length) this.append.run(a.id,rows.join("\r\n")+"\r\n");
      this.update.run(JSON.stringify(a.meta),a.id);
    });
    if(a.meta.baseline_ms && !a.limits && t>=10000) {
      const files=this.files(a.id,true);
      const data=importExperiment(files.metaJson,files.dataCsv);
      a.limits=Object.fromEntries([...data.series].map(([id,s])=>
        [id,s.values.map((_,j)=>baseline(s,j)?.limit ?? null)]));
    }
  }
  stop(state="已保存") {
    if (!this.active) return;
    const {id,meta}=this.active;
    if (!meta.channels.length) this.db.prepare("DELETE FROM experiments WHERE id=?").run(id);
    else this.db.prepare("UPDATE experiments SET state=? WHERE id=?").run(state,id);
    this.active=null;
    return meta.channels.length ? id : null;
  }
  load(metaJson,dataCsv) {
    const data=importExperiment(metaJson,dataCsv);
    const files=exportExperiment(data);
    return this.transaction(()=>{
      const id=this.insert.run(data.meta.model_id,files.metaJson,"已导入").lastInsertRowid;
      this.append.run(id,files.dataCsv.slice(header.length));
      return id;
    });
  }
  files(id,allowActive=false) {
    const row=this.db.prepare("SELECT meta FROM experiments WHERE id=?").get(id);
    if (!row || (!allowActive && id===this.active?.id)) throw Error("请选择已结束的实验");
    const parts=this.db.prepare("SELECT csv FROM chunks WHERE experiment=? ORDER BY id").all(id);
    const files={metaJson:row.meta,dataCsv:header+parts.map(p=>p.csv).join("")};
    const revisions=this.db.prepare("SELECT channel,flags FROM revisions WHERE id IN (SELECT MAX(id) FROM revisions WHERE experiment=? GROUP BY channel)").all(id);
    if(!revisions.length) return files;
    const data=importExperiment(files.metaJson,files.dataCsv);
    for(const r of revisions) data.series.get(r.channel).quality.set(r.flags);
    return exportExperiment(data);
  }
  quality(id,{channel,indices,flag}) {
    if(!Number.isSafeInteger(id) || this.active || typeof channel!=="string") throw Error("请选择已结束的实验");
    const latest=()=>this.db.prepare("SELECT id,flags FROM revisions WHERE experiment=? AND channel=? ORDER BY id DESC LIMIT 1").get(id,channel);
    const current=latest();
    const original=()=>{
      const files=this.files(id);
      const s=importExperiment(files.metaJson,files.dataCsv).series.get(channel);
      if(!s) throw Error("通道不存在");
      return s.quality;
    };
    if(flag==="undo"){
      if(!current) throw Error("此通道没有可撤销的操作");
      return this.transaction(()=>{
        this.db.prepare("DELETE FROM revisions WHERE id=?").run(current.id);
        return latest()?.flags ?? original();
      });
    }
    if(![0,1,2].includes(flag) || !(indices instanceof Uint32Array)) throw Error("无效标记");
    const flags=current?.flags ?? original();
    let changed=false;
    for(const i of indices){
      if(i>=flags.length) throw Error("样本超出范围");
      if(flags[i]===flag || (flags[i]===2 && flag===1)) continue;
      changed=true;
      flags[i]=flag;
    }
    if(changed) this.db.prepare("INSERT INTO revisions(experiment,channel,flags) VALUES(?,?,?)").run(id,channel,flags);
    return flags;
  }
  remove(id) {
    if (id===this.active?.id) throw Error("请先停止记录");
    this.db.prepare("DELETE FROM experiments WHERE id=?").run(id);
  }
  close() { this.stop(); this.db.close(); }
}

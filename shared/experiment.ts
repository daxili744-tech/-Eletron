const units = {
  acceleration: ["g", "g", "g"],
  displacement: ["mm"],
  temperature_humidity: ["℃", "%RH"],
  tilt: ["0/1"],
} as const;
type Sensor = keyof typeof units;
export interface Channel {
  channel_id: string;
  sensor_type: Sensor;
  position: string;
  units: readonly string[];
  sample_rate_hz: number | null;
}
export interface Metadata {
  version: "1.0";
  baseline_ms?: 10000;
  model_id: string;
  start_time: string;
  end_time: string;
  channels: Channel[];
}
export interface Series {
  timestamps: Uint32Array;
  values: Float64Array[];
  quality: Uint8Array;
}
export interface Experiment {
  meta: Metadata;
  series: Map<string, Series>;
}
const header = "timestamp_ms,channel_id,sensor_type,v1,v2,v3,quality";
const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

function validate(meta: Metadata) {
  function check(ok: unknown, field: string) {
    if (!ok) throw new Error("meta.json: " + field + " 无效");
  }
  check(meta?.baseline_ms===undefined || meta.baseline_ms===10000,"baseline_ms");
  check(meta?.version === "1.0", "version");
  check(typeof meta.model_id === "string" && meta.model_id.trim(), "model_id");
  for (const key of ["start_time", "end_time"] as const) {
    const t = meta[key];
    check(typeof t === "string" && Number.isFinite(Date.parse(t)) &&
      new Date(t).toISOString() === t, key);
  }
  const duration = Date.parse(meta.end_time) - Date.parse(meta.start_time);
  check(duration >= 0 && duration <= 3600000, "时长");
  check(Array.isArray(meta.channels) && meta.channels.length, "channels");
  const channels = new Map<string, Channel>();
  for (const [i,c] of meta.channels.entries()) {
    const prefix = "channels[" + i + "].";
    check(typeof c?.channel_id === "string" && /^[A-Za-z0-9_-]+$/.test(c.channel_id) &&
      !channels.has(c.channel_id), prefix + "channel_id");
    check(typeof c.position === "string" && c.position.trim(), prefix + "position");
    check(typeof c.sensor_type === "string" && Object.hasOwn(units,c.sensor_type), prefix + "sensor_type");
    check(JSON.stringify(c.units) === JSON.stringify(units[c.sensor_type]), prefix + "units");
    const rate = c.sample_rate_hz;
    check(c.sensor_type === "tilt" ? rate === null :
      typeof rate === "number" && Number.isFinite(rate) && rate > 0, prefix + "sample_rate_hz");
    channels.set(c.channel_id,c);
  }
  return {duration,channels};
}

function checkSample(c: Channel, time: number, previous: number, duration: number,
  values: number[], quality: number, where: string) {
  if (!Number.isInteger(time) || time < 0 || time > duration || time < previous)
    throw new Error(where + " timestamp_ms 越界或倒序");
  if (![0,1,2].includes(quality)) throw new Error(where + " quality 无效");
  if (values.length !== c.units.length || !values.every(Number.isFinite))
    throw new Error(where + " 测量值缺失或无效");
  if (c.sensor_type === "tilt" && ![0,1].includes(values[0]))
    throw new Error(where + " tilt 只允许 0 或 1");
  if (c.sensor_type === "temperature_humidity" && (values[1] < 0 || values[1] > 100))
    throw new Error(where + " 湿度超出 0–100");
}

export function importExperiment(metaJson: string, dataCsv: string): Experiment {
  let meta: Metadata;
  try { meta = JSON.parse(metaJson.replace(/^\uFEFF/, "")); }
  catch { throw new Error("meta.json: JSON 格式无效"); }
  const {duration,channels} = validate(meta);
  const lines = dataCsv.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines[0] !== header) throw new Error("data.csv:1 表头不匹配");
  if (lines.at(-1) === "") lines.pop();
  // Count first so each channel needs only one allocation, even for hour-long records.
  const counts = new Map<string, number>();
  for (let i=1; i<lines.length; i++) {
    const id = lines[i].split(",", 2)[1];
    if (channels.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const series = new Map<string, Series>();
  for (const [id,c] of channels) {
    const n = counts.get(id) ?? 0;
    series.set(id,{timestamps:new Uint32Array(n), quality:new Uint8Array(n),
      values:c.units.map(() => new Float64Array(n))});
    counts.set(id,0);
  }
  for (let i=1; i<lines.length; i++) {
    const where = "data.csv:" + (i+1);
    const fields = lines[i].split(",");
    const [time,id,type] = fields;
    const c = channels.get(id);
    if (fields.length !== 7 || !c || c.sensor_type !== type)
      throw new Error(where + " 列数、通道或类型不匹配");
    const end = 3 + c.units.length;
    if (!/^\d+$/.test(time) || !/^[012]$/.test(fields[6]) ||
        fields.slice(end,6).some(v => v !== ""))
      throw new Error(where + " 时间、质量标记或空列无效");
    const values = fields.slice(3,end).map(v => numeric.test(v) ? Number(v) : NaN);
    const s = series.get(id)!;
    const k = counts.get(id)!;
    checkSample(c,+time,s.timestamps[k-1] ?? -1,duration,values,+fields[6],where);
    s.timestamps[k] = +time;
    s.quality[k] = +fields[6];
    values.forEach((v,j) => s.values[j][k] = v);
    counts.set(id,k+1);
  }
  return {meta,series};
}

export function exportExperiment({meta,series}: Experiment) {
  const {duration,channels} = validate(meta);
  if (series.size !== channels.size) throw new Error("通道数量不匹配");
  const lines = [header];
  for (const [id,c] of channels) {
    const s = series.get(id);
    if (!s || s.values.length !== c.units.length || s.quality.length !== s.timestamps.length ||
        s.values.some(v => v.length !== s.timestamps.length))
      throw new Error(id + " 数据列长度不匹配");
    for (let i=0; i<s.timestamps.length; i++) {
      const t = s.timestamps[i];
      const values = s.values.map(v => v[i]);
      checkSample(c,t,s.timestamps[i-1] ?? -1,duration,values,s.quality[i],id+"["+i+"]");
      lines.push([t,id,c.sensor_type,values[0],values[1],values[2],s.quality[i]].join(","));
    }
  }
  return {metaJson:JSON.stringify(meta,null,2), dataCsv:lines.join("\r\n")+"\r\n"};
}

import {TimeWindow} from "./components/WaveView";
import { Experiments, SavedCharts, type Saved } from "./components/Experiments";
import { receivedRate } from "./data";
import { useState } from "react";
import {
  Pulse as Activity,
  ArrowClockwise,
  ArrowUpRight,
  CheckCircle,
  FirstAidKit,
  Info,
  LinkBreak,
  Plug,
  Radio,
  Ruler,
  Thermometer,
  Drop,
  Warning,
  Waveform,
} from "@phosphor-icons/react";
import { useTelemetry } from "./hooks/useTelemetry";
import { displayPort, formatValue, resolveSelectedPort } from "./data";
import TrendChart from "./components/TrendChart";
export default function App() {
  const t = useTelemetry();
  const [limits,setLimits]=useState<(number|null)[]>();
  const rate = receivedRate(t.history, t.now);
  const [selected, setSelected] = useState("");
  const [review, setReview] = useState<{history: typeof t.history; now: number} | null>(null);
  const [saved,setSaved]=useState<Saved|null>(null);
  const active = t.status.connected;
  const port = displayPort(
    resolveSelectedPort(selected, t.ports),
    t.status.path,
    active,
  );
  const label = !t.online
    ? "服务未连接"
    : t.status.connecting
      ? "正在连接"
      : !active
        ? "设备离线"
        : t.stale
          ? "等待有效数据"
          : "正在采集";
  const current = t.sample;
  const missing =
    current &&
    [
      current.distanceCm,
      current.temperatureC,
      current.humidityPercent,
      current.acceleration.x,
      current.acceleration.y,
      current.acceleration.z,
      current.rollDeg,
      current.pitchDeg,
    ].some((v) => v === null);
  const alarm = !!current?.tilted && !t.stale;
  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="brand">
          <span className="brand-icon">
            <FirstAidKit size={27} weight="bold" />
          </span>
          <span>
            BRIDGE DOCTOR<small>桥梁模型 · 传感监测档案</small>
          </span>
        </div>
        <div className="mode-switch" role="group" aria-label="工作模式">
          <button aria-pressed={!review} onClick={() => setReview(null)}>采集模式</button>
          <button aria-pressed={!!review} onClick={() => {if(!review)setSaved(null);setReview(review ?? {history:t.history, now:Date.now()})}}>问诊模式</button>
        </div>
      </header>
      {window.bridgeDoctor && <Experiments onLimits={setLimits} ready={!t.stale} open={record=>{
        setSaved(record);
        setReview(record?{history:[],now:Date.now()}:null);
      }}/>}
      {review ? (
        <main className="review">
          <section className="page-heading">
            <div>
              <div className="eyebrow">问诊模式 / 波形回看</div>
              <h1>{saved?.name ?? "查看本次采集"}</h1>
              <p>{saved ? "完整实验 · 原始数据回看" : review.history.length
                ? "已固定切换时最近 60 秒内的波形。返回采集模式可查看实时数据。"
                : "暂无可回看的数据。请先连接设备，收到读数后再开始问诊。"}</p>
            </div>
            <button className="primary-button" onClick={() => setReview(null)}>返回采集</button>
          </section>
          {(saved || review.history.length>0) && <TimeWindow
            key={saved?.data.meta.start_time + ":" + saved?.name + ":" + review.now}
            duration={saved ? Math.max(1,Date.parse(saved.data.meta.end_time)-Date.parse(saved.data.meta.start_time)) :
              Math.max(1,review.now-review.history[0].receivedAt+100)}>
          {saved && <SavedCharts id={saved.id} data={saved.data}/>}
          {review.history.length > 0 && <section className="charts-grid">
            {(["acceleration","angle"] as const).map(kind => (
              <article className="chart-card" key={kind}>
                <h3>{kind === "acceleration" ? "三轴加速度" : "静态倾角"}</h3>
                <TrendChart kind={kind} history={review.history} now={review.now}/>
              </article>
            ))}
          </section>}
          </TimeWindow>}
        </main>
      ) : <main>
        <section className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="square" />
              实时问诊 / LIVE OBSERVATION
            </div>
            <h1>
              桥梁医生<span>·</span>问诊记<span className="title-dot">.</span>
            </h1>
            <p>读懂每一次变化，记录模型的此刻。</p>
          </div>
          <div className="record-number">
            <span>监测档案</span>
            <strong>No. 001</strong>
            <small>ARDUINO UNO</small>
          </div>
        </section>
        <section className="connection-panel" aria-label="设备连接">
          <div className="connection-title">
            <Plug size={23} />
            <div>
              <strong>连接监测设备</strong>
              <small>USB SERIAL / 115200 BAUD</small>
            </div>
          </div>
          <div className="connection-controls">
            <label className="sr-only" htmlFor="port">
              选择串口
            </label>
            <select
              id="port"
              value={port}
              onChange={(e) => setSelected(e.target.value)}
              disabled={active || t.busy || t.status.connecting}
            >
              {t.ports.length === 0 ? (
                <option value="">未发现串口设备</option>
              ) : (
                t.ports.map((p) => (
                  <option key={p.path} value={p.path}>
                    {p.path}
                    {p.manufacturer ? ` · ${p.manufacturer}` : ""}
                  </option>
                ))
              )}
            </select>
            <button
              className="icon-button"
              aria-label="刷新串口列表"
              onClick={() => void t.refresh()}
              disabled={t.busy}
            >
              <ArrowClockwise size={19} />
            </button>
            <button
              className="primary-button"
              onClick={() => void t.action("connect", port)}
              disabled={
                !port || active || t.busy || t.status.connecting || !t.online
              }
            >
              <Plug size={17} />
              {t.status.connecting ? "连接中…" : "连接设备"}
            </button>
            <button
              className="disconnect-button"
              onClick={() => void t.action("disconnect")}
              disabled={
                t.busy || (!active && !t.status.connecting && !t.status.path)
              }
            >
              <LinkBreak size={17} />
              断开
            </button>
          </div>
          <div
            className={`connection-state ${!t.stale ? "live" : ""}`}
            role="status"
          >
            <span className="status-dot" />
            {label}
          </div>
        </section>
        {(t.error || t.status.error) && (
          <div className="error-banner" role="alert">
            <Warning size={20} />
            {t.error || t.status.error}
          </div>
        )}
        <div className="status-strip">
          <span>
            <Radio size={15} />
            本地数据 · 不上传云端
          </span>
          <span>
            最后接收{" "}
            <b>
              {current
                ? new Date(current.receivedAt).toLocaleTimeString("zh-CN")
                : "—"}
            </b>
            {current && t.stale && <em>已过期</em>}
          </span>
        </div>
        <section className="overview-grid" aria-label="实时读数">
          <article className={`tilt-card ${alarm ? "alarm" : ""}`}>
            <div className="card-kicker">
              <span>01 / 倾倒监测</span>
              <Activity size={19} />
            </div>
            <div className="tilt-main">
              {alarm ? (
                <Warning size={36} weight="bold" />
              ) : t.stale ? (
                <Radio size={36} />
              ) : (
                <CheckCircle size={36} />
              )}
              <h2>
                {t.stale ? "等待问诊" : alarm ? "检测到倾倒" : "未检测到倾倒"}
              </h2>
            </div>
            <p role={alarm ? "alert" : "status"}>
              {t.stale
                ? current
                  ? "当前读数已过期，请检查设备连接。"
                  : "连接设备后查看实时倾倒状态。"
                : alarm
                  ? "KY-020 已触发，请检查模型姿态。"
                  : "KY-020 当前未触发倾倒信号。"}
            </p>
            <div className="card-footer">
              KY-020 · D4<span>蜂鸣器独立响应</span>
            </div>
          </article>
          {[
            {
              number: "02",
              title: "目标距离",
              english: "DISTANCE",
              value: current?.distanceCm,
              unit: "cm",
              sensor: "HC-SR04 · D8 / D9",
              Icon: Ruler,
            },
            {
              number: "03",
              title: "环境温度",
              english: "TEMPERATURE",
              value: current?.temperatureC,
              unit: "°C",
              sensor: "DHT11 · D6",
              Icon: Thermometer,
            },
            {
              number: "04",
              title: "相对湿度",
              english: "HUMIDITY",
              value: current?.humidityPercent,
              unit: "%",
              sensor: "DHT11 · D6",
              Icon: Drop,
            },
          ].map(({ number, title, english, value, unit, sensor, Icon }) => (
            <article
              className={`metric-card ${t.stale ? "stale-card" : ""}`}
              key={title}
            >
              <div className="card-kicker">
                <span>
                  {number} / {title}
                </span>
                <Icon size={21} />
              </div>
              <div className="metric-value">
                {formatValue(value)}
                <span>{unit}</span>
              </div>
              <div className="metric-caption">
                {current
                  ? value === null
                    ? "传感器缺测"
                    : t.stale
                      ? "过期读数"
                      : "实时读数"
                  : "等待数据"}
                <small>{english}</small>
              </div>
              <div className="card-footer">{sensor}</div>
            </article>
          ))}
        </section>
        <div className="section-heading">
          <h2>
            <span className="section-tag">02</span>动态观察{" "}
            <small>LIVE TRENDS</small>
          </h2>
          <span className="window-label">
            滚动窗口 <b>60 s</b>
          </span>
        </div>
        <section className="charts-grid">
          <article className="chart-card">
            <div className="chart-heading">
              <div>
                <h3>三轴加速度</h3>
                <p>ADXL345 / 含重力加速度{rate !== null && ` · 实收 ${rate} Hz`}</p>
              </div>
              <Waveform size={25} />
            </div>
            <div className="axis-values">
              {(["x", "y", "z"] as const).map((axis) => (
                <span key={axis}>
                  <small>{axis.toUpperCase()}</small>
                  <b>{formatValue(current?.acceleration[axis], 2)}</b>
                  <em>m/s²</em>
                </span>
              ))}
            </div>
            <TrendChart limits={limits} history={t.history} now={t.now} kind="acceleration" />
          </article>
          <article className="chart-card">
            <div className="chart-heading">
              <div>
                <h3>静态倾角</h3>
                <p>ADXL345 / 基于重力方向估算</p>
              </div>
              <ArrowUpRight size={25} />
            </div>
            <div className="axis-values angle-values">
              <span>
                <small>横滚 ROLL</small>
                <b>{formatValue(current?.rollDeg)}</b>
                <em>°</em>
              </span>
              <span>
                <small>俯仰 PITCH</small>
                <b>{formatValue(current?.pitchDeg)}</b>
                <em>°</em>
              </span>
            </div>
            <TrendChart history={t.history} now={t.now} kind="angle" />
          </article>
        </section>
        {(missing || (current && t.stale)) && (
          <div className="data-note" role="status">
            <Info size={17} />
            {t.stale
              ? "当前数值为最近一次接收记录，已过期；不能代表模型当前状态。"
              : "部分传感器缺测，显示为“—”；曲线在无效读数处断开。"}
          </div>
        )}
        <section className="notes-panel">
          <div className="notes-title">
            <span className="section-tag">03</span>
            <h2>问诊须知</h2>
            <small>READ BEFORE INTERPRETING</small>
          </div>
          <div className="note">
            <strong>01 / 倾角需要“静一静”</strong>
            <p>
              仅在设备基本静止时解读横滚与俯仰。振动和直线运动会影响估算结果。
            </p>
          </div>
          <div className="note">
            <strong>02 / 数据是观察的起点</strong>
            <p>
              本工具用于桥梁模型教学监测，不提供结构健康评分，也不能证明真实桥梁安全。
            </p>
          </div>
          <div className="note last-note">
            <strong>03 / 声音来自硬件</strong>
            <p>
              蜂鸣器由 KY-020 在本地独立触发；设备断开后，硬件报警仍然工作。
            </p>
          </div>
        </section>
      </main>}
      <footer>
        <span>
          <span className="square" />
          BRIDGE DOCTOR <b>观察 · 记录 · 理解</b>
        </span>
        <small>{window.bridgeDoctor ? "实验记录保存在本机" : "本次会话"}</small>
      </footer>
    </div>
  );
}

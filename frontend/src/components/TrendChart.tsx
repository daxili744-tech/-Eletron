import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReceivedTelemetry } from "../../../shared/protocol";
import { chartDomain, chartPoints } from "../data";
export default function TrendChart({
  history,
  now,
  kind,
}: {
  history: ReceivedTelemetry[];
  now: number;
  kind: "acceleration" | "angle";
}) {
  const acceleration = kind === "acceleration";
  const fields = acceleration
    ? [
        { key: "x", name: "X轴", color: "#D72E87" },
        { key: "y", name: "Y轴", color: "#257D79" },
        { key: "z", name: "Z轴", color: "#7657AD" },
      ]
    : [
        { key: "roll", name: "横滚", color: "#D72E87" },
        { key: "pitch", name: "俯仰", color: "#257D79" },
      ];
  // Null markers stop lines bridging missed telemetry intervals.
  const data = chartPoints(history, acceleration);
  return (
    <>
      <div className="chart-legend">
        {fields.map((f) => (
          <span key={f.key}>
            <i style={{ background: f.color }} />
            {f.name}
          </span>
        ))}
        <small>{acceleration ? "m/s²" : "°"}</small>
      </div>
      <div
        className="plot"
        role="img"
        aria-label={
          acceleration ? "最近60秒三轴加速度曲线" : "最近60秒横滚和俯仰角曲线"
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 12, right: 12, bottom: 0, left: -20 }}
          >
            <CartesianGrid
              stroke="#DED5CE"
              strokeDasharray="3 5"
              vertical={false}
            />
            <XAxis
              dataKey="time"
              type="number"
              domain={[now - 60000, now]}
              ticks={[now - 60000, now - 45000, now - 30000, now - 15000, now]}
              tickFormatter={(value) => `${Math.round((value - now) / 1000)}s`}
              tick={{ fill: "#776775", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "#776775", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              domain={chartDomain(kind)}
            />
            <Tooltip
              labelFormatter={(v) =>
                new Date(Number(v)).toLocaleTimeString("zh-CN")
              }
              contentStyle={{
                background: "#FFF8E7",
                border: "1px solid #352C35",
                borderRadius: 0,
                fontSize: 12,
              }}
            />
            {fields.map((f) => (
              <Line
                key={f.key}
                dataKey={f.key}
                name={f.name}
                stroke={f.color}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        {history.length === 0 && (
          <div className="empty-chart">
            等待设备数据<span>连接设备 后，曲线将在这里开始记录</span>
          </div>
        )}
      </div>
    </>
  );
}

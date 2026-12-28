# 实验交换协议 1.0

适用于本地记录、导入导出和病例。参见[示例文件夹](examples/experiment/)及[共享编解码器](../shared/experiment.ts)。本协议约定文件内容，串口帧与桌面文件选择器分别在后续阶段实现。

## meta.json

UTF-8 JSON。version 固定为字符串 "1.0"。model_id 为非空模型标识。start_time、end_time 使用 UTC 毫秒格式 YYYY-MM-DDTHH:mm:ss.sssZ，结束不得早于开始，最长 3600000 毫秒。channels 至少一项，允许同类型多测点。每项包含唯一 channel_id（英文字母、数字、下划线和短横线）、非空 position、sensor_type、units 和 sample_rate_hz。采样率为标称正数，事件通道为 null。目标频率见[架构说明](architecture.md)，低频历史数据可导入，不代表通过硬件验收。

| sensor_type | units | v1、v2、v3 顺序 |
|---|---|---|
| acceleration | ["g","g","g"] | X、Y、Z |
| displacement | ["mm"] | 相对位移，允许负值 |
| temperature_humidity | ["℃","%RH"] | 温度、相对湿度（0–100） |
| tilt | ["0/1"] | 0 正常或 1 报警 |

## data.csv

固定表头 timestamp_ms,channel_id,sensor_type,v1,v2,v3,quality。UTF-8，可带 BOM，支持 LF 和 CRLF。使用无引号的逗号分隔列。时间为相对开始的整数毫秒，含首尾边界。同通道时间非递减，跨通道可交错。同毫秒多行按通道内原顺序区分。导出按元数据通道顺序分组，不保证原文件行号一致。

已使用的测量列必须为有限十进制数，可用科学计数法。未使用的列留空。没有样本时不补行、不填零。quality 为 0 正常、1 疑似、2 人工排除。三种状态全部保存，分析时跳过 2。导入失败不返回部分结果。

## 调用方式

importExperiment(metaJson, dataCsv) 接收两个文件的文本，返回元数据和按通道索引的 Map。时间、各轴值、标记分别使用 Uint32Array、Float64Array 和 Uint8Array。exportExperiment(experiment) 返回 metaJson 和 dataCsv 文本。读写文件由调用方负责。旧版距离值转换为位移前须确定零点和正方向。委托方数据如有不同时间基准或单位，应显式转换后导入。

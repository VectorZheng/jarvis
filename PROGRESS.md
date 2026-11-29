# Jarvis 项目进度汇总（v1.0 第一版基线）

> 更新时间：2026-11-29  
> 当前状态：第一版全栈功能与日常手账风 UI 已跑通并验证通过，后续进入**体验精修阶段**。

---

## 一、已完成内容（第一版基线）

### 1. 后端与智能体能力（`server/`、`skills/rules/`）
- **实时日程统筹引擎**（`server/planner.mjs`、`GET /v1/planner`、`POST /v1/planner/orchestrate`、`POST /v1/planner/item`）：支持自然语言排期、截止倒排缓冲、约束记忆（不午睡、入睡时间、疲劳降强度）、硬性会议插单自动化解冲突，以及 `+15m` 顺延自动级联重排。
- **模型 API Key 热配置**（`server/llm.mjs`、`GET/POST /v1/llm/config`、`POST /v1/llm/test`）：支持在「我的」界面直接填入 Gemini / DeepSeek / OpenAI / 通义千问或任意 OpenAI 兼容接口的 Key 并测试连通性，密钥仅存于本机 `server/llm.config.json`（已 `.gitignore`）。
- **健康晨报解析与 14 天历史**（`server/morningReport.mjs`、`POST /v1/health/morning-report`、`GET /v1/health/history`）：支持快捷指令跨夜睡眠分期文本/JSON 解析与真实记录存储。
- **秘书团会商与安全护栏**（`server/council.mjs`、`server/v02.mjs`、`skills/rules/`）：含 `hydration`（补水秘书）扩编、停用解雇（`DELETE /v1/roles/:id`）、医疗/减重/投资越界拦截，以及 16 个端到端评估用例（`server/eval.test.mjs` `E01–E16`，共 36 项 Node 测试全部通过）。

### 2. 前端界面与交互（`app/`）
- **Claude 日常手账风视觉系统**（`app/src/theme/tokens.ts`）：暖炭黑（`#1A1918`）与暖米纸（`#FAF8F4`）双色调，搭配赤陶暖橙（`#D97757`）与手写体（`Patrick Hand` / `Hannotate SC` / `HanziPen SC`）。
- **主界面一体化对话**（`app/src/agent/AgentScreen.tsx`、`HomeConversation.tsx`）：移除上滑抽屉与独立睡眠全屏页；所有对话、睡眠恢复建议与卡片回复直接在主界面内联展开。
- **实时悬浮窗 HUD**（`app/src/companion/FloatingJarvis.tsx`、`desktopPiP.ts`）：应用内可拖动贴边胶囊 + 展开态专注计时/一句重排面板 + Chrome/Edge 桌面端 Document PiP 独立置顶小窗；视觉识别诚实标注为预留接口。
- **手绘单线图标与动效组件**：
  - `app/src/components/SketchIcons.tsx`：Beside 风格手绘单线图标库，已应用到 TabBar、首页、今日、秘书团与设置页。
  - `app/src/components/JarvisBot.tsx`：极简小管家形象与表情状态（待机、思考、开心、聆听、出场）。
  - `app/src/components/SpinRevealSplash.tsx`：全自动入场动画第一版。
  - `app/src/components/CouncilCapsule.tsx`：秘书团讨论胶囊装填与封存动效。
  - `app/src/components/DozeShowcase.tsx`：秘书团页面自动轮播功能展台。
  - `app/src/agent/VoiceRecorder.tsx`：语音面板底部多彩像素点阵均衡器（Listening / Thinking / Idle）。

---

## 二、后续重点待优化事项（Next Steps）

### 1. 重点优化：入场动画 1:1 丝滑度与简洁性（高优先级）
- **现状问题**：第一版已实现零点击自动播放骨架，但在丝滑度、节奏衔接、前段小鬼动画质感与后段多图标汇聚到「左黑白风图标 + 右 `Jarvis`」的过渡上，距离原参考仍有明显差距，需要继续逐帧打磨。
- **核心设计参考网址**：
  - **开场小鬼与黑色圆形反色扩散**：https://recent.design/i/q9ctcrf-halloween-ghost-animation
  - **黑色扩散中无缝衔接手绘多图标星群汇聚 & 品牌 Lockup（左黑白图标 + 右文字）**：https://recent.design/i/yow89e1-beside-icon-set
  - **揭示转场参考**：https://recent.design/i/p4h1xki-spin-to-reveal-reward
  - **对话思考时小 Bot 表情与微动作**：https://recent.design/i/f4gsm71-bot-animation-states
  - **语音聆听像素波形动画**：https://recent.design/i/a4hb69f-voice-ui-library
  - **功能展台轮播参考**：https://recent.design/i/iw18rhk-doze-feature-section
- **优化目标**：
  - 对照 `halloween-ghost-animation` 精修前段拱门探眼、小幽灵落位、居中圆点反色扩散的物理曲线与简洁度；
  - 在黑色扩散铺满的空窗期无缝接上 `beside-icon-set` 的高频居中向外扩散图标星群，随后利落收束成 **左侧黑白风图标 + 右侧 `Jarvis` 应用名**。

### 2. 重点优化：助手对话流式输出（输出更慢、内容更丰富）
- **现状问题**：当前对话回复偏短，且流式吐字节奏偏快，缺少像朋友一样从容娓娓道来的陪伴感。
- **优化目标**：
  - **流式输出（Streaming）**：确保首页对话与睡眠/日程回复稳定走 SSE 真流式输出，离线/本地兜底回复也采用逐字/逐句流式呈现。
  - **输出节奏放慢**：调整前端 `FlowText`（`app/src/recovery/ConversationMotion.tsx`）的步进间隔与每次追加字符数，让吐字更舒缓、有呼吸感。
  - **输出内容增多**：调整后端提示词（`server/assistant.mjs`、`server/recovery.mjs`、`server/llm.mjs`）与本地结构化回复模板，放宽字数限制，给出更充实、有温度的细节建议与拆解步骤，不再只回干巴巴的一两句。

### 3. 其他后续规划
- **视觉识别能力接入**：拍照识餐（估算营养与记录饮食）、截屏识日程（目前在「我的」与悬浮窗中预留接口）。
- **原生健康与日历直连**：iOS HealthKit / Android Health Connect 真机打包联调与 `.ics` 日程导出。

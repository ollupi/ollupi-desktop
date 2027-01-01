# CLAUDE.md

## 文档维护

本仓库的开发与发布入口见 [docs/README.md](docs/README.md)。历史需求稿保留当时的设计和版本。桌面端功能变更时，在 `ollupi-docs` 同步更新对应的中英文应用案例与手册。新增或移除可独立查找的主题时，同时更新使用问题索引（`docs/zh/reference/features.md`、`docs/en/reference/features.md`）。

客户端候选事项维护在中英文路线图的 `#client-plans` 章节（`docs/zh/roadmap.md`、`docs/en/roadmap.md`）。文档写法见 `ollupi-docs/CLAUDE.md`。

## 设计

界面的设计准则在 `packages/ui/DESIGN.md`。改界面、加组件前先看它，token 只用 `packages/ui/src/theme.css` 里定义的。

### UI 视觉硬性约束（锁定风格，禁止漂移）
- **锁定风格**：**氛围感点阵极简（Atmospheric Stipple Minimalism / Zero-Chrome）**，详见 `packages/ui/DESIGN.md` 第 4 节。任何 AI 不得擅自改换其他 UI 风格。
- **容器与圆角**：对话结果卡用 `rounded-[26px]`，管理与输入容器（`management-card`、`Composer`、`ActionCard`）统一用 `rounded-3xl`（`16px`），**去掉边框与分割线**，靠底色差与留白分区。
- **胶囊与 Zero-Chrome**：全局 `Button`、短提问气泡、提示建议统一用 `rounded-full` 胶囊形态；卡片与代码块平时不放常驻标题栏/工具栏，复制与删除等次要操作仅在悬停或聚焦时浮现。
- **信息层级（Hero-First）**：核心结论或关键数字用大字号（`34–48px` `tabular-nums`）置顶，辅助说明压成 1 行短句，推理与明细默认折叠。

---
name: ollupi-ui-polish
description: 精修 Ollupi Desktop 或 iPhone 界面，检查内容、间距、状态层次与交互，制作同场景改前改后对比。用于 Ollupi 的 UI 评审、去模板感、界面实现和视觉回归。
---

# Ollupi 界面精修

先确认用户要评审、原型还是改代码。评审只给证据和建议。实现时先留基线，再改产品组件。跨仓库先看各自的 Git 状态，保留已有修改。

## 从用户回来时看到的第一屏开始

- 看一眼能否回答「做完了什么、还在做什么、什么需要我决定」。确定本次要缩短的查找步骤，挑一个能暴露问题的真实任务。截图用可重复的脱敏样本，线上只展示实际数据。
- 桌面端先读 `apps/desktop/PRODUCT.md` 和 `packages/ui/DESIGN.md` 对应章节，核对 `packages/ui/src/theme.css` 与实际组件。iPhone 核对 `Ollupi/Ollupi/DesignSystem.swift`，使用系统字号和图标。
- 测量同列起点、行高、内边距与前后状态的位置变化。桌面优先用 4px 基数和已有组件。检查文字放大、长文件名、中英混排、键盘焦点、悬停和减少动态效果。
- 保留工作区颜色和小狼。赭色只提示需要用户，失败用 danger，普通完成无需徽章。先用留白、字号和对齐分组。动作文案写出对象和范围，技术细节可展开核对。
- **锁定风格（Atmospheric Stipple Minimalism）**：严格保持 Zero-Chrome 与大圆角无边框质感——对话卡 `rounded-[26px]`、管理/输入容器 `rounded-3xl`、全局按钮与提示胶囊 `rounded-full`、核心结论 Hero-First 大字置顶、次要操作悬停显形；不得改回 `1px` 边框或方角按钮。

## 场景与约束

| 场景 | 实测项 |
|---|---|
| 审批 | 对照冻结的操作和目标，区分创建、修改、完全访问。检查长路径、空文件、未知工具、完整参数和规则。确认授权范围不被扩大，Enter 不会默认批准完全访问。仅用模拟回调测批准。 |
| 时间线 | 已写入的结果优先。检查 0、1、4 个文件、同名不同目录、只有工具结果、运行、失败、打断。检查展开、收起、文件打开范围和媒体预览。 |
| 侧栏 | 检查待审批、待回答、执行中、失败、未读和长标题。折叠仍有计数。重命名、悬停、键盘聚焦时检查下一行是否移动。 |
| 其他页面 | 按任务改样本，至少覆盖最常见状态和一个边界状态。补查空状态、断线和恢复是否影响用户决策。 |

## 桌面组件截图

在已安装依赖的 ollupi-desktop 根目录使用 Node 和本机 Chrome。把 SKILL 指向本文件所在目录，OUT 指向本次新建的持久输出目录。脚本从项目读取 Vite 与 playwright-core，临时在内存中替换预览入口，保持正文组件不变。仅在本地提供页面，使用合成数据。默认组合为暮色主题、860×560 中文浅色和英文深色、1280×850 中文深色和英文浅色。

```sh
node "$SKILL/scripts/capture.mjs" "$PWD" "$OUT" before
# 完成目标页面的修改后，保持样本和窗口不变
node "$SKILL/scripts/capture.mjs" "$PWD" "$OUT" after
node "$SKILL/scripts/compare.mjs" "$PWD" "$OUT"
```

- [场景](scripts/scenes.tsx)直接加载 ApprovalCard、TimelineView、ThreadGroup。[采集](scripts/capture.mjs)检查横向溢出，after 额外检查长文件名、回车和取消、文件和过程展开、行高与分组。换页面时先在临时副本适配样本、选择器和断言，再采集两版。基线缺失时可在隔离的旧版本工作树采集，说明与当前修改前的差异。
- [对比](scripts/compare.mjs)输出离线 index.html 和三张并排 PNG。打开图片复核，结合两份 metrics.json 判断变化。区分组件预览、应用实跑和原型，切勿把其中之一称作另一种。对需要验证的页面级交互另做应用检查。
- 桌面运行 `pnpm typecheck`、`pnpm test`，必要时 `pnpm build`。iOS 在 ollupi-ios 运行 `bash Ollupi/verify-ios.sh` 与 `bash Tests/run.sh`，后者需要同级引擎仓库。用可用的模拟器或设备验证布局，缺少运行时则标注未验收部分。
- 更新涉及的设计准则和中英文手册。交付时给出并排图、验证结果、仍需核对的状态，以及仅对该样本成立的尺寸变化。

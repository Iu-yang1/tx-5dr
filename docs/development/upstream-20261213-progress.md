# 上游集成阶段记录（PR #91）

目标：合入 boybook/tx-5dr @ 0f9622e97f9d8ff6985fd575f017e2b4792fc976，保留 fork 的六模式、远控和硬件控制能力。此分支是 draft，不能视为验收版本。

## 已实施源码修改

- React 19 / HeroUI v3 / Tailwind 4 / Yarn 4.18.1 依赖更新及锁文件再生成。
- 主电台控制、日志表格、瀑布、地球仪、CW/JTTY 布局及部分专有控件迁移。
- 上游设置导航及统一草稿；保留 N1MM、原生四模式偏好和 Public Tunnel 配置。
- 共享运行时 staging、原生依赖闭包、MFSK worker 发现与双内核加载检查。
- TX fault、虚拟频率观察、CW tune 的前期集成；保留 fork 未确认 CAT 写入后的恢复语义。
- FT8RS 接收两档：Hybrid/depth 3、WSJT-X/depth 1；FT8/FT4/Q65/MSK144/WSPR/JTTY 的发射仍使用 MFSK。
- 标准频率表和服务端默认预设均已包含 1296174000 Hz FT8 USB。
- zh/en/ja radio locale 合并，双方同时修改的值暂保留当前分支。

## 本轮专项收敛

- CWQSOLogCard、PluginSettingField、AudioDeviceSettings 迁移到 HeroUI v3，保留 fork 字段及操作语义。
- 经源码引用审计删除 SystemSettings 和 SelectedPluginOperatorSettingsPanel，保留仍供 DiagnosticsSettings 使用的 HelpImproveSettings；清理旧 toast 导入。
- Docker 与 Tauri/Linux/Android 使用共享 staging；保留独立 MFSK worker 和 FT8RS 加载检查，Supervisor 对可选 FT8RS 加载失败允许 MFSK 降级运行。
- RadioBridge 串行化断线及恢复，并统一解码历史清空边界；未确认 PTT 释放时保持不确定状态。CW tune 清理已经外部释放的过期租约。
- 调度测试覆盖 FT8RS 两档和时隙内接收后端固定，MFSK 发射路径不变。
- 第一轮类型检查发现桌面更新器及 Web 迁移残留；后续提交 6307df8、6dbec87、8be9bfd 根据实际日志修正。保留 fork 更新源和签名要求，合入系统版本与安装包类型匹配。

## 专项验证证据

- 49069307937：源码引用与脚本语法审计通过。
- 49069598231：Yarn immutable 安装（含原生构建脚本的独立 job 亦通过）、contracts/core 构建、14 项 FT8RS 契约、10 项调度和 11 项打包 fixture 均通过。Web 类型检查与 desktop-supervisor 构建失败；该轮 Radio/Supervisor 动态回归因此跳过。
- 第二轮审计分支 audit/upstream-typecheck-20261213-r2 已创建，基线为 8be9bfd，新增 updateFeed 回归；尚无最终结果。
- 本地无法解析 github.com；未执行本地完整构建、实机 PTT/RF、跨平台产物验证或 aislop 审查。
- 保留 Draft PR #91；不发布、不合并 main。完整 CI 与发布验收须依据实际成功结果，不以源码修改替代。

## PR #91 Windows 测试候选

- 第二轮专项 CI 49070058943：类型与构建检查通过；动态回归 97/100，三个失败均为 TuneToneController。
- 修复 CW 打开时取消的竞态（在实际键控前核对当前租约阶段）；音频 PTT 未确认释放保持稳定错误契约，底层错误记日志；模拟音频停止会结束当前播放 Promise，后续调谐使用新 Promise。保留物理 TX 清理 fence。
- PR #91 集成分支的候选包装仅构建 Windows x64 NSIS 安装程序并上传 Actions artifact；不生成便携 ZIP、macOS/Linux/Android/Docker 发行物，不发布 Release。常规发行默认矩阵不变。
- 修复尚需在新 HEAD 上重新验证；不声明完整验收或实机验证通过。

## 49070550741 失败收敛

- 锁文件与上游审计、41 项打包策略测试通过。Supervisor 115/118：macOS、deb/rpm 三项 fixture 漏写实际发布清单具备的 desktop_runtime: tauri；补齐标识并按安装类型限制每个下载选项的自动更新资格，不放宽旧 Electron 或签名验证。
- aislop 报告 Python lambda 赋值及 GeoJSON 类型依赖问题，已修正 lambda 并声明现有锁文件中的 @types/geojson；剩余质量警告仍需逐项审计。详细输出开启，质量门禁仍返回真实结果。
- P0 原生隔离任务因 ONNX 可选 GPU 下载连接超时，采用其他 CPU CI 已使用的 ONNXRUNTIME_NODE_INSTALL=skip 及统一 Node/Yarn 安装入口。
- 仅 PR #91 的 Windows 实机测试 artifact 可以在质量审查失败但锁文件、上游审计及 staged-runtime 全通过时生成；质量检查仍失败，不改变正式发行及合并的验收要求。
- 本轮改动未验证，不发布 Release 或合并 main。

## 最终发布前复核（5d061f6 基线）

- 用户实机确认基本功能与解码切换正常；Windows x64 安装包、aislop、六模式、原生隔离、CAT、专项回归、原生预设七项 CI 通过；完整动态与正式发行验收仍有两项相同测试失败（Core 246/247、Web 1490/1491）。
- Core 测试在 SlotScheduler 构造签名增加 now 后错将接收器回调传给时间参数，且仍使用已废弃的 wsjtx-lib 接收标识；修正参数位置及 mfsk-native 标识，保持 N49 和时隙内固定断言，并验证 timestamp 数值类型。Web 依赖展示同步实际锁定的 wsjtx-lib 2.2.0，不擅自替换已验收内核。
- 上游 0f9622e9 为 HEAD 祖先（behind 0）；66 个原始冲突路径中 48 个与双方原始 blob 不同、4 个与上游相同（含删除）、14 个仍同 fork。补齐 Tauri 安装类型传递、夜间版签名版本规范化及停机前签名预检，同时保留 fork 事务锁、公钥检查、payload 比对、loopback timeout；发布清单同步实际 Tauri 最低系统版本，恢复上游发射 hold 测试。
- 尚未完成全部 66 路径的语义审核及正式跨平台验收；未提高 macOS 最低版本或修改 fork 发布策略。待新 HEAD CI 结果确认，不提前合并、打 tag 或发布。

- 后续打包复核：fork runtime-dependency-closure 已逐项 dereference SONAME 链接；新增实际闭包 fixture，补齐 RPM Obsoletes 旧 Electron 包兼容项、正式发布重试与动态 Windows-only/full 矩阵一致性断言，启用已合入但遗漏的四项跨平台打包单元测试。macOS 14 与 Debian 12 glibc 2.36 的真实发行包兼容策略尚未核验，不以 Windows 验收替代。

## v1.0.12 发行准备

- 已核验 ab53e06 的 9 个有效 PR CI 全部通过；用户确认 Windows 基本功能和解码切换正常，并明确授权最终 UI 优化后合并、发布 v1.0.12。
- f00a3c3：统一 JTTY、原生解码设置及 MFSK 工作台 UI，保留数据与发射逻辑；最终 UI 还需新 CI 验证。
- 仅同步 Host 1.0.12，保持 SDK 2.8.0；一次性 main push 工作流创建不可移动的 v1.0.12 tag，并显式 dispatch 原有正式发行协调器。保留全部正式验证/产品构建/发布门禁。

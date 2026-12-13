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

## 尚未达到 CI 启动条件

- 尚有旧 HeroUI API 的专有组件与测试（CWQSOLogCard、PluginSettingField、AudioDeviceSettings、旧设置页及其引用等）。需要逐项确认迁移或安全移除不再使用的旧入口；不能靠整体覆盖丢弃 fork 功能。
- 共享打包尚需完成 Dockerfile、supervisor/Tauri 生命周期兼容核对，以及 fixture 和各平台完整依赖闭包核对。
- TX fault/PTT、虚拟频率历史、Morse/TX meter、AGC/空闲内存以及公告页面还缺最终源代码回归审计与动态验收。不能根据源码存在认定已通过。
- FT8RS 与 MFSK 的时隙切换、双阶段/三阶段结果归并、重试及回收测试已有代码，尚未执行；需实际 native 加载、接收基准、TX 路径隔离和其他四模式回归。
- 本地环境无法解析 github.com，不能克隆仓库运行本地构建。依赖锁文件通过辅助 workflow 49067526284 成功生成；辅助分支意外触发的 focused workflow 49067526267 在安装阶段失败（当时尚未导入生成锁文件），不是最终验收。集成提交使用 [skip ci]。
- 不创建 release/tag，不合并 main。按用户要求全部 P0-P2 源码收敛后再启动统一 CI（包含 aislop 审查）。

# 极录 0.3.1 开发说明

Android 负责设备与系统能力，离线 WebView 承载编辑和工作台。使用单 Activity、依赖注入、仓储和适配器。各模块仍在同一 Android 工程内。

| 层次 | 文件位置 | 职责 |
|---|---|---|
| 入口 | app/src/main/java/top/guailper/jl/MainActivity.java | 创建依赖，转发生命周期、返回和文件选择结果 |
| 平台适配 | platform/LocalWebView、DocumentPicker、AppBridge | 限制本地资源、系统选择器、JavaScript 消息接口 |
| 本地和网络 | data/NotebookStore、TokenVault、GitHubClient | SQLite 记录、Keystore 令牌、受限 GitHub HTTP 接口 |
| 应用数据 | app/src/main/assets/data/library.js、profile.js、github.js | 文档仓储、兼容性检查、资料同步和 Git 提交 |
| 领域逻辑 | assets/core.js、domain/fields.js、domain/search.js | Markdown 保真写回、YAML 字段更新、检索与排序 |
| 页面 | assets/ui/workspace.js、editor.js、metadata.js、draft-actions.js | 统一首页、编辑器、标签和分类、草稿操作 |
| 独立操作 | assets/ui/profile.js、publish.js、settings.js、shell.js | 公开资料、发布状态、仓库设置和公共弹窗 |

## 状态与升级

源码仓库与分支共同确定文档空间。SQLite 保存文章快照、资料及搜索历史。索引目录和连接偏好仍使用 localStorage。升级会按文档复制并读取比对旧数据，保留旧版存储副本并标记迁移状态。删除已迁移草稿后不会重新导入。删除是应用层逻辑操作，不承诺安全擦除备份、旧副本或共用附件。

文章和资料分别暂存，发布前比较远端 SHA。两条发布路径共用 Git 树和非强制分支更新逻辑。编辑已提交文章时保留原路径，放弃修改恢复缓存版本。草稿删除通过独立确认框执行，不调用 GitHub 写接口。待核对的提交禁用删除，先核对分支结果。

## 验证

1. JDK 21 下运行 ./build.ps1，检查 Lint、签名和 APK 内资源。
2. 运行 node tests/smoke.cjs，传入本地文章目录可追加旧文只读回归。浏览器测试使用模拟的 GitHub API 和存储适配器。测试中的删除只作用于临时浏览器上下文。
3. 在模拟器覆盖安装，验证 V0.2 草稿、首页全文命中、键盘、文件和系统返回。正式接入前用独立测试分支核对发布与构建。
4. 扩展主题时先增加配置识别及字段映射测试，不能直接将未知主题配置当作 guailper 写入。

## 当前边界

索引在本机内存中构建，适合个人博客规模。单个 SQLite 文档序列化后限制 1.7 MB，图片单独保存。资料适配当前 guailper 主题，标题等字段需符合现有 YAML 结构。资料预览未运行完整 Hexo 构建。发布需前台联网，站点生效需要手动核对。

## V0.4 阅读与站点切换

公开模式在 data/public-feed.js 校验并规范化首页地址，按文章单独写入 SQLite。索引更新时先写入新文章，成功后替换索引，最后回收旧记录。Java PublicIndex 单独处理匿名 HTTPS 下载，源码仓库请求仍由 GitHubClient 处理。ui/reader.js 为独立全屏阅读视图，复用本地编辑器的 Markdown 渲染内核，HTML 只允许显示必要元素。分类使用蓝紫色，标签使用青绿色，编辑、筛选和阅读场景均不自动添加井号。

<h1 align="center">极录 · ExtreamRecord</h1>
<p align="center"><strong>简体中文</strong> · <a href="./README.en.md">English</a></p>

极录是一款面向 Hexo 博客的 Android 阅读与写作应用。无需登录即可同步公开文章、离线搜索和阅读。连接 GitHub 源码仓库后，还能在手机上用 Markdown 写作、修改旧文并提交发布。

<p align="center">
  <img src="./docs/images/home.png" width="30%" alt="首页与全文搜索">
  <img src="./docs/images/reader.png" width="30%" alt="文章阅读与目录">
  <img src="./docs/images/settings.png" width="30%" alt="博客网址与同步设置">
</p>

## 技术栈

| 模块 | 技术 |
| --- | --- |
| Android 客户端 | Java 17、Android SDK、WebView |
| 写作与阅读 | JavaScript、Vditor 即时渲染、Lute、DOMPurify |
| 本地存储 | SQLite、Android Keystore |
| 同步与发布 | GitHub REST API、Hexo、GitHub Actions（可选） |

## 使用教程

1. **安装**　用 Android Studio 打开项目根目录，选择 JDK 21 作为 Gradle JDK。同步完成后，选择 Android 8.0 或更高版本的设备或模拟器，点击 **Run**。
2. **阅读公开博客**　进入「设置 → 公开文章」，填写 HTTPS 博客首页地址，如 `https://example.org/blog/`，点击「保存并同步」。站点需提供对应的 `search.xml`。点击文章进入阅读页，用「Aa」调整排版。
3. **连接自己的博客**　进入「设置 → Hexo 源码」，填写 GitHub 仓库名（`owner/repo`）和分支，添加仅授权该仓库的令牌。仓库需包含 `_config.yml` 和 `source/_posts/`。发布需要 Contents 读写权限，查看构建需要 Actions 只读权限。
4. **写作与发布**　点击「＋ 写作」或已有文章的「编辑」，设置分类和标签，写完后预览。点击「发布」核对差异并确认提交。已配置自动部署的仓库会在提交后触发构建。

> 草稿按站点、仓库和分支分别保存。建议先连接目标仓库再开始写作。

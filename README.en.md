<h1 align="center">ExtreamRecord · 极录</h1>
<p align="center"><a href="./README.md">简体中文</a> · <strong>English</strong></p>

ExtreamRecord is an Android reader and Markdown editor for Hexo blogs. Sync public posts without signing in, then search and read them offline. Connect your GitHub source repository to write, edit, and publish posts from your phone.

<p align="center">
  <img src="./docs/images/home.png" width="30%" alt="Home and full-text search">
  <img src="./docs/images/reader.png" width="30%" alt="Article reader and table of contents">
  <img src="./docs/images/settings.png" width="30%" alt="Blog URL and sync settings">
</p>

## Tech stack

| Component | Technologies |
| --- | --- |
| Android client | Java 17, Android SDK, WebView |
| Writing and reading | JavaScript, Vditor instant rendering, Lute, DOMPurify |
| Local storage | SQLite, Android Keystore |
| Sync and publishing | GitHub REST API, Hexo, optional GitHub Actions |

## Getting started

The app interface is in Chinese. The steps below include the labels you’ll see on screen.

1. **Install.** Open the project root in Android Studio and set the Gradle JDK to JDK 21. After Gradle syncs, select a device or emulator running Android 8.0 or later and click **Run**.
2. **Read a public blog.** Go to **设置 → 公开文章** (Settings → Public posts). Enter the HTTPS homepage URL, such as `https://example.org/blog/`, and tap **保存并同步** (Save and sync). The blog must serve `search.xml` under that URL. Open a post and tap **Aa** to adjust the typography.
3. **Connect your blog.** Go to **设置 → Hexo 源码** (Settings → Hexo source). Enter the GitHub repository (`owner/repo`) and branch, then add a token scoped to that repository. It must contain `_config.yml` and `source/_posts/`. Publishing requires read and write access to Contents. Checking builds requires read access to Actions.
4. **Write and publish.** Tap **＋ 写作** (Write) or **编辑** (Edit) on an existing post. Choose categories and tags, then preview your draft. Tap **发布** (Publish), review the changes, and confirm the commit. If automatic deployment is configured, the commit triggers a build.

> Drafts are stored separately for each site, repository, and branch. Connect the target repository before you start writing.

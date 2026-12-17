package top.guailper.jl.platform;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.Toast;
import java.io.FileOutputStream;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;
import top.guailper.jl.data.GitHubClient;
import top.guailper.jl.data.NotebookStore;
import top.guailper.jl.data.TokenVault;

public final class AppBridge {

  private final Activity host;
  private final WebView web;
  private final DocumentPicker picker;
  private final TokenVault vault;
  private final GitHubClient git;
  private final NotebookStore db;
  private final ExecutorService queue;
  private volatile boolean closed;

  public AppBridge(
      Activity host,
      WebView web,
      DocumentPicker picker,
      ExecutorService queue,
      TokenVault vault,
      GitHubClient git,
      NotebookStore db) {
    this.host = host;
    this.web = web;
    this.picker = picker;
    this.queue = queue;
    this.vault = vault;
    this.git = git;
    this.db = db;
  }

  public void close() {
    closed = true;
    queue.shutdownNow();
    db.close();
  }

  @JavascriptInterface
  public void exportMarkdown(String text) {
    picker.exportMarkdown(text);
  }

  @JavascriptInterface
  public String fetch(String key) {
    return db.fetch(key);
  }

  @JavascriptInterface
  public boolean put(String key, String value) {
    return db.put(key, value);
  }

  @JavascriptInterface
  public String keys(String prefix) {
    return db.keys(prefix);
  }

  @JavascriptInterface
  public void remove(String key) {
    db.remove(key);
  }

  private String b64(byte[] data) {
    return Base64.encodeToString(data, Base64.NO_WRAP);
  }

  @JavascriptInterface
  public boolean connected() {
    return vault.connected();
  }

  @JavascriptInterface
  public void credential() {
    host.runOnUiThread(
        () -> {
          EditText input = new EditText(host);
          input.setInputType(129);
          input.setHint("github_pat_…");
          new AlertDialog.Builder(host)
              .setTitle("GitHub 细粒度令牌")
              .setView(input)
              .setPositiveButton(
                  "保存",
                  (d, w) -> {
                    try {
                      String t = input.getText().toString().trim();
                      vault.save(t);
                      web.evaluateJavascript("showCredential()", null);
                    } catch (Exception e) {
                      Toast.makeText(host, "令牌保存失败", Toast.LENGTH_SHORT).show();
                    }
                  })
              .setNeutralButton(
                  "清除",
                  (d, w) -> {
                    vault.clear();
                    web.evaluateJavascript("showCredential()", null);
                  })
              .setNegativeButton("取消", null)
              .show();
        });
  }

  @JavascriptInterface
  public void browse(String url) {
    if (url.startsWith("https://") || url.startsWith("mailto:"))
      host.runOnUiThread(
          () -> {
            try {
              host.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception ignored) {
            }
          });
  }

  @JavascriptInterface
  public boolean saveImage(String name, String data) {
    if (!name.matches("[a-f0-9]{64}\\.(jpg|png)") || data.length() > 6500000) return false;
    try (FileOutputStream out = host.openFileOutput(name, Context.MODE_PRIVATE)) {
      out.write(Base64.decode(data, 0));
      return true;
    } catch (Exception e) {
      return false;
    }
  }

  @JavascriptInterface
  public String image(String name) {
    if (name.matches("[a-f0-9]{64}\\.(jpg|png)"))
      try {
        return b64(GitHubClient.read(host.openFileInput(name)));
      } catch (Exception ignored) {
      }
    return "";
  }

  @JavascriptInterface
  public void request(int id, String repo, String path, String body) {
    queue.execute(
        () -> {
          String response;
          try {
            response = git.api(repo, path, body);
          } catch (Exception e) {
            response =
                "{\"error\":"
                    + JSONObject.quote(e.getMessage() == null ? "网络错误" : e.getMessage())
                    + "}";
          }
          String script =
              "receive(" + id + "," + JSONObject.quote(b64(response.getBytes(UTF_8))) + ")";
          if (!closed)
            host.runOnUiThread(
                () -> {
                  if (!closed) web.evaluateJavascript(script, null);
                });
        });
  }
}

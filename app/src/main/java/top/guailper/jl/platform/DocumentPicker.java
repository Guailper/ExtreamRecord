package top.guailper.jl.platform;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;

public final class DocumentPicker {

  private final Activity host;
  private final ExecutorService queue;
  private ValueCallback<Uri[]> chooser;
  private String exportText;

  public DocumentPicker(Activity host, ExecutorService queue) {
    this.host = host;
    this.queue = queue;
  }

  public void attach(WebView web) {
    web.setWebChromeClient(
        new WebChromeClient() {
          @Override
          public boolean onShowFileChooser(
              WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = cb;
            try {
              host.startActivityForResult(
                  new Intent(Intent.ACTION_OPEN_DOCUMENT)
                      .addCategory(Intent.CATEGORY_OPENABLE)
                      .setType("image/*"),
                  7);
            } catch (Exception e) {
              chooser = null;
              cb.onReceiveValue(null);
            }
            return true;
          }
        });
  }

  public void result(int request, int result, Intent data) {
    if (request == 8) {
      String text = exportText;
      exportText = null;
      if (text != null && result == Activity.RESULT_OK && data != null && data.getData() != null) {
        Uri uri = data.getData();
        queue.execute(
            () -> {
              try (OutputStream out = host.getContentResolver().openOutputStream(uri)) {
                out.write(text.getBytes(UTF_8));
                notifyExport("Markdown 已导出");
              } catch (Exception e) {
                notifyExport("导出失败，原草稿仍在本机");
              }
            });
      }
    }
    if (request == 7 && chooser != null) {
      Uri uri = data == null ? null : data.getData();
      chooser.onReceiveValue(
          result == Activity.RESULT_OK && uri != null && "content".equals(uri.getScheme())
              ? new Uri[] {uri}
              : null);
      chooser = null;
    }
  }

  void notifyExport(String message) {
    host.runOnUiThread(() -> Toast.makeText(host, message, Toast.LENGTH_SHORT).show());
  }

  public void exportMarkdown(String text) {
    host.runOnUiThread(
        () -> {
          exportText = text;
          try {
            host.startActivityForResult(
                new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/markdown")
                    .putExtra(Intent.EXTRA_TITLE, "article.md"),
                8);
          } catch (Exception e) {
            exportText = null;
            notifyExport("未找到文件选择器");
          }
        });
  }
}

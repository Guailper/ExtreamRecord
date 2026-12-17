package top.guailper.jl;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import top.guailper.jl.data.GitHubClient;
import top.guailper.jl.data.NotebookStore;
import top.guailper.jl.data.TokenVault;
import top.guailper.jl.platform.AppBridge;
import top.guailper.jl.platform.DocumentPicker;
import top.guailper.jl.platform.LocalWebView;

public final class MainActivity extends Activity {
  private WebView web;
  private DocumentPicker picker;
  private AppBridge bridge;

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    ExecutorService queue = Executors.newSingleThreadExecutor();
    TokenVault vault = new TokenVault(this);
    web = LocalWebView.create(this);
    picker = new DocumentPicker(this, queue);
    picker.attach(web);
    bridge =
        new AppBridge(
            this, web, picker, queue, vault, new GitHubClient(vault), new NotebookStore(this));
    LocalWebView.start(web, bridge);
    if (android.os.Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher()
          .registerOnBackInvokedCallback(
              android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::routeBack);
    }
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    picker.result(request, result, data);
  }

  @Override
  public void onBackPressed() {
    routeBack();
  }

  private void routeBack() {
    web.evaluateJavascript(
        "window.goBack ? goBack() : false",
        v -> {
          if ("false".equals(v)) finish();
        });
  }

  @Override
  protected void onPause() {
    web.evaluateJavascript("window.flushDraft && flushDraft()", null);
    super.onPause();
  }

  @Override
  protected void onDestroy() {
    bridge.close();
    web.destroy();
    super.onDestroy();
  }
}

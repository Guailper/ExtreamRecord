package top.guailper.jl.platform;

import android.app.Activity;
import android.net.Uri;
import android.view.WindowInsets;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URLConnection;

public final class LocalWebView {
  static final String ORIGIN = "https://appassets.androidplatform.net";

  public static WebView create(Activity host) {
    WebView web = new WebView(host);
    web.setBackgroundColor(0xfffaf9f5);
    host.getWindow().getDecorView().setSystemUiVisibility(0x2010);
    FrameLayout container = new FrameLayout(host);
    container.setBackgroundColor(0xfffaf9f5);
    container.addView(web);
    if (android.os.Build.VERSION.SDK_INT >= 35) {
      container.setOnApplyWindowInsetsListener(
          (v, w) -> {
            android.graphics.Insets i =
                w.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.ime()
                        | WindowInsets.Type.displayCutout());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
          });
    }
    host.setContentView(container);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            return true;
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath();
            if (u.toString().startsWith(ORIGIN + "/") && path != null && !path.contains("..")) {
              try {
                String p = path.substring(1);
                if (p.equals("feeds/site") || p.equals("feeds/mirror") || p.equals("feeds/image"))
                  return top.guailper.jl.data.PublicIndex.get(p, u.getQueryParameter("url"));
                if (p.matches("img/jl/[a-f0-9]{64}\\.(jpg|png)"))
                  return new WebResourceResponse(
                      p.endsWith(".png") ? "image/png" : "image/jpeg",
                      null,
                      host.openFileInput(p.substring(7)));
                String type =
                    p.endsWith(".js")
                        ? "application/javascript"
                        : p.endsWith(".css")
                            ? "text/css"
                            : p.endsWith(".html")
                                ? "text/html"
                                : URLConnection.guessContentTypeFromName(p);
                return new WebResourceResponse(type, "UTF-8", host.getAssets().open(p));
              } catch (IOException ignored) {
              }
            }
            return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Missing",
                java.util.Collections.emptyMap(),
                new ByteArrayInputStream(new byte[0]));
          }
        });

    return web;
  }

  public static void start(WebView web, AppBridge bridge) {
    web.addJavascriptInterface(bridge, "JL");
    web.loadUrl(ORIGIN + "/index.html");
  }
}

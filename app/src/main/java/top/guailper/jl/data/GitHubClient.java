package top.guailper.jl.data;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

public final class GitHubClient {

  private final TokenVault vault;

  public GitHubClient(TokenVault vault) {
    this.vault = vault;
  }

  public static byte[] read(InputStream stream) throws IOException {
    try (InputStream in = stream;
        ByteArrayOutputStream b = new ByteArrayOutputStream()) {
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) != -1) {
        if (b.size() + n > 12000000) throw new IOException("响应过大");
        b.write(buf, 0, n);
      }
      return b.toByteArray();
    }
  }

  public String api(String repo, String path, String body) throws Exception {
    if (!repo.matches("[\\w.-]+/[\\w.-]+") || repo.contains("..") || path.contains(".."))
      throw new IOException("仓库名错误");
    String method = "GET";
    if (path.matches("git/(trees|blobs|commits)")) method = "POST";
    else if (path.matches("git/refs/heads/[\\w./-]+")) {
      method = "PATCH";
      if (new JSONObject(body).optBoolean("force", true)) throw new IOException("禁止强推");
    } else if (!path.matches(
        "git/(ref/heads/[\\w./-]+|trees/[a-f0-9]{40}\\?recursive=1|blobs/[a-f0-9]{40})|actions/runs\\?head_sha=[a-f0-9]{40}"))
      throw new IOException("路径错误");
    HttpURLConnection h =
        (HttpURLConnection)
            new URL("https://api.github.com/repos/" + repo + "/" + path).openConnection();
    try {
      h.setInstanceFollowRedirects(false);
      h.setConnectTimeout(15000);
      h.setReadTimeout(30000);
      h.setRequestProperty("Authorization", "Bearer " + vault.token());
      h.setRequestProperty("Accept", "application/vnd.github+json");
      h.setRequestProperty("User-Agent", "JL-Android");
      if (!method.equals("GET")) {
        h.setDoOutput(true);
        h.setRequestMethod(method);
        h.setRequestProperty("Content-Type", "application/json");
        try (OutputStream out = h.getOutputStream()) {
          out.write(body.getBytes(UTF_8));
        }
      }
      int status = h.getResponseCode();
      if (status < 200 || status >= 300)
        throw new IOException(
            "GitHub "
                + status
                + " · "
                + (status == 409 || status == 422 ? "分支已变化或参数无效，请重新同步" : "请检查网络、仓库、分支和令牌权限"));
      return new String(read(h.getInputStream()), UTF_8);
    } finally {
      h.disconnect();
    }
  }
}

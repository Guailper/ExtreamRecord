package top.guailper.jl.data;

import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.util.Collections;

/** Separate anonymous HTTPS client. No API token, cookies or following redirects. */
public final class PublicIndex {
  public static WebResourceResponse get(String route, String input) {
    boolean image = route.equals("feeds/image");
    HttpURLConnection connection = null;
    try {
      if (input == null) throw new IOException("Missing URL");
      URL url = new URL(input);
      if (!url.getProtocol().equals("https")
          || url.getUserInfo() != null
          || url.getHost().isEmpty()
          || (url.getPort() != -1 && url.getPort() != 443)) throw new IOException("Invalid origin");
      if (route.equals("feeds/mirror")) {
        if (!input.equals("https://blog.guailper.top/")) throw new IOException("No mirror");
        url =
            new URL(
                "https://raw.githubusercontent.com/Guailper/guailper.github.io/master/search.xml");
      } else if (!image) url = new URL(url, "search.xml");
      for (InetAddress addr : InetAddress.getAllByName(url.getHost())) {
        if (addr.isAnyLocalAddress()
            || addr.isLoopbackAddress()
            || addr.isSiteLocalAddress()
            || addr.isMulticastAddress()
            || addr.isLinkLocalAddress()
            || (addr.getAddress().length == 16 && (addr.getAddress()[0] & 254) == 252))
          throw new IOException("Private address");
      }
      connection = (HttpURLConnection) url.openConnection();
      connection.setConnectTimeout(8000);
      connection.setReadTimeout(15000);
      connection.setInstanceFollowRedirects(false);
      int code = connection.getResponseCode();
      if (code != 200) throw new IOException("HTTP " + code);
      String type = image ? connection.getContentType() : "application/xml";
      if (image && (type == null || !type.matches("image/(png|jpeg|webp|gif|avif)")))
        throw new IOException("Image format");
      byte[] bytes = GitHubClient.read(connection.getInputStream());
      return new WebResourceResponse(
          type,
          image ? null : "UTF-8",
          200,
          "OK",
          Collections.singletonMap("X-Content-Type-Options", "nosniff"),
          new ByteArrayInputStream(bytes));
    } catch (IOException e) {
      String msg =
          e.getMessage() != null && e.getMessage().startsWith("HTTP ")
              ? e.getMessage()
              : e.getClass().getSimpleName();
      return new WebResourceResponse(
          "text/plain",
          "UTF-8",
          502,
          "Unavailable",
          Collections.emptyMap(),
          new ByteArrayInputStream(msg.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
    } finally {
      if (connection != null) connection.disconnect();
    }
  }
}

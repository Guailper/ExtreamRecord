package top.guailper.jl.data;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public final class TokenVault {

  private final SharedPreferences prefs;

  public TokenVault(Context context) {
    prefs = context.getSharedPreferences("vault", Context.MODE_PRIVATE);
  }

  public boolean connected() {
    return prefs.contains("token");
  }

  public void clear() {
    prefs.edit().clear().apply();
  }

  public void save(String t) throws Exception {
    if (!t.matches("[A-Za-z0-9_]{12,300}")) throw new Exception();
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.ENCRYPT_MODE, key());
    prefs
        .edit()
        .putString("token", b64(c.getIV()) + ":" + b64(c.doFinal(t.getBytes(UTF_8))))
        .apply();
  }

  SecretKey key() throws Exception {
    KeyStore store = KeyStore.getInstance("AndroidKeyStore");
    store.load(null);
    if (store.containsAlias("jl")) return (SecretKey) store.getKey("jl", null);
    KeyGenerator gen = KeyGenerator.getInstance("AES", "AndroidKeyStore");
    gen.init(
        new KeyGenParameterSpec.Builder(
                "jl", KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
    return gen.generateKey();
  }

  String b64(byte[] a) {
    return Base64.encodeToString(a, Base64.NO_WRAP);
  }

  public String token() throws Exception {
    String[] pair = prefs.getString("token", "").split(":");
    if (pair.length != 2) throw new IOException("请先在设置中添加令牌");
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(pair[0], 0)));
    return new String(c.doFinal(Base64.decode(pair[1], 0)), UTF_8);
  }
}

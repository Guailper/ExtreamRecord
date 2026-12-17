package top.guailper.jl.data;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;

/** App-private, versioned document store. Keys are scoped by repository and branch. */
public final class NotebookStore extends SQLiteOpenHelper {
  public NotebookStore(Context context) {
    super(context, "jl.db", null, 1);
  }

  @Override
  public void onCreate(SQLiteDatabase db) {
    db.execSQL("CREATE TABLE records (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  }

  @Override
  public void onUpgrade(SQLiteDatabase db, int from, int to) {
    throw new IllegalStateException("Unsupported migration");
  }

  public String fetch(String key) {
    try (Cursor c =
        getReadableDatabase()
            .rawQuery("SELECT payload FROM records WHERE id=?", new String[] {key})) {
      return c.moveToFirst() ? c.getString(0) : null;
    }
  }

  public String keys(String prefix) {
    JSONArray result = new JSONArray();
    try (Cursor c =
        getReadableDatabase()
            .rawQuery(
                "SELECT id FROM records WHERE substr(id,1,length(?))=?",
                new String[] {prefix, prefix})) {
      while (c.moveToNext()) result.put(c.getString(0));
    }
    return result.toString();
  }

  public boolean put(String key, String value) {
    if (value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 1700000) return false;
    ContentValues row = new ContentValues();
    row.put("id", key);
    row.put("payload", value);
    return getWritableDatabase().replace("records", null, row) != -1;
  }

  public void remove(String key) {
    getWritableDatabase().delete("records", "id=?", new String[] {key});
  }
}

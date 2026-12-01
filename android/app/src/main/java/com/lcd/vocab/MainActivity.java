package com.lcd.vocab;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.documentfile.provider.DocumentFile;

import com.getcapacitor.BridgeActivity;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * 背单词 v2.1 安卓壳。
 *
 * 职责只有一件事：用 SAF 让用户授权一个外部文件夹，然后把整库 JSON 自动写进去。
 * 页面侧通过 window.VocabFS 调用（同步返回，@JavascriptInterface 跑在后台线程）。
 * 页面里已有的 EXT_SYNC（push/pull）钩子由 www/index.html 自己装配。
 */
public class MainActivity extends BridgeActivity {

    private static final String PREF = "vocabfs";
    private static final String KEY_URI = "treeUri";
    private static final String KEY_LAST = "lastWrite";
    private static final String MAIN = "vocab-auto.json";
    private static final String PREFIX = "vocab-auto-";
    private static final int KEEP = 7;

    private ActivityResultLauncher<Uri> folderPicker;
    private boolean bridgeInjected = false;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private String ttsErr = "";
    private String ttsEngineName = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        folderPicker = registerForActivityResult(new ActivityResultContracts.OpenDocumentTree(), uri -> {
            boolean ok = false;
            String name = "";
            if (uri != null) {
                try {
                    getContentResolver().takePersistableUriPermission(uri,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                } catch (Exception ignored) { }
                prefs().edit().putString(KEY_URI, uri.toString()).apply();
                ok = true;
                name = treeName(uri);
            }
            String safe = name.replace("\"", "").replace("\\", "");
            String js = "window.__vocabFolderPicked&&window.__vocabFolderPicked(" + ok + ",\"" + safe + "\")";
            WebView wv = webView();
            if (wv != null) wv.post(() -> wv.evaluateJavascript(js, null));
        });
        injectBridge();
        initTts();
    }

    @Override
    public void onStart() {
        super.onStart();
        injectBridge();
    }

    @Override
    public void onDestroy() {
        try {
            if (tts != null) {
                tts.stop();
                tts.shutdown();
            }
        } catch (Exception ignored) { }
        super.onDestroy();
    }

    private void initTts() {
        try {
            tts = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
                public void onInit(int status) {
                    if (status != TextToSpeech.SUCCESS) {
                        ttsErr = "引擎初始化失败";
                        return;
                    }
                    try {
                        int r = tts.setLanguage(Locale.US);
                        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                            ttsErr = "没有英文(en-US)语音数据";
                            return;
                        }
                        ttsReady = true;
                        try {
                            String def = tts.getDefaultEngine();
                            java.util.List<TextToSpeech.EngineInfo> engines = tts.getEngines();
                            for (TextToSpeech.EngineInfo e : engines) {
                                if (e.name != null && e.name.equals(def)) {
                                    ttsEngineName = (e.label == null || e.label.isEmpty()) ? e.name : e.label;
                                    break;
                                }
                            }
                        } catch (Exception ignored) { }
                    } catch (Exception e) {
                        ttsErr = "setLanguage 失败";
                    }
                }
            });
        } catch (Exception e) {
            ttsErr = "TextToSpeech 不可用";
        }
    }

    private void injectBridge() {
        if (bridgeInjected) return;
        WebView wv = webView();
        if (wv == null) return;
        wv.addJavascriptInterface(new VocabFs(), "VocabFS");
        bridgeInjected = true;
    }

    private WebView webView() {
        try {
            return (getBridge() != null) ? getBridge().getWebView() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    private Uri treeUri() {
        String s = prefs().getString(KEY_URI, null);
        return (s == null || s.isEmpty()) ? null : Uri.parse(s);
    }

    private DocumentFile tree() {
        Uri u = treeUri();
        if (u == null) return null;
        try {
            return DocumentFile.fromTreeUri(this, u);
        } catch (Exception e) {
            return null;
        }
    }

    private static String treeName(Uri u) {
        if (u == null) return "";
        try {
            String id = DocumentsContract.getTreeDocumentId(u);
            int i = id.lastIndexOf(':');
            String p = (i >= 0) ? id.substring(i + 1) : id;
            int j = p.lastIndexOf('/');
            String n = (j >= 0) ? p.substring(j + 1) : p;
            return n.isEmpty() ? p : n;
        } catch (Exception e) {
            return "";
        }
    }

    private DocumentFile find(DocumentFile dir, String name) {
        if (dir == null) return null;
        DocumentFile[] fs = dir.listFiles();
        for (int i = 0; i < fs.length; i++) {
            String n = fs[i].getName();
            if (n != null && n.equalsIgnoreCase(name)) return fs[i];
        }
        return null;
    }

    private DocumentFile ensure(DocumentFile dir, String name) {
        DocumentFile f = find(dir, name);
        if (f != null) return f;
        try {
            return dir.createFile("application/json", name);
        } catch (Exception e) {
            return null;
        }
    }

    private String readFile(DocumentFile f) {
        if (f == null) return "";
        InputStream is = null;
        try {
            is = getContentResolver().openInputStream(f.getUri());
            if (is == null) return "";
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bo.write(buf, 0, n);
            return new String(bo.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        } finally {
            try { if (is != null) is.close(); } catch (Exception ignored) { }
        }
    }

    private boolean writeFile(DocumentFile f, String data) {
        if (f == null) return false;
        OutputStream os = null;
        try {
            os = getContentResolver().openOutputStream(f.getUri(), "wt");
            if (os == null) return false;
            os.write(data.getBytes(StandardCharsets.UTF_8));
            os.flush();
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            try { if (os != null) os.close(); } catch (Exception ignored) { }
        }
    }

    /** 日期轮换备份，按文件名倒序（新的在前） */
    private List<DocumentFile> backups(DocumentFile dir) {
        List<DocumentFile> out = new ArrayList<>();
        if (dir == null) return out;
        DocumentFile[] fs = dir.listFiles();
        for (int i = 0; i < fs.length; i++) {
            String n = fs[i].getName();
            if (n != null && n.startsWith(PREFIX) && n.endsWith(".json")) out.add(fs[i]);
        }
        Collections.sort(out, (a, b) -> {
            String x = a.getName() == null ? "" : a.getName();
            String y = b.getName() == null ? "" : b.getName();
            return y.compareTo(x);
        });
        return out;
    }

    private class VocabFs {

        @JavascriptInterface
        public String hasFolder() {
            return tree() != null ? "1" : "0";
        }

        @JavascriptInterface
        public String folderName() {
            return treeName(treeUri());
        }

        @JavascriptInterface
        public String lastWrite() {
            return prefs().getString(KEY_LAST, "");
        }

        @JavascriptInterface
        public String readAuto() {
            DocumentFile d = tree();
            if (d == null) return "";
            return readFile(find(d, MAIN));
        }

        @JavascriptInterface
        public String writeAuto(String json) {
            if (json == null || json.isEmpty()) return "err:empty";
            DocumentFile d = tree();
            if (d == null) return "err:no-folder";
            if (!d.canWrite()) return "err:no-permission";
            DocumentFile f = ensure(d, MAIN);
            if (f == null) return "err:create-failed";
            if (!writeFile(f, json)) return "err:write-failed";
            String day = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date());
            DocumentFile b = ensure(d, PREFIX + day + ".json");
            if (b != null) writeFile(b, json);
            List<DocumentFile> list = backups(d);
            for (int i = KEEP; i < list.size(); i++) {
                try { list.get(i).delete(); } catch (Exception ignored) { }
            }
            prefs().edit().putString(KEY_LAST,
                    new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date())).apply();
            return "ok";
        }

        @JavascriptInterface
        public String listBackups() {
            StringBuilder sb = new StringBuilder();
            List<DocumentFile> list = backups(tree());
            for (int i = 0; i < list.size(); i++) sb.append(list.get(i).getName()).append("\n");
            return sb.toString().trim();
        }

        @JavascriptInterface
        public void pickFolder() {
            runOnUiThread(() -> {
                try {
                    folderPicker.launch(null);
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public String ttsReady() {
            return ttsReady ? "1" : "0";
        }

        @JavascriptInterface
        public String ttsInfo() {
            if (ttsReady) {
                return "en-US · " + ((ttsEngineName == null || ttsEngineName.isEmpty()) ? "系统默认引擎" : ttsEngineName);
            }
            return "不可用：" + (ttsErr == null || ttsErr.isEmpty() ? "还没初始化好" : ttsErr);
        }

        @JavascriptInterface
        public String speak(String text) {
            if (text == null || text.trim().isEmpty()) return "err:empty";
            if (!ttsReady) return "err:not-ready" + ((ttsErr == null || ttsErr.isEmpty()) ? "" : (":" + ttsErr));
            try {
                tts.setSpeechRate(0.9f);
                int r = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "vocab");
                return r == TextToSpeech.SUCCESS ? "ok" : "err:queue";
            } catch (Exception e) {
                return "err:" + e.getClass().getSimpleName();
            }
        }

        @JavascriptInterface
        public String stopSpeak() {
            try {
                if (tts != null) tts.stop();
                return "ok";
            } catch (Exception e) {
                return "err";
            }
        }
    }
}

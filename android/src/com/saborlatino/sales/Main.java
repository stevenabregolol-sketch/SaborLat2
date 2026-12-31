package com.saborlatino.sales;
import android.app.Activity; import android.content.Intent; import android.net.Uri; import android.os.Bundle; import android.util.Base64; import android.webkit.*; import android.widget.Toast;
import java.io.OutputStream;
/* Shows the Sabor Latino Sales page as an app. The page itself updates online, so this shell rarely changes. */
public class Main extends Activity {
  static final String HOST = "stevenabregolol-sketch.github.io", DIR = "/SaborLat2/", HOME = "https://" + HOST + DIR + "sales.html";
  WebView w; byte[] file; int tries;
  static boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(DIR); }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    w = new WebView(this); w.setBackgroundColor(0xff14181d); setContentView(w);
    WebSettings s = w.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    w.setWebChromeClient(new WebChromeClient());
    w.setWebViewClient(new WebViewClient() {
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (ours(r.getUrl())) return false;
        String k = r.getUrl().getScheme();
        if ("https".equals(k) || "tel".equals(k) || "mailto".equals(k)) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { }
        return true;
      }
      @Override public void onPageFinished(WebView v, String u) {
        // keep hold of the month file the page makes, so it can be saved from the app
        v.evaluateJavascript("(function(){if(window.__sb)return;window.__sb=1;var o=URL.createObjectURL;URL.createObjectURL=function(b){window.__f='';var r=new FileReader();r.onload=function(){window.__f=String(r.result).split(',')[1]||''};r.readAsDataURL(b);return o.call(URL,b)}})()", null);
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return;
        v.loadDataWithBaseURL(HOME, "<meta name=viewport content='width=device-width'><body style='margin:0;min-height:100vh;display:grid;place-items:center;background:#14181d;color:#fff;font:18px/1.5 sans-serif;text-align:center'><div style='padding:24px'><h1 style='font-size:26px'>No internet<br>Sin internet</h1><p>Check your connection and try again.<br>Revisa tu conexi&oacute;n e intenta otra vez.</p><a href='" + HOME + "' style='display:inline-block;padding:14px 24px;border-radius:10px;background:#fec00f;color:#14181d;font-weight:800;text-decoration:none'>Try again / Reintentar</a></div>", "text/html", "utf-8", HOME);
      }
    });
    w.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String u, String a, String c, String m, long n) { if (u.startsWith("blob:")) { tries = 0; grab(); } }
    });
    if (b == null || w.restoreState(b) == null) w.loadUrl(HOME);
  }
  void grab() {
    w.evaluateJavascript("window.__f||''", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) {
        if (v == null || v.length() < 3) { if (tries++ < 40) w.postDelayed(new Runnable() { @Override public void run() { grab(); } }, 250); else say(); return; }
        try {
          file = Base64.decode(v.substring(1, v.length() - 1).replace("\\", ""), Base64.DEFAULT);
          startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/csv").putExtra(Intent.EXTRA_TITLE, "Sabor Latino orders.csv"), 1);
        } catch (Exception e) { say(); }
      }
    });
  }
  void say() { Toast.makeText(this, "Could not save the file / No se pudo guardar", Toast.LENGTH_LONG).show(); }
  @Override protected void onActivityResult(int q, int r, Intent d) {
    if (q != 1 || r != RESULT_OK || d == null || d.getData() == null || file == null) return;
    try { OutputStream o = getContentResolver().openOutputStream(d.getData()); o.write(file); o.close(); } catch (Exception e) { say(); }
    file = null;
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); w.saveState(b); }
  @Override protected void onResume() { super.onResume(); w.onResume(); }
  @Override protected void onPause() { CookieManager.getInstance().flush(); w.onPause(); super.onPause(); }
  @Override public void onBackPressed() { if (w.canGoBack()) w.goBack(); else super.onBackPressed(); }
}

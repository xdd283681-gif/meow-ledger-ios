package com.meowledger.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int EXPORT = 17;
    private WebView web;
    private boolean exporting;
    private File pendingCsv;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        pendingCsv = new File(getFilesDir(), "pending-export.csv");
        exporting = state != null && state.getBoolean("exporting") && pendingCsv.isFile();
        getWindow().setStatusBarColor(Color.rgb(250,249,245));
        getWindow().setNavigationBarColor(Color.rgb(250,249,245));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(250,249,245));
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            });
            root.requestApplyInsets();
        } else root.setFitsSystemWindows(true);
        web.setBackgroundColor(Color.rgb(250,249,245));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new NativeBridge(), "MeowAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Only the bundled entry point may be a top-level page.
                return !isLocal(request.getUrl()) || !"/android/index.html".equals(request.getUrl().getPath());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String name = uri.getPath();
                if (!isLocal(uri) || name == null || name.contains("..") || !"GET".equals(request.getMethod())) return missing();
                name = name.replaceFirst("^/", "");
                if (!(name.startsWith("android/") || name.startsWith("preview/") || name.startsWith("miniprogram/"))) return missing();
                try {
                    String mime = name.endsWith(".html") ? "text/html" : name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css" : name.endsWith(".png") ? "image/png" : name.endsWith(".svg") ? "image/svg+xml" : "text/plain";
                    InputStream data = getAssets().open(name);
                    return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),data);
                } catch (Exception e) { return missing(); }
            }
        });
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        web.loadUrl("https://"+HOST+"/android/index.html");
    }

    private static boolean isLocal(Uri uri) { return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1; }
    private static WebResourceResponse missing() { return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0])); }
    @Override public void onBackPressed() { handleBack(); }
    private void handleBack() {
        web.evaluateJavascript("Boolean(window.__meowBack && window.__meowBack())", result -> {
            if (!"true".equals(result)) new AlertDialog.Builder(this).setTitle("退出喵喵账本？").setMessage("已保存的账单会保留在本机。").setNegativeButton("再逛逛",null).setPositiveButton("退出",(d,w)->finish()).show();
        });
    }
    @Override protected void onSaveInstanceState(Bundle state) { state.putBoolean("exporting",exporting); super.onSaveInstanceState(state); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); if(web!=null)web.onResume(); }
    @Override protected void onDestroy() { if(web!=null){web.removeJavascriptInterface("MeowAndroid");web.destroy();}super.onDestroy(); }
    private void tell(String message) { Toast.makeText(this,message,Toast.LENGTH_LONG).show(); }

    public class NativeBridge {
        @JavascriptInterface public String getBook(String key) {
            if (!"meow-ledger-v1".equals(key)) return "";
            return getSharedPreferences("ledger",MODE_PRIVATE).getString(key,"");
        }
        @JavascriptInterface public boolean saveBook(String key, String json) {
            return "meow-ledger-v1".equals(key) && json != null && getSharedPreferences("ledger",MODE_PRIVATE).edit().putString(key,json).commit();
        }
        @JavascriptInterface public void hideKeyboard() { runOnUiThread(()-> {
            ((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(web.getWindowToken(),0);
        }); }
        @JavascriptInterface public void exportCsv(String filename, String csv) { runOnUiThread(()-> {
            if (exporting) { tell("请先完成当前文件保存");return; }
            try {
                if (csv == null || csv.isEmpty()) throw new Exception("Empty CSV");
                try (OutputStream out = new FileOutputStream(pendingCsv)) { out.write(csv.getBytes(StandardCharsets.UTF_8)); }
                exporting = true;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/csv");
                intent.putExtra(Intent.EXTRA_TITLE,filename.replaceAll("[^a-zA-Z0-9_.-]","_"));
                startActivityForResult(intent,EXPORT);
            } catch (Exception e) { exporting=false;pendingCsv.delete();tell("无法打开文件保存窗口，请重试"); }
        }); }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (request != EXPORT) return;
        if (result == RESULT_OK && data != null && data.getData() != null) {
            try (InputStream in = new FileInputStream(pendingCsv); OutputStream out = getContentResolver().openOutputStream(data.getData(),"wt")) {
                if (out == null) throw new Exception("No output stream");
                byte[] buffer = new byte[8192]; int count;
                while ((count=in.read(buffer))!=-1) out.write(buffer,0,count);
                out.flush();tell("账单已保存，喵～");
            } catch (Exception e) { tell("导出失败，请检查空间并重新导出"); }
        }
        exporting=false;pendingCsv.delete();
    }
}

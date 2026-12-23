package org.mai0501.pet;

import android.app.*;
import android.os.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.*;
import android.view.*;
import android.webkit.*;
import javax.net.ssl.*;
import java.io.*;
import java.net.URL;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.util.concurrent.*;
import org.json.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Pet extends Service {
  private final Handler ui=new Handler(Looper.getMainLooper());
  private final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor();
  private WebView web;
  private WindowManager wm;
  private WindowManager.LayoutParams params;
  private SharedPreferences store;
  private float density;
  private volatile int width,height;
  private volatile boolean touching,stopped,loaded;
  private String pending="";
  private volatile String pose="{}";
  private volatile boolean claim,hidden;
  private boolean asleep;
  private long lastSync=SystemClock.elapsedRealtime();
  private SSLContext ctx;
  private String lastMode="single";
  private void show(boolean visible){
    if(stopped || hidden==!visible)return;
    hidden=!visible;
    if(hidden)params.flags|=WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
    else params.flags&=~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
    wm.updateViewLayout(web,params);
    web.animate().alpha(visible?1f:0f).setDuration(320).start();
  }
  private int lastX=-1,lastY=-1;

  public IBinder onBind(Intent intent){return null;}
  static String read(InputStream in,int max)throws IOException {
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    byte[] b=new byte[8192];
    for(int n;(n=in.read(b))!=-1;){
      if(out.size()+n>max)throw new IOException("Size limit");
      out.write(b,0,n);
    }
    return out.toString("UTF-8");
  }
  void measure(){
    android.util.DisplayMetrics dm=getResources().getDisplayMetrics();
    density=dm.density;
    width=Math.round(dm.widthPixels/density);
    height=Math.round(dm.heightPixels/density);
    if(Build.VERSION.SDK_INT>=30){
      WindowMetrics metrics=wm.getCurrentWindowMetrics();
      Insets safe=metrics.getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
      width=Math.round((metrics.getBounds().width()-safe.left-safe.right)/density);
      height=Math.round((metrics.getBounds().height()-safe.top-safe.bottom)/density);
    }
  }
  public void onConfigurationChanged(Configuration c){
    super.onConfigurationChanged(c);
    measure();
    if(loaded)web.evaluateJavascript("window.dispatchEvent(new Event('resize'))",null);
  }
  public void onCreate(){
    super.onCreate();
    store=getSharedPreferences("mai",0);
    NotificationManager nm=getSystemService(NotificationManager.class);
    nm.createNotificationChannel(new NotificationChannel("pet","Mai",NotificationManager.IMPORTANCE_LOW));
    int flags=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,Pet.class).setAction("stop"),flags);
    startForeground(1,new Notification.Builder(this,"pet").setSmallIcon(getApplicationInfo().icon)
      .setContentTitle("Mai is here").setContentText("Tap for companion settings")
      .setContentIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class),flags))
      .addAction(new Notification.Action.Builder(null,"Stop",stop).build()).build());
    wm=getSystemService(WindowManager.class);
    measure();
    int size=Math.round(72*density);
    params=new WindowManager.LayoutParams(size,size,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL|
      WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,PixelFormat.TRANSLUCENT);
    params.gravity=Gravity.TOP|Gravity.LEFT;
    web=new WebView(this);
    web.setBackgroundColor(Color.TRANSPARENT);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.getSettings().setAllowFileAccess(false);
    web.getSettings().setAllowContentAccess(false);
    web.getSettings().setBlockNetworkLoads(true);
    web.getSettings().setJavaScriptEnabled(true);
    web.setWebViewClient(new WebViewClient(){
      public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
    });
    web.addJavascriptInterface(new Bridge(),"MaiPhone");
    web.setOnTouchListener((v,e)->{
      int action=e.getActionMasked();
      String type;
      if(action==MotionEvent.ACTION_DOWN){type="pointerdown";touching=true;}
      else if(action==MotionEvent.ACTION_MOVE)type="pointermove";
      else if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){type="pointerup";touching=false;}
      else return true;
      if(loaded)web.evaluateJavascript("maiTouch('"+type+"',"+((params.x+e.getX())/density)+","+((params.y+e.getY())/density)+")",null);
      return true;
    });
    try{
      wm.addView(web,params);
      String html=store.getString("html",null);
      if(html==null)try(InputStream in=getAssets().open("mai.html")){html=read(in,4000000);}
      load(html);
      worker.scheduleWithFixedDelay(this::sync,1,2,TimeUnit.SECONDS);
    }catch(Exception e){stopSelf();}
  }
  void load(String html){
    loaded=false;
    web.loadDataWithBaseURL("https://mai.invalid/",html,"text/html","UTF-8",null);
  }
  void deliver(){
    if(loaded&&!pending.isEmpty()){
      web.evaluateJavascript("maiAction("+JSONObject.quote(pending)+")",null);
      pending="";
    }
  }
  public int onStartCommand(Intent intent,int flags,int id){
    if(intent!=null&&intent.getAction()!=null)pending=intent.getAction();
    if("stop".equals(pending))stopSelf();
    else {
      claim=true;
      if("summon".equals(pending))pending="";
      deliver();
    }
    return START_NOT_STICKY;
  }
  public void onDestroy(){
    stopped=true;
    worker.shutdownNow();
    ui.removeCallbacksAndMessages(null);
    if(web!=null){
      if(web.isAttachedToWindow())wm.removeViewImmediate(web);
      web.destroy();
    }
    super.onDestroy();
  }
  final class Bridge {
    @JavascriptInterface public String initial()throws JSONException{
      return new JSONObject().put("bounds",new JSONObject().put("width",width).put("height",height))
        .put("settings",new JSONObject().put("scale",2).put("soundEnabled",false))
        .put("memory",store.contains("memory")?new JSONObject(store.getString("memory","{}")):null).toString();
    }
    @JavascriptInterface public void pose(String json){
      if(json.length()>2048)return;
      pose=json;
      if(json.contains("\"claim\":true"))claim=true;
    }
    @JavascriptInterface public void ready(){ui.post(()->{loaded=true;deliver();});}
    @JavascriptInterface public void save(String json){
      if(!stopped && loaded && json.length()<65000)store.edit().putString("memory",json).apply();
    }
    @JavascriptInterface public void move(int x,int y){
      if(lastX==x&&lastY==y)return;
      lastX=x;lastY=y;
      ui.post(()->{
        if(stopped)return;
        params.x=Math.round(x*density);
        params.y=Math.round(y*density);
        wm.updateViewLayout(web,params);
      });
    }
  }
  void sync(){
    if(stopped||!store.contains("pair"))return;
    if(!getSystemService(PowerManager.class).isInteractive() || getSystemService(KeyguardManager.class).isKeyguardLocked()){
      if(!asleep)ui.post(()->show(false));
      asleep=true;
      return;
    }
    boolean waking=asleep;
    asleep=false;
    HttpsURLConnection conn=null;
    try{
      JSONObject pair=new JSONObject(store.getString("pair","{}"));
      if(ctx==null){
      KeyStore trust=KeyStore.getInstance(KeyStore.getDefaultType());
      trust.load(null);
      trust.setCertificateEntry("home",CertificateFactory.getInstance("X.509").generateCertificate(
        new ByteArrayInputStream(pair.getString("cert").getBytes(UTF_8))));
      TrustManagerFactory tm=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
      tm.init(trust);
      ctx=SSLContext.getInstance("TLS");
      ctx.init(null,tm.getTrustManagers(),null);
      }
      String ip=pair.getString("ip");
      if(!android.util.Patterns.IP_ADDRESS.matcher(ip).matches())throw new IOException();
      conn=(HttpsURLConnection)new URL("https://"+ip+":39451/mai").openConnection();
      conn.setSSLSocketFactory(ctx.getSocketFactory());
      conn.setInstanceFollowRedirects(false);
      conn.setConnectTimeout(5000);
      conn.setReadTimeout(6000);
      conn.setRequestMethod("POST");
      conn.setRequestProperty("Authorization","Bearer "+pair.getString("token"));
      conn.setRequestProperty("Content-Type","application/json");
      conn.setDoOutput(true);
      String original=store.getString("memory","{}");
      boolean requesting=claim;
      JSONObject req=new JSONObject(pose).put("device","android").put("wake",waking)
        .put("claim",requesting||touching).put("revision",store.getString("revision","")).put("memory",new JSONObject(original));
      try(OutputStream out=conn.getOutputStream()){out.write(req.toString().getBytes(UTF_8));}
      JSONObject reply;
      try(InputStream in=conn.getInputStream()){reply=new JSONObject(read(in,4000000));}
      if(requesting)claim=false;
      lastSync=SystemClock.elapsedRealtime();
      JSONObject presence=reply.optJSONObject("presence");
      if(presence!=null)lastMode=presence.optString("mode");
      JSONObject mem=reply.getJSONObject("memory");
      boolean replace=reply.has("html")||!mem.getString("id").equals(new JSONObject(original).optString("id"));
      String html=reply.optString("html",store.getString("html",null));
      String rev=reply.getString("revision");
      ui.post(()->{
        if(stopped||touching||!store.getString("memory","{}").equals(original))return;
        show(presence==null||presence.optBoolean("visible"));
        if(loaded&&presence!=null)web.evaluateJavascript("window.receivePresence?.("+presence.toString()+")",null);
        if(!replace && original.equals(mem.toString()))return;
        SharedPreferences.Editor edit=store.edit().putString("memory",mem.toString())
          .putString("revision",rev).putString("status","Last synced "+new java.util.Date());
        if(replace)edit.putString("html",html);
        edit.apply();
        if(replace)load(html);
        else if(loaded)web.evaluateJavascript("receiveMai(JSON.parse("+JSONObject.quote(mem.toString())+"))",null);
      });
    }catch(Exception e){
      ctx=null;
      if(SystemClock.elapsedRealtime()-lastSync>7000 && "single".equals(lastMode)){
        ui.post(()->show(false));
      }
      store.edit().putString("status","Offline · Waiting for Mai’s home PC").apply();
    }
    finally {if(conn!=null)conn.disconnect();}
  }
}

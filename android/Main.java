package org.mai0501.pet;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.io.*;
import org.json.*;

public class Main extends Activity {
  LinearLayout layout;
  TextView status;
  SharedPreferences store;
  int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
  TextView text(String s,int size){
    TextView t=new TextView(this);
    t.setText(s); t.setTextColor(0xff302d39); t.setTextSize(size);
    t.setPadding(0,dp(10),0,dp(10)); layout.addView(t);
    return t;
  }
  void button(String label,View.OnClickListener tap){
    Button b=new Button(this);
    b.setText(label); b.setAllCaps(false); b.setOnClickListener(tap);
    layout.addView(b,-1,dp(56));
  }
  public void onCreate(Bundle state){
    super.onCreate(state);
    store=getSharedPreferences("mai",0);
    ScrollView page=new ScrollView(this);
    page.setBackgroundColor(0xfffaf5ed);
    layout=new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL);
    layout.setPadding(dp(24),dp(60),dp(24),dp(48)); page.addView(layout);
    ImageView icon=new ImageView(this);icon.setImageDrawable(getApplicationInfo().loadIcon(getPackageManager()));
    layout.addView(icon,dp(84),dp(84));
    text("Life with Mai",30);
    status=text("",15);
    button("Pair with my PC",v->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
      .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1));
    text("Only open the Mai.mai file from your own PC. Pairing lets that PC supply Mai’s code and exchange her memory and diary.",14);
    button("Allow Mai over apps",v->startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName()))));
    button("Bring Mai here",v->start("summon"));
    button("Play with yarn",v->start("yarn"));
    button("Let Mai rest off screen",v->{stopService(new Intent(this,Pet.class));});
    text("Tap to pet her. Drag and let go to play. She can nap while you’re away.",15);
    setContentView(page);
  }
  void start(String action){
    if(!Settings.canDrawOverlays(this)){status.setText("Allow Mai over apps first.");return;}
    if(Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0)
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},2);
    startForegroundService(new Intent(this,Pet.class).setAction(action));
  }
  public void onResume(){
    super.onResume();
    status.setText(store.contains("pair")?store.getString("status","Paired · Start Mai to sync"):"Local mode · Pair to share your kitten");
  }
  protected void onActivityResult(int code,int result,Intent data){
    super.onActivityResult(code,result,data);
    if(code!=1||result!=RESULT_OK||data==null)return;
    try(InputStream in=getContentResolver().openInputStream(data.getData())){
      String pair=Pet.read(in,8192);
      JSONObject obj=new JSONObject(pair);
      if(obj.getString("token").length()!=64||!obj.has("cert")||!obj.has("ip")) throw new IOException();
      stopService(new Intent(this,Pet.class));
      store.edit().putString("pair",pair).putString("status","Pairing saved · Start Mai to connect").remove("revision").apply();
    }catch(Exception e){Toast.makeText(this,"Choose the private Mai.mai file",Toast.LENGTH_LONG).show();}
  }
}

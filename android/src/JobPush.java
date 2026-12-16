package kr.jobnote.dietitian;

import android.content.Context;
import android.content.SharedPreferences;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

public class JobPush extends FirebaseMessagingService {
 static final String TOPIC="clinical-dietitian-v1";
 static void reconcile(Context c){
  Context app=c.getApplicationContext();
  SharedPreferences prefs=Poll.prefs(app);
  if(FirebaseApp.getApps(app).isEmpty())return;
  boolean enable=Poll.enabled(app);
  FirebaseMessaging f=FirebaseMessaging.getInstance();
  f.setAutoInitEnabled(enable);
  if(!enable&&!prefs.getBoolean("pushRequested",false))return;
  if(enable)prefs.edit().putBoolean("pushRequested",true).apply();
  (enable?f.subscribeToTopic(TOPIC):f.unsubscribeFromTopic(TOPIC)).addOnCompleteListener(task->{
   if(enable!=Poll.enabled(app))return;
   SharedPreferences.Editor editor=prefs.edit().putBoolean("pushReady",enable&&task.isSuccessful());
   if(!enable&&task.isSuccessful())editor.remove("pushRequested");
   editor.apply();
  });
 }
 @Override public void onNewToken(String token){reconcile(this);}
 @Override public void onMessageReceived(RemoteMessage message){
  if(!("/topics/"+TOPIC).equals(message.getFrom()))return;
  Map<String,String> d=message.getData();
  String name=d.get("name"),title=d.get("title");
  if(name==null||title==null||!"clinical".equals(d.get("kind")))return;
  try{
   long end=Long.parseLong(d.get("expiresAt"));
   if(end<=System.currentTimeMillis())return;
   if(!Poll.enabled(this))return;
   long published=Long.parseLong(d.getOrDefault("published","0"));
   String url=d.getOrDefault("url","");
   if(published>0&&!Poll.cachePush(this,name,title,url,end,published,d.getOrDefault("deadline","")))return;
   Poll.postOnce(this,name,title,url);
  }catch(NumberFormatException ignored){}
 }
}

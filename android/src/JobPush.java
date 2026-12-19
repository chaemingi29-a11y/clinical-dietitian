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
  if(FirebaseApp.getApps(app).isEmpty()){
   prefs.edit().putBoolean("pushReady",false).putString("pushError","Firebase 시작 실패").apply();return;
  }
  boolean enable=Poll.enabled(app);
  FirebaseMessaging f=FirebaseMessaging.getInstance();
  f.setAutoInitEnabled(enable);
  if(!enable&&!prefs.getBoolean("pushRequested",false))return;
  if(enable)prefs.edit().putBoolean("pushRequested",true).apply();
  (enable?f.subscribeToTopic(TOPIC):f.unsubscribeFromTopic(TOPIC)).addOnCompleteListener(task->{
   if(enable!=Poll.enabled(app))return;
   SharedPreferences.Editor editor=prefs.edit().putBoolean("pushReady",enable&&task.isSuccessful());
   editor.putString("pushError",enable&&!task.isSuccessful()?"구독 실패 · 자동 재시도 예정":"");
   if(!enable&&task.isSuccessful())editor.remove("pushRequested");
   editor.apply();
  });
 }
 @Override public void onNewToken(String token){
  Poll.prefs(this).edit().putBoolean("pushReady",false).apply();
  reconcile(this);
 }
 @Override public void onMessageReceived(RemoteMessage message){
  SharedPreferences p=Poll.prefs(this);
  p.edit().putLong("pushAt",System.currentTimeMillis()).putLong("sentAt",message.getSentTime()).putString("pushStatus","메시지 확인 중").apply();
  if(!("/topics/"+TOPIC).equals(message.getFrom())){p.edit().putString("pushStatus","다른 구독 경로").apply();return;}
  Map<String,String> d=message.getData();
  String name=d.get("name"),title=d.get("title");
  if(name==null||title==null||!"clinical".equals(d.get("kind"))){p.edit().putString("pushStatus","공고 외 메시지").apply();return;}
  try{
   long end=Long.parseLong(d.get("expiresAt"));
   if(end<=System.currentTimeMillis()){p.edit().putString("pushStatus","수신 시 이미 마감").apply();return;}
   if(!Poll.enabled(this)){p.edit().putString("pushStatus","알림 꺼짐").apply();return;}
   long published=Long.parseLong(d.getOrDefault("published","0"));
   String url=d.getOrDefault("url","");
   if(published>0)Poll.cachePush(this,name,title,url,end,published,d.getOrDefault("deadline",""));
   boolean posted=Poll.postOnce(this,name,title,url,"푸시");
   p.edit().putString("pushStatus",posted?"알림 요청 완료":"이미 알림 처리됨").apply();
  }catch(NumberFormatException e){p.edit().putString("pushStatus","공고 날짜 오류").apply();}
  catch(SecurityException e){p.edit().putString("pushStatus","알림 권한 차단").apply();}
 }
}

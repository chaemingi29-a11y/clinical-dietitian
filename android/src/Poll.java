package kr.jobnote.dietitian;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class Poll extends JobService {
 static final String FEED="https://raw.githubusercontent.com/chaemingi29-a11y/clinical-dietitian/main/feed.json";
 static final String CHANNEL="clinical";
 static final ExecutorService worker=Executors.newSingleThreadExecutor();
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("note",0);}
 static boolean enabled(Context c){
  NotificationManager m=c.getSystemService(NotificationManager.class);
  NotificationChannel ch=m.getNotificationChannel(CHANNEL);
  return prefs(c).getBoolean("enabled",false)&&m.areNotificationsEnabled()&&ch!=null&&ch.getImportance()>0;
 }
 static boolean configure(Context c,boolean enable){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(enable)enable=scheduler.schedule(new JobInfo.Builder(3177,new ComponentName(c,Poll.class))
    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(30*60000L).setPersisted(true).build())==JobScheduler.RESULT_SUCCESS;
  if(!enable)scheduler.cancel(3177);
  prefs(c).edit().putBoolean("enabled",enable).apply();
  return enable;
 }
 static Intent open(Context c,String url){
  Uri u=Uri.parse(url);
  if("https".equals(u.getScheme())&&u.getHost()!=null)return new Intent(Intent.ACTION_VIEW,u);
  return new Intent(c,Main.class);
 }
 static void notifyUser(Context c,String key,String name,String title,String url){
  PendingIntent pi=PendingIntent.getActivity(c,key.hashCode(),open(c,url),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.notice).setColor(0xff137360)
   .setContentTitle(name).setContentText(title).setStyle(new Notification.BigTextStyle().bigText(title))
   .setAutoCancel(true).setContentIntent(pi).build();
  c.getSystemService(NotificationManager.class).notify(key,1,n);
 }
 static JSONObject read(Context c){
  try{return new JSONObject(prefs(c).getString("feed","{}"));}catch(Exception e){return new JSONObject();}
 }

 static boolean testMode(Context c){return prefs(c).getBoolean("yearTest",true);}
 static synchronized void preview(Context c,JSONObject data,boolean repeat){
  JSONArray a=data.optJSONArray("history");
  if(!testMode(c)||!enabled(c)||a==null||a.length()==0||(!repeat&&prefs(c).getBoolean("previewSent",false)))return;
  JSONObject first=a.optJSONObject(0);
  notifyUser(c,"year-preview","[테스트] 임상영양사 "+a.length()+"건 · 마감 포함",first.optString("name")+" · "+first.optString("title"),"");
  prefs(c).edit().putBoolean("previewSent",true).apply();
 }
 static void sync(Context c)throws Exception{
  HttpURLConnection conn=(HttpURLConnection)new URL(FEED+"?t="+System.currentTimeMillis()/60000).openConnection();
  conn.setConnectTimeout(12000);conn.setReadTimeout(15000);conn.setUseCaches(false);
  StringBuilder buf=new StringBuilder();
  try(BufferedReader in=new BufferedReader(new InputStreamReader(conn.getInputStream(),"UTF-8"))){
   String line;while((line=in.readLine())!=null)buf.append(line);
  }finally{conn.disconnect();}
  JSONObject data=new JSONObject(buf.toString());
  JSONArray sites=data.getJSONArray("sites");
  SharedPreferences p=prefs(c);
  long stamp=data.getLong("time");
  if(sites.length()==0||stamp<read(c).optLong("time"))return;
  p.edit().putString("feed",data.toString()).apply();
  preview(c,data,false);
  if(!enabled(c)||System.currentTimeMillis()-stamp>90*60000L)return;
  Set<String> seen=new HashSet<>(p.getStringSet("seen",Collections.emptySet()));
  for(int i=0;i<sites.length();i++){
   JSONObject s=sites.getJSONObject(i);JSONArray rows=s.optJSONArray("rows");if(rows==null)continue;
   for(int j=0;j<rows.length();j++){
    JSONObject r=rows.getJSONObject(j);if(!r.optBoolean("clinical"))continue;
    String title=r.getString("title"),name=s.getString("name");
    String id=name+title.replaceAll("D-[0-9]+|D-Day|\\s","");
    if(seen.contains(id)||!enabled(c))continue;
    notifyUser(c,id,name,title,r.isNull("url")?s.getString("url"):r.getString("url"));
    seen.add(id);p.edit().putStringSet("seen",new HashSet<>(seen)).apply();
   }
  }
 }
 Future<?> task;
 public boolean onStartJob(JobParameters params){
  task=worker.submit(()->{boolean retry=false;try{sync(this);}catch(Exception e){retry=true;}
   if(!Thread.currentThread().isInterrupted())jobFinished(params,retry);});
  return true;
 }
 public boolean onStopJob(JobParameters p){if(task!=null)task.cancel(true);return true;}
}

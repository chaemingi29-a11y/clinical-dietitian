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
 static final String ALERT="clinical_alert";
 static String channel(Context c){return prefs(c).getBoolean("alertMode",false)?ALERT:CHANNEL;}
 static final ExecutorService worker=Executors.newSingleThreadExecutor();
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("note",0);}
 static boolean enabled(Context c){
  NotificationManager m=c.getSystemService(NotificationManager.class);
  NotificationChannel ch=m.getNotificationChannel(channel(c));
  return prefs(c).getBoolean("enabled",false)&&m.areNotificationsEnabled()&&ch!=null&&ch.getImportance()>0;
 }
 static void backup(Context c){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  boolean ok=false;
  try{
   JobInfo job=scheduler.getPendingJob(3177);
   ok=(job!=null&&job.getIntervalMillis()==900000L)||scheduler.schedule(new JobInfo.Builder(3177,new ComponentName(c,Poll.class))
    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(900000L).setPersisted(true).build())==JobScheduler.RESULT_SUCCESS;
  }catch(RuntimeException ignored){}
  prefs(c).edit().putBoolean("backupReady",ok).apply();
 }
 static boolean configure(Context c,boolean enable){
  if(enable)backup(c);
  else c.getSystemService(JobScheduler.class).cancel(3177);
  prefs(c).edit().putBoolean("enabled",enable).apply();
  JobPush.reconcile(c);
  return enable;
 }
 static String detail(JSONObject s,JSONObject r){
  String u=r.optString("url","");
  String clean=u.replaceFirst("#$","");
  if(!u.startsWith("https://")||clean.equals(s.optString("url"))||clean.equals(s.optString("source")))return null;
  return u;
 }
 static Intent open(Context c,String url){
  Uri u=Uri.parse(url);
  if("https".equals(u.getScheme())&&u.getHost()!=null)return new Intent(Intent.ACTION_VIEW,u);
  return new Intent(c,Main.class);
 }
 static final String SHOW_LIST="kr.jobnote.dietitian.SHOW_LIST";
 static void notifyUser(Context c,String key,String name,String title){
  Intent list=new Intent(c,Main.class).setAction(SHOW_LIST)
    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent pi=PendingIntent.getActivity(c,key.hashCode(),list,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification n=new Notification.Builder(c,channel(c)).setSmallIcon(R.drawable.notice).setColor(0xff137360)
   .setContentTitle(name).setContentText(title).setStyle(new Notification.BigTextStyle().bigText(title))
   .setAutoCancel(true).setContentIntent(pi).build();
  c.getSystemService(NotificationManager.class).notify(key,1,n);
 }
 static synchronized boolean postOnce(Context c,String name,String title,String url,String source,JSONObject row){
  if(!enabled(c))return false;
  SharedPreferences p=prefs(c);
  Set<String> seen=new HashSet<>(p.getStringSet("seen",Collections.emptySet()));
  String id=identity(name,title,url);
  if(!seen.add(id))return false;
  notifyUser(c,id,name,title+"\n"+RecruitmentPeriod.format(row));
  p.edit().putStringSet("seen",seen).putLong("postedAt",System.currentTimeMillis()).putString("postedVia",source).apply();
  return true;
 }
 static String identity(String name,String title,String url){
  return name+(url!=null&&url.startsWith("https://")?"url:"+url:title.replaceAll("D-[0-9]+|D-Day|\\s",""));
 }
 static synchronized boolean cachePush(Context c,String name,String title,String url,long end,long published,Map<String,String> data){
  try{
   JSONObject feed=read(c);
   if(feed.optLong("time")>=published)return false;
   JSONArray sites=feed.optJSONArray("sites");
   if(sites==null){sites=new JSONArray();feed.put("sites",sites);}
   JSONObject site=null;
   for(int i=0;i<sites.length();i++)if(name.equals(sites.getJSONObject(i).optString("name"))){site=sites.getJSONObject(i);break;}
   if(site==null){site=new JSONObject().put("name",name).put("status","후보 발견");sites.put(site);}
   JSONArray rows=site.optJSONArray("rows");
   if(rows==null){rows=new JSONArray();site.put("rows",rows);}
   for(int i=0;i<rows.length();i++){
    JSONObject existing=rows.getJSONObject(i);
    if(identity(name,title,url).equals(identity(name,existing.optString("title"),detail(site,existing))))return true;
   }
   JSONObject row=new JSONObject().put("clinical",true).put("title",title).put("expiresAt",end);
   if(!url.isEmpty())row.put("url",url);
   for(String field:new String[]{"deadline","startDate","startTime","endTime"})if(data.containsKey(field))row.put(field,data.get(field));
   if("true".equals(data.get("open")))row.put("open",true);
   rows.put(row);
   feed.put("pendingTime",Math.max(published,feed.optLong("pendingTime")));
   prefs(c).edit().putString("feed",feed.toString()).apply();
  }catch(JSONException ignored){}
  return true;
 }
 static JSONObject read(Context c){
  try{return new JSONObject(prefs(c).getString("feed","{}"));}catch(Exception e){return new JSONObject();}
 }

 static void sync(Context c)throws Exception{sync(c,false);}
 static void sync(Context c,boolean background)throws Exception{
  HttpURLConnection conn=(HttpURLConnection)new URL(FEED+"?t="+System.currentTimeMillis()).openConnection();
  conn.setRequestProperty("Cache-Control","no-cache");
  conn.setConnectTimeout(12000);conn.setReadTimeout(15000);conn.setUseCaches(false);
  StringBuilder buf=new StringBuilder();
  try(BufferedReader in=new BufferedReader(new InputStreamReader(conn.getInputStream(),"UTF-8"))){
   String line;while((line=in.readLine())!=null)buf.append(line);
  }finally{conn.disconnect();}
  JSONObject data=new JSONObject(buf.toString());
  if(background)prefs(c).edit().putLong("backupAt",System.currentTimeMillis()).apply();
  JSONArray sites=data.getJSONArray("sites");
  SharedPreferences p=prefs(c);
  long stamp=data.getLong("time");
  if(sites.length()==0||stamp<read(c).optLong("time"))return;
  JSONObject trial=data.optJSONObject("deviceTrial");
  data.remove("deviceTrial");
  try{
  long now=System.currentTimeMillis();
  String code=p.getString("trialCode","");
  if(trial!=null&&now<p.getLong("trialUntil",0)&&!code.isEmpty()&&enabled(c)){
   byte[] digest=java.security.MessageDigest.getInstance("SHA-256").digest(code.getBytes("UTF-8"));
   String target=android.util.Base64.encodeToString(java.security.MessageDigest.getInstance("SHA-256").digest(digest),android.util.Base64.NO_WRAP);
   long end=trial.optLong("expiresAt",0);
   if(target.equals(trial.optString("target"))&&end>now&&end<=p.getLong("trialUntil",0)&&
     (background||target.equals(p.getString("trialReceived","")))&&now-stamp<=90*60000L){
    javax.crypto.Cipher cipher=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(javax.crypto.Cipher.DECRYPT_MODE,new javax.crypto.spec.SecretKeySpec(digest,"AES"),
      new javax.crypto.spec.GCMParameterSpec(128,android.util.Base64.decode(trial.getString("iv"),0)));
    JSONObject test=new JSONObject(new String(cipher.doFinal(android.util.Base64.decode(trial.getString("payload"),0)),"UTF-8"));
    if(test.getLong("expiresAt")==end&&test.getString("title").startsWith("[테스트")&&test.getString("url").equals("https://recruit.incruit.com/khmc/job/2612030002"))
    for(int i=0;i<sites.length();i++){
     JSONObject site=sites.getJSONObject(i);
     if(!"경희의료원".equals(site.optString("name")))continue;
     JSONArray rows=site.optJSONArray("rows");
     if(rows==null){rows=new JSONArray();site.put("rows",rows);}
     rows.put(test);
     p.edit().putString("trialReceived",target).apply();
     break;
    }
   }
  }
  }catch(Exception ignored){/* A malformed test must not block live jobs. */}
  synchronized(Poll.class){
   JSONObject cached=read(c);
   if(stamp<Math.max(cached.optLong("pendingTime"),cached.optLong("time")))return;
   p.edit().putString("feed",data.toString()).apply();
  }

  if(!enabled(c)||System.currentTimeMillis()-stamp>90*60000L)return;
  for(int i=0;i<sites.length();i++){
   JSONObject s=sites.getJSONObject(i);JSONArray rows=s.optJSONArray("rows");if(rows==null)continue;
   for(int j=0;j<rows.length();j++){
    JSONObject r=rows.getJSONObject(j);if(!r.optBoolean("clinical")||r.optLong("expiresAt",Long.MAX_VALUE)<=System.currentTimeMillis())continue;
    String title=r.getString("title"),name=s.getString("name");
    String link=detail(s,r);
    postOnce(c,name,title,link==null?"":link,background?"보조 조회":"앱 열기 · 새로고침",r);
   }
  }
 }
 Future<?> task;
 public boolean onStartJob(JobParameters params){
  task=worker.submit(()->{boolean retry=false;try{sync(this,true);}catch(Exception e){retry=true;}
   if(enabled(this)&&!prefs(this).getBoolean("pushReady",false))JobPush.reconcile(this);
   if(!Thread.currentThread().isInterrupted())jobFinished(params,retry);});
  return true;
 }
 public boolean onStopJob(JobParameters p){if(task!=null)task.cancel(true);return true;}
}

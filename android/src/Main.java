package kr.jobnote.dietitian;
import android.app.*;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.provider.Settings;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

public class Main extends Activity {
 final int ink=0xff153e36,green=0xff0b6c55,muted=0xff516c65,white=Color.WHITE,mint=0xffaff0ce;
 LinearLayout shell,list; TextView status,bell,refresh,posts,hospitals,headline; EditText query;
 boolean all,loading,failed,logs;
 TextView history;
 int dp(int x){return Math.round(getResources().getDisplayMetrics().density*x);}
 LinearLayout box(LinearLayout parent,boolean horizontal){
  LinearLayout v=new LinearLayout(this);if(parent!=null)parent.addView(v,new LinearLayout.LayoutParams(-1,-2));
  v.setOrientation(horizontal?0:1);v.setGravity(Gravity.CENTER_VERTICAL);return v;
 }
 void bg(View v,int color,int radius){
  GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));v.setBackground(g);
 }
 void pad(View v,int x,int y){v.setPadding(dp(x),dp(y),dp(x),dp(y));}
 TextView text(LinearLayout p,String s,int size,int color,boolean bold){
  TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
  if(bold)t.setTypeface(Typeface.DEFAULT_BOLD);p.addView(t);return t;
 }
 void stretch(View v){v.setLayoutParams(new LinearLayout.LayoutParams(0,-2,1));}
 TextView action(LinearLayout p,String label,View.OnClickListener f){
  TextView t=text(p,label,14,green,true);pad(t,12,9);t.setGravity(Gravity.CENTER);t.setMinHeight(dp(44));bg(t,white,12);t.setOnClickListener(f);return t;
 }
 void gap(LinearLayout p,int n){p.addView(new Space(this),dp(n),dp(n));}
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 public void onCreate(Bundle state){
  super.onCreate(state);
  NotificationChannel channel=new NotificationChannel(Poll.CHANNEL,"새 임상영양사 공고",NotificationManager.IMPORTANCE_DEFAULT);
  channel.enableVibration(true);
  getSystemService(NotificationManager.class).createNotificationChannel(channel);
  shell=box(null,false);shell.setGravity(Gravity.TOP);shell.setBackgroundColor(0xfff1f6f4);
  shell.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(dp(16)+i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop()+dp(10),dp(16)+i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
  setContentView(shell);
  LinearLayout top=box(shell,true);ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.icon);top.addView(logo,dp(30),dp(30));gap(top,8);
  stretch(text(top,"채용노트",19,ink,true));
  bell=action(top,"알림 켜기",v->toggle());gap(top,6);refresh=action(top,"새로고침",v->load());
  gap(shell,14);
  LinearLayout hero=box(shell,false);bg(hero,ink,20);pad(hero,20,20);
  text(hero,"병원 채용 모니터링   ·   10분 간격",13,mint,false);gap(hero,4);
  text(hero,"임상영양사 채용공고",25,white,true);gap(hero,5);
  headline=text(hero,"공고를 불러오고 있어요",14,white,false);gap(hero,15);
  query=new EditText(this);query.setSingleLine();query.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);query.setHint("병원명 또는 공고 검색");query.setTextSize(16);query.setTextColor(ink);query.setHintTextColor(muted);bg(query,white,11);pad(query,14,11);hero.addView(query,-1,-2);
  gap(shell,16);
  LinearLayout tabs=box(shell,true);posts=action(tabs,"공고",v->{all=false;logs=false;draw();});stretch(posts);gap(tabs,5);
  hospitals=action(tabs,"기관별",v->{all=true;logs=false;draw();});stretch(hospitals);gap(tabs,5);
  history=action(tabs,"수집 기록",v->{all=false;logs=true;draw();});stretch(history);
  for(TextView t:new TextView[]{posts,hospitals,history})pad(t,2,8);
  status=text(shell,"",13,muted,false);pad(status,2,12);
  scroll=new ScrollView(this);shell.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
  list=box(null,false);scroll.addView(list,-1,-2);
  query.addTextChangedListener(new android.text.TextWatcher(){
   public void beforeTextChanged(CharSequence x,int a,int b,int c){}
   public void onTextChanged(CharSequence x,int a,int b,int c){draw();}
   public void afterTextChanged(android.text.Editable x){}
  });
 }
 ScrollView scroll;
 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);
  if(!Poll.SHOW_LIST.equals(intent.getAction()))return;
  setIntent(intent);
  all=false;logs=false;
  query.setText("");query.clearFocus();
  draw();
  scroll.post(()->scroll.scrollTo(0,0));
 }
 final Runnable expiryCheck=new Runnable(){public void run(){draw();list.postDelayed(this,60000);}};
 final SharedPreferences.OnSharedPreferenceChangeListener changes=(prefs,key)->{
  if("feed".equals(key)||"pushReady".equals(key)||"pushError".equals(key)||"pushStatus".equals(key)||"postedAt".equals(key)||"pushAt".equals(key)||"backupAt".equals(key))draw();
 };
 public void onResume(){super.onResume();Poll.prefs(this).registerOnSharedPreferenceChangeListener(changes);if(Poll.enabled(this))Poll.backup(this);JobPush.reconcile(this);load();list.postDelayed(expiryCheck,60000);}
 public void onPause(){Poll.prefs(this).unregisterOnSharedPreferenceChangeListener(changes);list.removeCallbacks(expiryCheck);super.onPause();}
 void load(){
  if(loading)return;loading=true;draw();
  Poll.worker.execute(()->{boolean error=false;try{Poll.sync(getApplicationContext());}catch(Exception e){error=true;}
   boolean fail=error;runOnUiThread(()->{loading=false;failed=fail;if(!isDestroyed())draw();});});
 }
 void toggle(){
  if(Poll.enabled(this)){Poll.configure(this,false);draw();toast("알림을 껐어요.");return;}
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0){
   if(Poll.prefs(this).getBoolean("asked",false)&&!shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS")){settings();return;}
   Poll.prefs(this).edit().putBoolean("asked",true).apply();
   requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},1);return;
  }
  enable();
 }
 void settings(){startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}
 public void onRequestPermissionsResult(int id,String[] ps,int[] res){
  super.onRequestPermissionsResult(id,ps,res);if(res.length>0&&res[0]==0)enable();else toast("알림 권한을 허용하면 새 공고를 받을 수 있어요.");
 }
 void enable(){
  if(!Poll.configure(this,true)){toast("알림 예약에 실패했어요.");return;}
  if(!Poll.enabled(this)){settings();return;}
  toast("알림을 켰어요. 수집 기록에서 구독 상태를 확인하세요.");draw();load();
 }
 String period(JSONObject r){
  String start=r.optString("startDate"),end=r.optString("deadline");
  String from=start.isEmpty()?"":start.replace('-','.')+(r.optString("startTime").isEmpty()?"":" "+r.optString("startTime"))+" ~ ";
  if(end.isEmpty())return "접수기간  "+from+(r.optBoolean("open")?"채용 시까지":"마감일 미확인");
  java.time.LocalDate today=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul"));
  String left="";
  try{
   long days=java.time.temporal.ChronoUnit.DAYS.between(today,java.time.LocalDate.parse(end));
   left=days==0?"오늘 마감":days>0?"D-"+days:"마감";
  }catch(java.time.DateTimeException ignored){}
  return (from.isEmpty()?"접수 마감  ":"접수기간  ")+from+end.replace('-','.')+
   (r.optString("endTime").isEmpty()?"":" "+r.optString("endTime"))+"  ·  "+left;
 }
 void card(String title,String sub,String url){
  LinearLayout row=box(list,false);bg(row,white,16);pad(row,16,15);
  text(row,title,16,ink,true);gap(row,5);text(row,sub,13,muted,false);
  if(url!=null)row.setOnClickListener(v->{try{startActivity(Poll.open(this,url));}catch(Exception e){toast("브라우저를 열 수 없어요.");}});
  gap(list,9);
 }
 String stamp(long time){
  SimpleDateFormat f=new SimpleDateFormat("MM.dd HH:mm",Locale.KOREA);
  f.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));return f.format(new Date(time));
 }
 String receipt(long t){
  if(t<=0)return "기록 없음";
  SimpleDateFormat f=new SimpleDateFormat("MM.dd HH:mm:ss",Locale.KOREA);
  f.setTimeZone(TimeZone.getTimeZone("Asia/Seoul"));return f.format(new Date(t));
 }
 void records(JSONObject data,JSONArray sites){
  SharedPreferences diag=Poll.prefs(this);
  boolean alert=Poll.ALERT.equals(Poll.channel(this));
  NotificationChannel ch=getSystemService(NotificationManager.class).getNotificationChannel(Poll.channel(this));
  android.media.AudioManager audio=getSystemService(android.media.AudioManager.class);
  int vol=audio.getStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION);
  int mode=audio.getRingerMode();
  String state=mode==android.media.AudioManager.RINGER_MODE_NORMAL?"소리":mode==android.media.AudioManager.RINGER_MODE_VIBRATE?"진동":"무음";
  String sound=ch==null||ch.getImportance()==0?"차단":ch.getImportance()<NotificationManager.IMPORTANCE_DEFAULT||ch.getSound()==null?"무음":"알림음 설정됨";
  pad(text(list,"알림 모드 · "+(alert?"소리·진동·팝업":"기본")+"\n채널 · "+sound+" · 진동 "+(ch!=null&&ch.shouldVibrate()?"켜짐":"꺼짐")+
    "\n휴대폰 · "+state+" · 알림 음량 "+vol+"/"+audio.getStreamMaxVolume(android.media.AudioManager.STREAM_NOTIFICATION),15,ink,true),4,10);
  action(list,alert?"기본 알림으로 돌아가기":"소리·진동·팝업 모드 켜기",v->{
   if(!alert){
    NotificationChannel high=new NotificationChannel(Poll.ALERT,"임상영양사 공고 · 소리와 팝업",NotificationManager.IMPORTANCE_HIGH);
    high.setSound(Settings.System.DEFAULT_NOTIFICATION_URI,new android.media.AudioAttributes.Builder()
      .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    high.setVibrationPattern(new long[]{0,350,180,350});
    high.enableVibration(true);
    getSystemService(NotificationManager.class).createNotificationChannel(high);
   }
   diag.edit().putBoolean("alertMode",!alert).apply();
   if(Poll.enabled(this))Poll.backup(this);
   JobPush.reconcile(this);draw();
   toast(Poll.enabled(this)?"모드를 변경했어요. 기기 테스트로 확인해 주세요.":"앱과 휴대폰 설정에서 알림을 확인해 주세요.");
  });
  pad(text(list,"이 기기 알림 기록 · 한국 시간\n마지막 푸시 발송  "+receipt(diag.getLong("sentAt",0))+
    "\n푸시 수신  "+receipt(diag.getLong("pushAt",0))+"  "+diag.getString("pushStatus","")+
    "\n최근 알림 요청  "+receipt(diag.getLong("postedAt",0))+"  "+diag.getString("postedVia",""),14,ink,false),4,10);
  action(list,"푸시 구독 다시 연결",v->{
   if(!Poll.enabled(this)){toast("먼저 알림을 켜 주세요.");return;}
   diag.edit().putBoolean("pushReady",false).apply();
   JobPush.reconcile(this);
   toast("수집 기록에서 FCM 구독 상태를 확인해 주세요.");
  });
  action(list,"현재 모드의 알림음과 팝업 설정",v->startActivity(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
    .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID,Poll.channel(this))));
  action(list,"이 휴대폰에서만 알림 테스트",v->{
   if(!Poll.enabled(this)){toast("먼저 앱과 휴대폰에서 알림을 켜 주세요.");return;}
   Poll.notifyUser(this,"local-preview-"+Poll.channel(this),"채용노트 · 알림 테스트","누르면 임상영양사 공고 목록이 열립니다. 실제 모집 공고가 아닙니다.");
  });
  String error=diag.getString("pushError","");
  String sub=diag.getBoolean("pushReady",false)?"FCM 구독 완료":error.isEmpty()?"FCM 구독 대기":error;
  pad(text(list,!Poll.enabled(this)?"알림 꺼짐":sub+"\n"+(diag.getBoolean("backupReady",false)?"보조 조회 · 15분 주기 요청":"보조 조회 예약 실패")+
    "\n최근 보조 조회  "+receipt(diag.getLong("backupAt",0)),15,ink,true),4,10);
  long until=Poll.prefs(this).getLong("trialUntil",0);
  if(until>System.currentTimeMillis()){
   String code=Poll.prefs(this).getString("trialCode","");
   pad(text(list,"이 기기 테스트 코드  "+code+"\n"+stamp(until)+"까지 유효 · 한국 시간",16,ink,true),4,10);
   action(list,"코드 취소",v->{Poll.prefs(this).edit().remove("trialUntil").remove("trialCode").apply();draw();});
  }else action(list,"이 기기 테스트 코드 만들기",v->{
   if(!Poll.enabled(this)){toast("먼저 알림을 켜 주세요.");return;}
   String code=UUID.randomUUID().toString().replace("-","").substring(0,12);
   Poll.prefs(this).edit().putString("trialCode",code).putLong("trialUntil",System.currentTimeMillis()+7200000L).apply();
   draw();
  });
  JSONArray runs=data.optJSONArray("runs");
  if(runs==null||runs.length()==0){card("수집 기록 대기 중","새로고침으로 서버에 저장된 기록을 가져오세요.",null);return;}
  pad(text(list,"최근 수집 · 한국 시간",15,ink,true),2,9);
  for(int i=0;i<Math.min(6,runs.length());i++){
   JSONObject r=runs.optJSONObject(i);String event=r.optString("event");
   card(stamp(r.optLong("time"))+"   "+("schedule".equals(event)?"예약 실행":"workflow_dispatch".equals(event)?"외부 요청":"push".equals(event)?"배포 실행":"기타 실행"),
    "목록 "+r.optInt("read")+"곳 · 본문 "+r.optInt("checked")+"건 · 미확인 "+r.optInt("skipped")+"건\n임상영양사 "+r.optInt("matches")+"건",null);
  }
  pad(text(list,"읽은 본문 예시 · 알림 대상과 별도",15,ink,true),2,9);
  for(int i=0;i<sites.length();i++){
   JSONObject site=sites.optJSONObject(i);JSONArray examples=site.optJSONArray("samples");
   if(examples!=null)for(int j=0;j<examples.length();j++){
    JSONObject r=examples.optJSONObject(j);
    card(site.optString("name")+"  ↗",r.optString("title"),r.optString("url"));
   }
  }
 }
 void draw(){
  bell.setText(Poll.enabled(this)?"알림 끄기":"알림 켜기");refresh.setText(loading?"조회 중":"새로고침");
  JSONObject feed=Poll.read(this);JSONArray sites=feed.optJSONArray("sites");
  if(sites==null)sites=new JSONArray();
  list.removeAllViews();String q=query.getText().toString().trim();int count=0,issues=0;
  for(int i=0;i<sites.length();i++){
   JSONObject site=sites.optJSONObject(i);String name=site.optString("name"),s=site.optString("status");
   if(!s.equals("첫 화면 조회")&&!s.equals("후보 발견"))issues++;
   int skip=site.optInt("skipped");
   if(all&&name.contains(q))card(name+"   ↗",s+(site.has("checked")?" · 본문 "+site.optInt("checked")+"건":"")+(skip>0?"  ·  미확인 "+skip+"건":""),site.optString("source",site.optString("url")));

   JSONArray rows=site.optJSONArray("rows");if(rows==null)continue;
   for(int j=0;j<rows.length();j++){
    JSONObject r=rows.optJSONObject(j);if(!r.optBoolean("clinical")||r.optLong("expiresAt",Long.MAX_VALUE)<=System.currentTimeMillis())continue;count++;
    String t=r.optString("title");
    String link=Poll.detail(site,r);
    if(!all&&!logs&&(name+t).contains(q)){
     LinearLayout row=box(list,false);bg(row,white,16);pad(row,16,15);
     text(row,name,14,green,true);gap(row,5);text(row,t,16,ink,true);
     gap(row,7);text(row,period(r),14,muted,false);gap(row,12);
     if(link==null)text(row,"상세 링크 미확인",13,muted,false);
     else{
      TextView button=action(row,"공고 확인  ↗",v->{
       try{startActivity(Poll.open(this,link));}catch(Exception e){toast("브라우저를 열 수 없어요.");}
      });
      button.setTextColor(white);bg(button,green,12);
      button.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
      button.setContentDescription(name+" "+t+" 공고 확인");
     }
     gap(list,10);
    }
   }
  }
  posts.setText("임상영양사 "+count);hospitals.setText("기관  "+sites.length());
  for(TextView tab:new TextView[]{posts,hospitals,history}){
   boolean selected=tab==(logs?history:all?hospitals:posts);bg(tab,selected?green:white,12);tab.setTextColor(selected?white:green);
  }
  query.setVisibility(logs?View.GONE:View.VISIBLE);
  long t=feed.optLong("time");boolean stale=t>0&&System.currentTimeMillis()-t>1500000;
  String stamp=stamp(t);
  headline.setText(t==0?"첫 조회 준비 중":sites.length()+"개 기관 등록   ·   "+issues+"곳 확인 필요");
  if(!all&&!logs)headline.setText("접수 마감까지 표시 · 한국 시간 기준");
  JSONArray runs=feed.optJSONArray("runs");
  JSONObject last=runs==null?null:runs.optJSONObject(0);
  status.setTextColor(failed||stale?0xffa23d12:muted);
  status.setText((failed?"연결 실패  ·  ":"")+(t==0?"저장된 목록 없음":"최근 수집  "+stamp+" KST"+(stale?"  ·  수집 지연":""))+
   (last==null?"":"\n목록 "+last.optInt("read")+"곳 · 본문 "+last.optInt("checked")+"건 · 미확인 "+last.optInt("skipped")+"건"));
  if(logs)records(feed,sites);
  if(!logs&&!all&&t>0&&(failed||stale))card("현재 공고 유무를 확인할 수 없어요","이전 수집 결과입니다. 수집 기록에서 최근 실행을 확인하세요.",null);
  if(list.getChildCount()==0)card(t==0?(loading?"불러오는 중…":"공고를 가져오지 못했어요"):q.isEmpty()?"확인된 임상영양사 공고가 없어요":"검색 결과가 없어요",t==0?"네트워크 연결 후 다시 시도하세요.":q.isEmpty()?"기관별 현황에서 각 병원의 채용 페이지를 열 수 있어요.":"검색어나 선택한 탭을 확인해 주세요.",null);
  if(!logs)action(list,"알림 설정 · 수집 기록  →",v->{logs=true;all=false;draw();});
  pad(text(list,"첫 화면의 제목에 ‘임상영양사’가 포함된 공고를 모아요. 마감 시간이 없으면 마감일이 끝날 때까지 표시해요. 접수 여부는 원문을 확인해 주세요.",13,muted,false),4,12);
 }
}

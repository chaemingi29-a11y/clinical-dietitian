package kr.jobnote.dietitian;

import java.time.*;
import java.time.temporal.ChronoUnit;
import org.json.JSONObject;

final class RecruitmentPeriod {
 static String format(JSONObject row) {
  return format(row, LocalDateTime.now(ZoneId.of("Asia/Seoul")));
 }
 static String format(JSONObject row, LocalDateTime now) {
  String start=row.optString("startDate"), end=row.optString("deadline");
  String from=row.optString("startTime"), until=row.optString("endTime");
  try {
   LocalDate today=now.toLocalDate();
   LocalDate last=end.isEmpty()?null:LocalDate.parse(end);
   LocalDate first=start.isEmpty()?null:LocalDate.parse(start);
   boolean oneDay=last!=null && (last.equals(first) || (first==null &&
     row.optString("title").matches(".*(?:하루만\\s*접수|당일만\\s*접수).*")));
   if(oneDay) first=last;
   String prefix=oneDay?end+" 하루만 접수":first!=null&&last!=null?start+" ~ "+end:last!=null?end+" 마감":"";
   if(first!=null && (first.isAfter(today) || (first.equals(today)&&!from.isEmpty()&&now.toLocalTime().isBefore(LocalTime.parse(from))))) {
    long days=ChronoUnit.DAYS.between(today,first);
    String when=days==0?"오늘":days==1?"내일":start;
    String status=when+(from.isEmpty()?"":" "+from)+" 접수 시작"+(days>1?" · 시작까지 "+days+"일":"");
    return prefix.isEmpty()?status:prefix+" · "+status;
   }
   if(last==null)return row.optBoolean("open")?"채용 시까지":"접수기간 미확인 · 원문 확인";
   long days=ChronoUnit.DAYS.between(today,last);
   if(days<0 || (days==0&&!until.isEmpty()&&!now.toLocalTime().isBefore(LocalTime.parse(until))))return "접수 마감";
   if(days==0)return (oneDay?"오늘 하루만 접수":"오늘 마감")+(until.isEmpty()?"":" · "+until+" 마감");
   return prefix+" · "+(first==null?"":"접수 중 · ")+"마감까지 "+days+"일";
  } catch(DateTimeException invalid) {return "접수기간 미확인 · 원문 확인";}
 }
}

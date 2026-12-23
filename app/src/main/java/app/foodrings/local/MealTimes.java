package app.foodrings.local;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Local clock rules for three independently enabled reminders. */
final class MealTimes {
    static final int COUNT=3;
    static final long GRACE_MS=120*60_000L;
    static final String DEFAULTS="{\"hours\":4,\"slots\":["+ 
            "{\"on\":false,\"time\":\"09:30\"},{\"on\":false,\"time\":\"14:00\"},"+
            "{\"on\":false,\"time\":\"20:00\"}]}";
    final int hours;
    final boolean[] enabled=new boolean[COUNT];
    final int[] minutes=new int[COUNT];

    MealTimes(String json) throws JSONException {
        if(json==null || json.length()>512)throw new JSONException("Invalid settings");
        JSONObject in=new JSONObject(json);
        hours=in.getInt("hours");
        JSONArray slots=in.getJSONArray("slots");
        if(hours<2||hours>4||slots.length()!=COUNT)throw new JSONException("Invalid window");
        for(int i=0;i<COUNT;i++){
            JSONObject s=slots.getJSONObject(i);
            enabled[i]=s.getBoolean("on");
            minutes[i]=minute(s.getString("time"));
            if(minutes[i]<0)throw new JSONException("Invalid time");
        }
    }
    boolean active(){for(boolean on:enabled)if(on)return true;return false;}

    static int minute(String clock){
        if(clock==null||!clock.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"))return -1;
        return Integer.parseInt(clock.substring(0,2))*60 + Integer.parseInt(clock.substring(3,5));
    }
    private ZonedDateTime forDate(int i,LocalDate date,ZonedDateTime now){
        return date.atTime(LocalTime.of(minutes[i]/60,minutes[i]%60)).atZone(now.getZone());
    }
    long next(int i,ZonedDateTime now){
        ZonedDateTime due=forDate(i,now.toLocalDate(),now);
        if(!due.isAfter(now))due=forDate(i,now.toLocalDate().plusDays(1),now);
        return due.toInstant().toEpochMilli();
    }
    boolean due(int i,ZonedDateTime now,long scheduled){
        long age=now.toInstant().toEpochMilli()-scheduled;
        return enabled[i]&&age>=0&&age<GRACE_MS&&scheduled==forDate(i,now.toLocalDate(),now).toInstant().toEpochMilli();
    }
    boolean hasMeal(int i,JSONArray meals,ZonedDateTime now){
        int start=Math.max(0,minutes[i]-60*hours);
        int end=now.getHour()*60+now.getMinute();
        String day=now.toLocalDate().toString();
        for(int j=0;j<meals.length();j++){
            JSONObject meal=meals.optJSONObject(j);
            if(meal==null||!day.equals(meal.optString("date")))continue;
            int m=minute(meal.optString("time"));
            JSONArray foods=meal.optJSONArray("items");
            if(m>=start&&m<=end&&foods!=null&&foods.length()>0)return true;
        }
        return false;
    }
}

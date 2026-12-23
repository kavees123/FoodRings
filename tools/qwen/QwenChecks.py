"""Host checks for the Android model manager. All network calls stay disabled.
Optionally set QWEN_GGUF and QWEN_JNI_DIR to exercise a complete import and local reply.
"""
import os, subprocess, tempfile
from pathlib import Path
pkg="app.foodrings.local"
src=Path(__file__).resolve().parents[2]/"app/src/main/java/app/foodrings/local/Qwen.java"
mocks={
"android.content.Context":"public class Context {}",
"android.os.Process":"public class Process {public static final int THREAD_PRIORITY_BACKGROUND=10; public static void setThreadPriority(int i){}}",
"android.net.Uri":"""public class Uri { public String host;
public Uri(String h){host=h;} public String getScheme(){return "content";}
public String getAuthority(){return host;} }""",
"android.content.Intent":"""public class Intent {
 public static final String CATEGORY_OPENABLE="",EXTRA_LOCAL_ONLY="",ACTION_OPEN_DOCUMENT="";
 public android.net.Uri u;
 public Intent(String host){u=new android.net.Uri(host);}
 public Intent setType(String s){return this;} public Intent addCategory(String c){return this;}
 public Intent putExtra(String k,boolean value){if(!value)throw new Error();return this;}
 public android.net.Uri getData(){return u;}
}""",
"android.app.Activity":"""public class Activity extends android.content.Context {
 public static final int RESULT_OK=-1;
 public java.io.File getNoBackupFilesDir(){return new java.io.File(".");}
 public boolean isFinishing(){return false;} public void runOnUiThread(Runnable r){r.run();}
 public void startActivityForResult(android.content.Intent i,int request){}
 public Activity getContentResolver(){return this;}
 public String path;
 public java.io.InputStream openInputStream(android.net.Uri u)throws Exception{
   if(path!=null)return new java.io.FileInputStream(path);
   return new java.io.ByteArrayInputStream(new byte[300]);
 }
}""",
"org.json.JSONObject":"""public class JSONObject {
 StringBuilder value=new StringBuilder();
 public JSONObject put(String k,Object v){value.append(k).append("=").append(v).append(";");return this;}
 public String toString(){return value.toString();}
}""",
pkg+".PrivacyLog":"""class PrivacyLog{
 static boolean offline(){return true;}static long permit(){return -1;}static boolean allowed(long i){return false;}
 static Ticket start(Object h,String k,String s,long token){throw new AssertionError("Unexpected network");}
 static class Ticket implements AutoCloseable{ void check(){} void success(){} public void close(){} }
}""",
pkg+".Verify":"""import java.util.concurrent.*;
import java.net.URL;
import java.io.File;
import android.app.Activity;
import android.content.Intent;
public class Verify{
 static final BlockingQueue<String> events=new LinkedBlockingQueue<>();
 static void check(boolean value){if(!value)throw new AssertionError();}
 static String expect(String expected)throws Exception{
  for (;;) {
   String row=events.poll(160,TimeUnit.SECONDS);
   check(row!=null);
   if(row.contains("busy=true;"))continue;
   if(!row.contains(expected))throw new AssertionError(row);
   return row;
  }
 }
 public static void main(String[] args)throws Exception{
  for (String url:new String[]{"https://huggingface.co/","https://cas-bridge.xethub.hf.co/model"})
   check(Qwen.trusted(new URL(url)));
  for (String url:new String[]{"http://huggingface.co/","https://example.com/","https://fakehf.co/","https://example.com@huggingface.co/","https://hf.co:1234/"})
   check(!Qwen.trusted(new URL(url)));
  Activity a=new Activity();
  Qwen q=new Qwen(a, events::add);
  check(q.status().contains("ready=false;"));
  q.action("download");expect("Downloads are off");
  q.ask("What did I eat?",1);expect("Download or import");
  q.action("import");q.selected(-1,new Intent("third.party"));expect("Internal storage");
  q.action("import");q.selected(0,null);expect("cancelled");
  q.action("import");q.selected(-1,new Intent("com.android.externalstorage.documents"));
  expect("Incomplete or different file");
  check(new File(".").listFiles((d,n)->n.endsWith(".part")).length==0);
  if(args.length==1){
    a.path=args[0];
    q.action("import");q.selected(-1,new Intent("com.android.externalstorage.documents"));
    expect("Qwen verified"); check(q.status().contains("ready=true;"));
    q.ask("How many calories in a chicken rice bowl at Maple Grill?",4);
    String answer=expect("stage=result;");
    check(answer.contains("token=4;")&&answer.contains("kcal"));
    System.out.println(answer);
    q.ask("Give me two meal ideas",5);
    Thread.sleep(800);
    q.action("cancel");expect("task cancelled");
  }
  q.action("remove");expect("Local model removed");check(q.status().contains("ready=false;"));
  q.close();
  System.out.println("Qwen checks passed.");
 }
}"""
}
with tempfile.TemporaryDirectory() as temp:
    d=Path(temp)
    sources=[str(src)]
    for name,txt in mocks.items():
        f=d/(name.rsplit(".",1)[1]+".java")
        f.write_text("package "+name.rsplit(".",1)[0]+";\n"+txt)
        sources.append(str(f))
    subprocess.run(["java","com.sun.tools.javac.Main","-d",str(d),*sources],check=True,cwd=d)
    opts=[str(Path(os.environ["QWEN_GGUF"]).resolve())] if os.environ.get("QWEN_GGUF") else []
    jni=Path(os.environ.get("QWEN_JNI_DIR",temp)).resolve()
    subprocess.run(["java","-Djava.library.path="+str(jni),"-cp",str(d),pkg+".Verify",*opts],check=True,cwd=d)

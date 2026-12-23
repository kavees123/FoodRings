"""Test network privacy controls offline with JDK 17+ and the Android JSON jar."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess

HERE = Path(__file__).resolve().parent
CODE = HERE.parents[1] / "app/src/main/java/app/foodrings/local"
JAR = Path(os.environ["ANDROID_JSON"]).resolve(strict=True)

# Keep production policy, audit and connection lifecycle logic intact. Only the
# preferences and platform facade are replaced, in a private temporary folder.
STUBS = {
    "Context": """
public class Context {
    public static final int MODE_PRIVATE = 0;
    public Context getApplicationContext(){return this;}
    private final java.util.Map<String,SharedPreferences> data = new java.util.HashMap<>();
    public SharedPreferences getSharedPreferences(String name,int mode) {
        return data.computeIfAbsent(name,key -> new SharedPreferences());
    }
}""",
    "SharedPreferences": """
public class SharedPreferences {
    final java.util.Map<String,Object> data = new java.util.HashMap<>();
    public String getString(String key,String d){return (String)data.getOrDefault(key,d);}
    public boolean getBoolean(String key,boolean d){return (boolean)data.getOrDefault(key,d);}
    public int getInt(String key,int d){return (int)data.getOrDefault(key,d);}
    public long getLong(String key,long d){return (long)data.getOrDefault(key,d);}
    public Editor edit(){return new Editor();}
    public class Editor{
        public Editor putBoolean(String k,boolean v){data.put(k,v);return this;}
        public Editor putString(String k,String v){data.put(k,v);return this;}
        public Editor putLong(String k,long v){data.put(k,v);return this;}
        public Editor putInt(String k,int v){data.put(k,v);return this;}
        public Editor remove(String k){data.remove(k);return this;}
        public void apply(){}
        public boolean commit(){return true;}
    }
}"""
}
with TemporaryDirectory() as host:
    out = Path(host)
    for name, text in STUBS.items():
        (out / (name + ".java")).write_text("package android.content;\n" + text, encoding="utf-8")
    files = list(out.glob("*.java")) + [HERE / "PrivacyChecks.java"]
    files += [CODE / (part + ".java") for part in ("PrivacyLog", "FoodNetwork", "RestaurantSearch", "FoodLookup", "PhotoSearch")]
    files += [HERE.parent / path for path in ("network/NetworkChecks.java","lookup/FoodLookupChecks.java",
                                             "restaurant/RestaurantSearchTest.java","scan/PhotoSearchTest.java")]
    subprocess.run(["java","com.sun.tools.javac.Main","-proc:none","-encoding","UTF-8",
                    "-cp",str(JAR),"-d",host,*map(str, files)], cwd=host, check=True)
    for name in ("PrivacyChecks","NetworkChecks","FoodLookupChecks","RestaurantSearchTest","PhotoSearchTest"):
        extra = [str(CODE.parents[3] / "assets/scan-labels.tsv")] if name=="PhotoSearchTest" else []
        subprocess.run(["java","-cp",host+os.pathsep+str(JAR),"app.foodrings.local."+name,*extra],
                       cwd=host,check=True,timeout=30)

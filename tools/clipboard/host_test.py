"""Run ANDROID_JSON=/path/to/android-json.jar python3 tools/clipboard/host_test.py with JDK 17+."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
CODE = HERE.parents[1] / "app/src/main/java/app/foodrings/local"
JAR = Path(os.environ["ANDROID_JSON"]).resolve(strict=True)

# The stubs intentionally expose no HTML, URI, intent or coercion accessors.
STUBS = {
    "Context": """
public class Context {
    public ClipboardManager manager=new ClipboardManager();
    public <T> T getSystemService(Class<T> type){return type.cast(manager);}
}""",
    "ClipboardManager": """
public class ClipboardManager {
    public ClipDescription desc;
    public ClipData clip;
    public int descriptions, reads;
    public boolean blocked;
    public ClipDescription getPrimaryClipDescription(){descriptions++;return desc;}
    public ClipData getPrimaryClip(){reads++;if(blocked)throw new SecurityException();return clip;}
}""",
    "ClipDescription": """
public class ClipDescription {
    private final String[] types;
    public ClipDescription(String... types){this.types=types;}
    public int getMimeTypeCount(){return types.length;}
    public String getMimeType(int i){return types[i];}
}""",
    "ClipData": """
public class ClipData {
    private final ClipDescription desc;
    private final CharSequence value;
    public ClipData(ClipDescription desc,CharSequence value){this.desc=desc;this.value=value;}
    public ClipDescription getDescription(){return desc;}
    public int getItemCount(){return 1;}
    public Item getItemAt(int i){if(i!=0)throw new AssertionError();return new Item();}
    public class Item {public CharSequence getText(){return value;}}
}"""
}
with TemporaryDirectory() as host:
    out = Path(host)
    for name, text in STUBS.items():
        (out / (name + ".java")).write_text("package android.content;\n" + text, encoding="utf-8")
    files = list(out.glob("*.java")) + [HERE / "ClipboardChecks.java", CODE / "ClipboardAnswer.java"]
    subprocess.run(["java","com.sun.tools.javac.Main","-proc:none","-encoding","UTF-8",
                    "-cp",str(JAR),"-d",host,*map(str,files)], check=True)
    subprocess.run(["java","-ea","-cp",host+os.pathsep+str(JAR),"app.foodrings.local.ClipboardChecks"],
                   check=True,timeout=30)

package app.foodrings.local;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
/** Only the exact temporary camera output can be accessed via a time-limited URI grant. */
public final class Capture extends ContentProvider {
    static final Uri URI=Uri.parse("content://app.foodrings.ai.capture/image.jpg");
    static File file(Context c){return new File(c.getCacheDir(),"capture.jpg");}
    public boolean onCreate(){return true;}
    public String getType(Uri u){return URI.equals(u)?"image/jpeg":null;}
    public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
        if(!URI.equals(u))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(getContext()),ParcelFileDescriptor.parseMode(mode));
    }
    public Cursor query(Uri u,String[] projection,String selection,String[] args,String order){
        if(!URI.equals(u))return null;
        if(projection==null)projection=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor c=new MatrixCursor(projection,1); MatrixCursor.RowBuilder r=c.newRow();
        for(String key:projection) r.add(OpenableColumns.SIZE.equals(key)?file(getContext()).length():OpenableColumns.DISPLAY_NAME.equals(key)?"image.jpg":null);
        return c;
    }
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int delete(Uri u,String s,String[] a){return 0;}
    public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
}

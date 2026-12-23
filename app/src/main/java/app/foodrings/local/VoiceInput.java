package app.foodrings.local;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * One explicit microphone tap, one utterance. All operations except available()
 * run on the main thread. The optional system on-device recognizer is required.
 * Never switch to a network-backed recognizer or save audio.
 */
final class VoiceInput {
    static final int REQUEST=786;
    private static final String UNAVAILABLE="On-device speech is unavailable. Type your meal instead.";
    private static final String PERMISSION="Microphone access is off. Type your meal or allow the microphone for voice logging.";
    private static final String INTERRUPTED="Voice input stopped. Tap the microphone again or type your meal.";
    private static final String EMPTY="No words recognized. Try speaking again or type your meal.";
    private final MainActivity host;
    private final Consumer<String> listener;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private int awaiting;
    private boolean prompting;
    private Session current;

    VoiceInput(MainActivity host,Consumer<String> listener){
        this.host=host;
        this.listener=listener;
    }
    static boolean available(Context ctx){
        if(Build.VERSION.SDK_INT<31)return false;
        try{return SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);}
        catch(RuntimeException|LinkageError unavailable){return false;}
    }
    private boolean granted(){
        return host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;
    }
    private boolean active(){
        return !host.isFinishing()&&!host.isDestroyed()&&MainActivity.isViewing(host)&&host.hasWindowFocus();
    }
    void start(int token){
        if(token<=0)return;
        if(prompting){awaiting=0;notifyUi(token,"error",PERMISSION);return;}
        close();
        if(!active()){notifyUi(token,"error",INTERRUPTED);return;}
        if(!available(host)){notifyUi(token,"error",UNAVAILABLE);return;}
        awaiting=token;
        if(!granted()){
            prompting=true;
            try{host.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},REQUEST);}
            catch(RuntimeException failure){permission(false);}
        }else resume();
    }
    void permission(boolean allowed){
        prompting=false;
        if(awaiting==0)return;
        if(!allowed||!granted()){
            int token=awaiting;awaiting=0;
            notifyUi(token,"error",PERMISSION);
        } else {
            // Permission results can precede onResume or window focus.
            resume();
        }
    }
    void resume(){
        if(awaiting==0||prompting||!active())return;
        int token=awaiting;awaiting=0;
        if(!granted()){notifyUi(token,"error",PERMISSION);return;}
        current=new Session(token);
        current.begin();
    }
    void pause(){
        if(current!=null)current.fail(INTERRUPTED);
        if(!prompting&&awaiting!=0){
            int token=awaiting;awaiting=0;
            notifyUi(token,"error",INTERRUPTED);
        }
    }
    void stop(int token){
        if(current!=null&&current.token==token)current.stop();
        if(token>0&&awaiting==token){awaiting=0;notifyUi(token,"error",INTERRUPTED);}
    }
    void cancel(int token){
        if(awaiting==token)awaiting=0;
        if(current!=null&&current.token==token)current.release();
    }
    void close(){
        awaiting=0;
        if(current!=null)current.release();
    }
    private void notifyUi(int token,String stage,String detail){
        try{
            JSONObject msg=new JSONObject().put("token",token).put("stage",stage);
            if(detail!=null)msg.put("result".equals(stage)?"text":"message",detail);
            listener.accept(msg.toString());
        }catch(JSONException ignored){}
    }

    private final class Session implements RecognitionListener {
        private final int token;
        private final Runnable timeout=()->fail("Voice input timed out. Try again or type your meal.");
        private SpeechRecognizer engine;
        private boolean processing;
        Session(int token){this.token=token;}
        void begin(){
            if(Build.VERSION.SDK_INT<31){fail(UNAVAILABLE);return;}
            try{
                engine=SpeechRecognizer.createOnDeviceSpeechRecognizer(host);
                engine.setRecognitionListener(this);
                Intent request=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS,false)
                        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
                timer.postDelayed(timeout,22000);
                engine.startListening(request);
            }catch(RuntimeException|LinkageError failure){fail(UNAVAILABLE);}
        }
        void stop(){
            if(current!=this||processing)return;
            try{onEndOfSpeech();engine.stopListening();}
            catch(RuntimeException failure){fail(INTERRUPTED);}
        }
        void release(){
            if(current!=this)return;
            current=null;
            timer.removeCallbacks(timeout);
            if(engine!=null){
                try{engine.cancel();}catch(RuntimeException ignored){}
                try{engine.destroy();}catch(RuntimeException ignored){}
                engine=null;
            }
        }
        void fail(String message){
            if(current!=this)return;
            release();notifyUi(token,"error",message);
        }
        @Override public void onReadyForSpeech(Bundle details){
            if(current!=this||processing)return;
            if(!active()){fail(INTERRUPTED);return;}
            notifyUi(token,"listening",null);
        }
        @Override public void onEndOfSpeech(){
            if(current!=this||processing)return;
            processing=true;
            timer.removeCallbacks(timeout);
            timer.postDelayed(timeout,10000);
            notifyUi(token,"processing",null);
        }
        @Override public void onResults(Bundle result){
            if(current!=this)return;
            if(!active()){fail(INTERRUPTED);return;}
            String words="";
            try{
                ArrayList<String> options=result.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if(options!=null&&!options.isEmpty())words=options.get(0).trim();
            }catch(RuntimeException invalid){fail(EMPTY);return;}
            if(words.isEmpty()){fail(EMPTY);return;}
            if(words.length()>1200){fail("Try a shorter description or type the food list.");return;}
            release();notifyUi(token,"result",words);
        }
        @Override public void onError(int code){
            switch(code){
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:fail(PERMISSION);break;
                case SpeechRecognizer.ERROR_NO_MATCH:
                case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:fail(EMPTY);break;
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                    fail("Offline speech for this language is unavailable. Type your meal instead.");break;
                case SpeechRecognizer.ERROR_AUDIO:
                case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                    fail("The microphone is busy. Try again or type your meal.");break;
                default:fail(UNAVAILABLE);
            }
        }
        @Override public void onBeginningOfSpeech(){}
        @Override public void onRmsChanged(float rms){}
        @Override public void onBufferReceived(byte[] buffer){}
        @Override public void onPartialResults(Bundle result){}
        @Override public void onEvent(int event,Bundle details){}
    }
}

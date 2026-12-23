package app.foodrings.local;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Base64;
import org.json.JSONException;

/** Host-only adapter for the same pure retention code called by Android. */
public final class PrepareJournal {
    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(
            new InputStreamReader(System.in, StandardCharsets.UTF_8));
        String line;
        while ((line = in.readLine()) != null) {
            LocalDate day = LocalDate.parse(line.substring(0, 10));
            String raw = new String(Base64.getDecoder().decode(line.substring(11)),
                                    StandardCharsets.UTF_8);
            try {
                String value = JournalRetention.prepare(raw, day);
                System.out.println(Base64.getEncoder().encodeToString(
                    value.getBytes(StandardCharsets.UTF_8)));
            } catch (JSONException invalid) {
                System.out.println("!");
            }
        }
    }
}

package app.foodrings.local;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;

/** Host smoke tests. Optionally pass a Tesseract TSV path to replay its word boxes. */
public final class ScreenshotOcrTest {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    private static String replay(String file) throws IOException {
        ScreenshotOcr.Layout layout = new ScreenshotOcr.Layout();
        boolean para = false, line = false;
        for (String row : Files.readAllLines(Paths.get(file))) {
            String[] cell = row.split("\t", 12);
            if (cell[0].equals("3")) para = true;
            if (cell[0].equals("4")) line = true;
            if (!cell[0].equals("5")) continue;
            int x = Integer.parseInt(cell[6]), width = Integer.parseInt(cell[8]);
            layout.add(cell[11], x, x + width, Integer.parseInt(cell[9]), line, para);
            para = line = false;
        }
        return layout.toString();
    }

    public static void main(String[] args) throws IOException {
        if (args.length == 1) {
            System.out.println(replay(args[0]));
            return;
        }
        ScreenshotOcr.Layout layout = new ScreenshotOcr.Layout();
        layout.add("Plain", 0, 60, 20, true, true);
        layout.add("yogurt", 72, 150, 22, false, false);
        layout.add("Nutrient", 0, 80, 22, true, true);
        layout.add("Per", 200, 235, 21, false, false);
        layout.add("serving", 245, 335, 22, false, false);
        layout.add("Total", 0, 60, 18, true, false);
        layout.add("fat", 69, 100, 22, false, false);
        layout.add("4", 262, 280, 20, false, false);
        layout.add("g", 290, 310, 20, false, false);
        check(layout.toString().equals("Plain yogurt\n\nNutrient\tPer serving\nTotal fat\t4 g"));
        check(ScreenshotOcr.scale(480,800) == 2.0);
        check(ScreenshotOcr.scale(1800,2300) == 1.0);
        check(ScreenshotOcr.scale(1080,16000) * 16000 <= 3600);
        double factor = ScreenshotOcr.scale(4000,4000);
        check(16000000 * factor * factor <= 5000001);
        String full = new String(new char[11998]).replace('\0', 'A');
        check(ScreenshotOcr.limit(full + "\nX").equals(full + "\nX"));
        check(ScreenshotOcr.limit(full + "\n300 kcal").equals(full));
        check(ScreenshotOcr.limit(full + "300 kcal").isEmpty());
        System.out.println("ScreenshotOcr spacing, scaling and length checks passed");
    }
}

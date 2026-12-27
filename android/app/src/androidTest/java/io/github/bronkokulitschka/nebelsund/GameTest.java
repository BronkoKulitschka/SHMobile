package io.github.bronkokulitschka.nebelsund;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Instrumentation;
import android.content.Intent;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Startet das Spiel in der echten WebView und prüft, was nur dort schiefgehen kann. */
@RunWith(AndroidJUnit4.class)
public class GameTest {
    private final Instrumentation device = InstrumentationRegistry.getInstrumentation();
    private MainActivity app;

    @Before
    public void start() throws Exception {
        app = (MainActivity) device.startActivitySync(new Intent(device.getTargetContext(), MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
        waitFor("!!window.NEBELSUND", "true");
    }

    private String js(String code) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> value = new AtomicReference<>();
        device.runOnMainSync(() -> app.web.evaluateJavascript(code, v -> { value.set(v); done.countDown(); }));
        assertTrue("keine Antwort: " + code, done.await(20, TimeUnit.SECONDS));
        return value.get();
    }

    private void waitFor(String code, String expected) throws Exception {
        String now = null;
        for (int i = 0; i < 120; i++) {
            now = js(code);
            if (expected.equals(now)) return;
            Thread.sleep(500);
        }
        assertEquals(code, expected, now);
    }

    @Test
    public void backOpensPauseAndContinues() throws Exception {
        js("NEBELSUND.startDrill('tutorial')");
        waitFor("document.getElementById('menu').hidden && document.getElementById('sheet').hidden", "true");
        device.runOnMainSync(app::back);
        waitFor("document.getElementById('sheet').hidden", "false");
        device.runOnMainSync(app::back);
        waitFor("document.getElementById('sheet').hidden", "true");
    }

    @Test
    public void storageAndLocalConnectionsWork() throws Exception {
        js("localStorage.setItem('test', '1')");
        assertEquals("\"1\"", js("localStorage.getItem('test')"));
        js("localStorage.removeItem('test')");
        assertEquals("true", js("isSecureContext && !!navigator.mediaDevices && !!window.RTCPeerConnection"));
        // Zwei Leitungen in derselben WebView finden zueinander, so wie zwei Handys im WLAN
        js("(async () => { const a = NET.createLink(), b = NET.createLink(); a.onopen = () => { window.linked = true; };"
                + "const offer = NET.decode(await a.invite(7)); await a.complete(NET.decode(await b.accept(offer))); })()"
                + ".catch((e) => { window.linked = String(e); })");
        waitFor("window.linked", "true");
    }
}

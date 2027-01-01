import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

// One screen: the next set as BEYOND words it, the rest counting down, one buzz at zero.
// The Instinct 3 Solar is 176 x 176 with two colours; its small round window sits in the top-right corner,
// so all text stays below it.
class BeyondSetView extends WatchUi.View {
    private const REST_UP = "Rest's up. ";
    private const TIME_UP = "Time.";

    private var _timer as Timer.Timer;
    private var _line as String? = null;
    private var _endsAt as Number? = null;
    private var _timed as Boolean = false;
    private var _done as Boolean = false;

    function initialize() {
        View.initialize();
        _timer = new Timer.Timer();
    }

    function onShow() as Void {
        _timer.start(method(:tick), 1000, true);
    }

    function onHide() as Void {
        _timer.stop();
    }

    // A rest from the phone replaces whatever is showing; "end" (SKIP REST, a removed set, the workout ending,
    // REST ALERT off) clears it.
    function apply(data as Dictionary) as Void {
        var op = data["op"];
        if ("end".equals(op)) {
            _line = null;
            _endsAt = null;
            _done = false;
        } else if ("rest".equals(op)) {
            var endsAt = data["endsAt"];
            if (endsAt instanceof Long) {
                endsAt = (endsAt as Long).toNumber();
            }
            if (!(endsAt instanceof Number)) {
                return;
            }
            _endsAt = endsAt;
            var line = data["line"];
            _timed = data["timed"] == true || (line instanceof String && (line as String).find(TIME_UP) == 0);
            _line = _timed ? null : nextSet(line);
            _done = remaining() <= 0;
        }
        WatchUi.requestUpdate();
    }

    // "Rest's up. Bench press, set 3 of 4, 185 for 8." -> "Bench press, set 3 of 4, 185 for 8."
    // "Rest's up." alone (his rest voice reads no set) or a timed set's "Time. ..." -> nothing.
    private function nextSet(raw) as String? {
        if (!(raw instanceof String)) {
            return null;
        }
        var text = raw as String;
        if (text.find(TIME_UP) == 0) {
            return null;
        }
        if (text.find(REST_UP) == 0) {
            text = text.substring(REST_UP.length(), text.length()) as String;
        } else if (text.find("Rest's up.") == 0) {
            return null;
        }
        return text.length() > 0 ? text : null;
    }

    private function remaining() as Number {
        if (_endsAt == null) {
            return 0;
        }
        return (_endsAt as Number) - Time.now().value();
    }

    function tick() as Void {
        if (_endsAt != null && !_done && remaining() <= 0) {
            _done = true;
            if (Attention has :vibrate) {
                Attention.vibrate([new Attention.VibeProfile(100, 600)]);
            }
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();

        if (_endsAt == null) {
            dc.drawText(w / 2, h / 2, Graphics.FONT_SMALL, "Log a set\nin TRAIN",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }

        // Start below the small round window in the top-right corner.
        var top = 66;
        if (WatchUi has :getSubscreen) {
            var sub = WatchUi.getSubscreen();
            if (sub != null) {
                var subY = sub.y;
                if (subY != null) {
                    top = (subY as Number) + sub.height + 2;
                }
            }
        }
        if (_line != null) {
            var fitted = Graphics.fitTextToArea(_line as String, Graphics.FONT_XTINY, w - 36, 48, true);
            if (fitted != null) {
                dc.drawText(w / 2, top, Graphics.FONT_XTINY, fitted as String, Graphics.TEXT_JUSTIFY_CENTER);
            }
        }

        // Number fonts draw only digits and ":", so the words at zero use a letter font.
        var left = remaining();
        if (_done || left <= 0) {
            dc.drawText(w / 2, 142, Graphics.FONT_LARGE, _timed ? "Time" : "Go",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        } else {
            var clock = (left / 60).format("%d") + ":" + (left % 60).format("%02d");
            dc.drawText(w / 2, 142, Graphics.FONT_NUMBER_MEDIUM, clock,
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }
}

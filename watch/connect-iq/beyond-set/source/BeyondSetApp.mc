import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.WatchUi;

// GRAYSON-WATCH-TEST-001: Health Bridge sends one message when a rest starts and one when it ends early.
// Message: a Dictionary with "op" ("rest" or "end"), "id" (the rest's id), "endsAt" (Unix seconds),
// "line" (the REST cue's line from BEYOND) and "timed" (true for a timed set).
class BeyondSetApp extends Application.AppBase {
    private var _view as BeyondSetView;

    function initialize() {
        AppBase.initialize();
        _view = new BeyondSetView();
    }

    function onStart(state as Dictionary?) as Void {
        Communications.registerForPhoneAppMessages(method(:onPhone));
    }

    function onPhone(msg as Communications.PhoneAppMessage) as Void {
        var data = msg.data;
        if (data instanceof Dictionary) {
            _view.apply(data);
        }
    }

    function getInitialView() {
        return [_view];
    }
}

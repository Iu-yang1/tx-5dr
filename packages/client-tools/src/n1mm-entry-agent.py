"""Bind a local Windows N1MM Entry Window to TX-5DR via UI Automation."""
import argparse
import json
import os
import re
import time
import urllib.request

NATIVE_KEYS = {"ENTER": "{ENTER}", "INSERT": "{INSERT}", "ALT_ENTER": "%{ENTER}",
               "SPACE": "{SPACE}", "TAB": "{TAB}", "YANK": "%y"}

ALLOWED_ACTIONS = {"STOP", "LOG", "WIPE", "MARK", "STORE", "SPOT", "RUN", "S&P"} | {
    "F" + str(i) for i in range(1, 13)
}


def request(base, token, update):
    data = json.dumps(update).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(
        base.rstrip("/") + "/cw/contest/entry/agent",
        data=data,
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=2) as resp:
        return json.load(resp)


def read_fields(call_control, zone_control):
    return {
        "call": re.sub(r"[^A-Z0-9/]", "", call_control.get_value().upper())[:20],
        "zone": re.sub(r"\D", "", zone_control.get_value())[:2],
    }


class EntryExecutor:
    """One-shot action fence. A failed transport acknowledgement never repeats a click."""

    def __init__(self):
        self.last_action = None

    def apply(self, pending, call_control, zone_control, buttons, now=None):
        rev = pending["revision"]
        action = pending.get("action")
        fields = pending["fields"]
        try:
            if pending["expiresAt"] <= (time.time() * 1000 if now is None else now):
                raise RuntimeError("Entry command expired")
            if action and rev == self.last_action:
                raise RuntimeError("Action already attempted; inspect N1MM")
            if action != "STOP":
                previous = read_fields(call_control, zone_control)
                if previous["call"] != fields["call"]:
                    call_control.set_edit_text(fields["call"])
                if previous["zone"] != fields["zone"]:
                    zone_control.set_edit_text(fields["zone"])
                if read_fields(call_control, zone_control) != fields:
                    raise RuntimeError("N1MM fields did not match requested values")
            if action:
                if action not in buttons:
                    raise RuntimeError("N1MM action control unavailable")
                self.last_action = rev
                button = buttons[action]
                if button.element_info.control_type == "RadioButton":
                    button.select()
                else:
                    button.invoke()
            return {"appliedRevision": rev}
        except Exception as exc:
            return {"appliedRevision": rev, "error": str(exc)[:400]}


class NativeKeyAction:
    """Invoke an explicit shortcut on the bound N1MM Entry window."""
    def __init__(self, window, keys):
        from types import SimpleNamespace
        self.window = window
        self.keys = keys
        self.element_info = SimpleNamespace(control_type="Button")

    def invoke(self):
        import ctypes
        from ctypes import wintypes
        from pywinauto import keyboard

        user32 = ctypes.windll.user32
        user32.GetForegroundWindow.restype = wintypes.HWND
        user32.GetAncestor.argtypes = (wintypes.HWND, wintypes.UINT)
        user32.GetAncestor.restype = wintypes.HWND
        expected = int(self.window.handle)
        if user32.GetAncestor(user32.GetForegroundWindow(), 2) != expected:
            self.window.set_focus()
        if user32.GetAncestor(user32.GetForegroundWindow(), 2) != expected:
            raise RuntimeError("N1MM Entry is not the foreground window")
        keyboard.send_keys(self.keys, pause=0.01)


def window_identity(window):
    return (window.process_id(), int(window.handle))


def select_entry_window(windows, title, exe, process_name, call_id=None, zone_id=None):
    """Resolve an Entry window by verified executable plus exact field IDs.

    A title is optional when the two known field AutomationIds are supplied.
    Unrelated N1MM windows and ambiguous matches are never selected by order.
    """
    matches = []
    for window in windows:
        if title and window.window_text() != title:
            continue
        try:
            if process_name(window.process_id()).casefold() != exe.casefold():
                continue
            if call_id and zone_id:
                resolve_controls(window, call_id, zone_id, {})
            matches.append(window)
        except (RuntimeError, OSError):
            continue
    if len(matches) != 1:
        raise RuntimeError("Exactly one matching N1MM Entry Window required; use --inspect or specify --title")
    return matches[0]


def find_window(title, exe, call_id=None, zone_id=None):
    from pywinauto import Desktop
    import psutil

    def process_name(pid):
        try:
            return psutil.Process(pid).name()
        except psutil.Error as exc:
            raise RuntimeError("Process exited during discovery") from exc

    return select_entry_window(Desktop(backend="uia").windows(), title, exe,
                               process_name, call_id, zone_id)


def resolve_controls(window, call_id, zone_id, action_ids):
    descendants = window.descendants()

    def edit(auto_id):
        items = [
            x for x in descendants
            if x.element_info.automation_id == auto_id and x.element_info.control_type == "Edit"
        ]
        if len(items) != 1:
            raise RuntimeError("Missing or ambiguous N1MM field: " + auto_id)
        return items[0]

    buttons = {}
    for name, auto_id in action_ids.items():
        items = [
            x for x in descendants if x.element_info.automation_id == auto_id
            and x.element_info.control_type in ("Button", "RadioButton")
        ]
        if len(items) == 1:
            buttons[name] = items[0]
    return edit(call_id), edit(zone_id), buttons


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--api", help="TX-5DR API base, including /api")
    ap.add_argument("--title", help="Optional exact N1MM Entry Window title; otherwise discover using field AutomationIds")
    ap.add_argument("--call-id")
    ap.add_argument("--zone-id")
    ap.add_argument("--exe", default="N1MMLogger.net.exe")
    ap.add_argument("--actions", help="JSON mapping native actions to N1MM AutomationIds")
    ap.add_argument("--inspect", action="store_true", help="List actual control names and IDs")
    ap.add_argument("--native-keys", action="store_true", help="Enable explicit native ESM keyboard shortcuts on the bound Entry window")
    ap.add_argument("--no-auth", action="store_true", help="Only for a server with authentication disabled")
    args = ap.parse_args()
    if args.inspect:
        from pywinauto import Desktop
        import psutil

        for window in Desktop(backend="uia").windows():
            try:
                if psutil.Process(window.process_id()).name().casefold() != args.exe.casefold():
                    continue
                if args.title and window.window_text() != args.title:
                    continue
                print("Window:", repr(window.window_text()), "PID:", window.process_id(),
                      "Handle:", int(window.handle))
                for control in window.descendants():
                    info = control.element_info
                    if info.control_type in ("Edit", "Button", "RadioButton"):
                        print(" ", info.control_type, repr(info.name), repr(info.automation_id))
            except (psutil.Error, RuntimeError, OSError):
                continue
        return
    if not (args.api and args.call_id and args.zone_id):
        ap.error("--api, --call-id and --zone-id are required; use --inspect to discover actual field IDs")
    if args.call_id == args.zone_id:
        ap.error("Call and zone AutomationIds must be different")
    token = os.environ.get("TX5DR_N1MM_TOKEN", "")
    if not token and not args.no_auth:
        ap.error("Set TX5DR_N1MM_TOKEN to an authorized operator session token")
    action_ids = {}
    if args.actions:
        with open(args.actions, encoding="utf-8") as stream:
            action_ids = json.load(stream)
    if not isinstance(action_ids, dict) or any(
        k not in ALLOWED_ACTIONS or not isinstance(v, str) or not v for k, v in action_ids.items()
    ):
        ap.error("Invalid action mapping")

    def controls():
        window = find_window(args.title, args.exe, args.call_id, args.zone_id)
        call_control, zone_control, buttons = resolve_controls(window, args.call_id, args.zone_id, action_ids)
        if args.native_keys:
            buttons.update({name: NativeKeyAction(window, keys) for name, keys in NATIVE_KEYS.items()})
        return window_identity(window), call_control, zone_control, buttons

    executor = EntryExecutor()
    acknowledged = None
    while True:
        try:
            identity, call_control, zone_control, buttons = controls()
            state = request(args.api, token, {
                "fields": read_fields(call_control, zone_control),
                "actions": list(buttons),
                **(acknowledged or {}),
            })
            acknowledged = None
            pending = state.get("pending")
            if pending and pending["expiresAt"] > time.time() * 1000:
                current_identity, call_control, zone_control, buttons = controls()
                if current_identity != identity:
                    acknowledged = {"appliedRevision": pending["revision"],
                                    "error": "N1MM Entry window changed during command"}
                else:
                    acknowledged = executor.apply(pending, call_control, zone_control, buttons)
            time.sleep(0.15)
        except KeyboardInterrupt:
            return
        except Exception as exc:
            print("N1MM Entry agent:", str(exc), flush=True)
            time.sleep(1)


if __name__ == "__main__":
    main()

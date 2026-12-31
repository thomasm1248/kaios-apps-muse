# Alarm Test — KaiOS 4.0 hosted app

Minimal test: can a **hosted** KaiOS app wake/interrupt Thomas's TCL Flip 4
(KaiOS 4.0) while it is asleep with the flip closed? This decides whether a
future task-reminder + wake-up alarm app is feasible via the KaiStore
test-device route (direct `appscmd` sideloading failed: `adb root` refused,
appscmd "missing package", SELinux blocks the debugger socket).

Local files only — nothing here is published or hosted yet.

## Files

- `index.html` — the whole UI (240×320, D-pad + soft keys, no touch).
  Left/Right adjust minutes (default 2; keys 1/2/5 jump), Enter or SoftLeft
  sets the alarm, Up/Down select a scheduled alarm, SoftRight cancels it.
  On fire: full-screen red ALARM screen, loud looping WebAudio square-wave
  beeps (no audio file), `navigator.vibrate` pattern; Enter/soft key stops.
  Falls back to an in-page timer if `navigator.b2g.alarmManager` is absent
  (e.g. previewing in a desktop browser) — that fallback does **not** wake
  a sleeping phone.
- `manifest.webmanifest` — KaiOS 3/4 PWA-style manifest. Standard fields
  (name, id, lang, start_url, icons, theme/background color, orientation)
  plus `b2g_features` with `permissions` (`alarms`, `desktop-notification`),
  a `serviceworker` registration entry, and alarm system-message
  declarations. Paths are relative so it can be hosted under a subpath.
- `sw.js` — service worker. Caches the app shell for offline use; receives
  the `alarm` system message (`onsystemmessage`), messages any open window,
  tries `clients.openWindow('index.html?alarm=1')`, and shows a persistent
  `requireInteraction` notification as fallback. Notification click
  focuses/opens the app and starts ringing.
- `icons/icon-{56,112,512}.png` — simple generated icons, each >512 bytes
  (KaiStore rejects smaller icon files).

## Key API choices (with sources)

- **Scheduling:** `navigator.b2g.alarmManager.add({date, data, ignoreTimezone})`,
  plus `getAll()` / `remove(id)` — KaiOS 3/4 replacement for
  `navigator.mozAlarms`. Alarms persist after reboot; expired alarms fire
  immediately on boot. (developer.kaiostech.com SFP 4.0 alarmManager docs;
  kaios.dev "Running in the Background on KaiOS")
- **Permission:** manifest permission name is `alarms`, allowed for PWA /
  hosted apps. `desktop-notification` is prompt-level for PWAs.
  (SFP 4.0 permission-change / permissions docs)
- **Delivery:** alarm fires as a system message named `alarm` (requires the
  `alarms` permission), dispatched to the app's service worker;
  `ServiceWorkerGlobalScope.onsystemmessage`, payload via `event.data.json()`.
  Subscribe from the manifest and/or at runtime via
  `registration.systemMessageManager.subscribe('alarm')` — this app does both.
  (SFP 4.0 SystemMessage API docs)
- **Opening UI:** KaiOS 3+ removed `Clients.openApp` in favor of standard
  `Clients.openWindow`. (KaiOS 3.0 overview; kaios.dev push-notifications guide)
- **Manifest shape:** PWA manifest with non-standard fields under
  `b2g_features` (`version`, `subtitle`, `permissions`, `developer`, …),
  required fields name/short_name, description, lang, id, theme_color,
  background_color, orientation, start_url, icons. (SFP 3.0 manifest docs —
  KaiOS 4.0 is architecturally the same as 3.0)

## Hosting requirements (when we get there)

- Public **HTTPS** origin (service workers + PWA install require it).
- Serve `manifest.webmanifest` with a manifest MIME type
  (`application/manifest+json`); older hosted-app docs specify
  `application/x-web-app-manifest+json` for `manifest.webapp` — verify which
  the portal accepts for `.webmanifest`.
- Keep `index.html`, `sw.js`, `manifest.webmanifest`, and `icons/` under one
  path; the service worker scope is that directory.
- A separate GitHub Pages repo keeps thomasmason.us untouched.

## KaiStore submission + test-device install

1. Create a free KaiOS developer account on the submission portal
   (developer.kaiostech.com) and accept the submission agreement.
2. Submit a new **hosted/PWA** app, giving the portal the manifest URL.
   App name ≤20 chars ("Alarm Test" is fine), subtitle ≤40 chars,
   description ≤220 chars; submit 56×56 and 112×112 icons.
3. In the portal, open **Test Device**, enter the Flip 4's IMEI
   (Settings > Device > Device Info, or dial `*#06#`).
4. Within ~5 minutes the app appears in the KaiStore **on that phone only**;
   install it like any store app. No public publication or review wait is
   needed for test installs. (Public publishing reportedly requires KaiAds
   monetization — avoid unless we decide to publish.)
5. Hosted content updates on the server show up on next launch; manifest
   changes (name/icon/permissions) need a new submission build.

## Test procedure

1. Install via Test Device (above), open Alarm Test.
2. Confirm the status line says "SW registered. Alarm API present."
   If it says "No Alarm API", stop — the hosted tier isn't getting it.
3. Leave minutes at 2, press Enter. Status should confirm the fire time and
   the alarm should appear in the list.
4. **Close the flip and leave the phone alone** (ideally unplugged).
5. At fire time, observe: Does it make sound? Vibrate? Light the outer
   screen? Show a notification? Open the app when you flip it open?
6. Press Enter to stop. Note exactly what happened — that result decides
   the real reminder/alarm app design.
7. Repeat once with the app closed (backed out) before closing the flip,
   and once after a reboot, since alarms are documented to persist.

## Known uncertainties — verify on device

- **Exact `b2g_features` schema for service worker / system messages.**
  The SFP 4.0 SystemMessage doc says to declare SW registration info and
  subscribed message names in the manifest, but its code examples don't
  render in text form. `serviceworker: {script_url, options}`,
  `messages: [{alarm: "./index.html"}]`, and `system_messages: ["alarm"]`
  here are best-effort declarations covering the documented shapes; the
  runtime `systemMessageManager.subscribe('alarm')` call is the documented
  alternative and may be the one that actually matters. If the portal or
  phone rejects the manifest, trim these fields first.
- **Sound with flip closed.** Waking the app ≠ waking Thomas. Whether
  WebAudio can start without a user gesture after a system-message wake,
  and at what volume/channel (alarm vs media), is unproven. The
  `audio-channel-alarm` permission exists but is privileged-tier, so a
  hosted app likely can't claim it.
- **Notification vs window open.** `clients.openWindow` from a system
  message may be blocked or may only queue behind the lock/closed flip;
  the persistent notification may end up being the real interrupt.
- **Notification permission prompt.** `desktop-notification` is
  prompt-level for PWAs; the first alarm may surface a permission prompt
  instead of ringing. Grant it during setup if asked.
- **`getAll()` return shape** (`id`, `date` types) is assumed from the
  2.5 API; the list UI tolerates Date objects or timestamps.
- **KaiAds requirement** applies to public publishing; whether test-device
  submission enforces it is unconfirmed.

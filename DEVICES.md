# One Mai across devices

Mai uses the MIT-licensed shared JavaScript behaviour, movement, physics, audio and pixel renderer in Electron and Android WebView. The private PC is the source of updates. GitHub is for source and builds only.

## Windows host

Use Node 24+, Git for Windows and npm. Run npm ci, then npm run build:sprites. Run npm run home:setup -- YOUR_PRIVATE_IPV4 once, then start or restart Mai with npm start. Reserve that LAN IP on your router. No public hostname, port forwarding or cloud account is necessary.

Keep %APPDATA%/mai0501/home/Mai.mai private. It contains a bearer credential and the public certificate for this installation. Transfer only this file directly to your own devices. Never share the home.key file. Only import a file generated on your trusted computer because the host supplies executable renderer code. The host listens on that LAN address using HTTPS on TCP 39451. Clients must be on the same trusted network, with access to this port. No automatic firewall changes. To revoke access, quit Mai, move the home folder outside the project, repeat setup and pair again. Also do this after an IP change or when the two-year certificate expires.

With Mai running from source, changes to src, scripts, devices or assets/mai trigger a Windows restart. Android and Mac check the private host roughly every two seconds while running and online. A new shared renderer, sprite sheet or shared behaviour triggers a reload. Clients retain their last downloaded runtime offline. Windows-specific code, native permissions, the Android service and Mac shell require rebuilding the affected app. Test edits before using them on your devices.

## Android 9 or newer

Install your own signed out/Mai.apk. From Mai choose Pair with my PC, select Mai.mai using the Android document picker, allow display over other apps, then Bring Mai out. Use the notification to stop. Tap, drag or flick Mai. The overlay receives input in its own small window only. Android audio starts muted. System screens can hide the overlay. When the screen is off, network checks pause.

Build with npm run build:android using JDK 21, Android SDK platform 35 and build-tools 35.0.0. Set JAVA_HOME and ANDROID_HOME. Back up the private .mai-signing folder in your home directory securely for future upgrades. CI produces test APKs with disposable signing keys. Do not install those over a personal build.

## Mac

On a Mac, run npm ci and npm start, or npm run build:mac -- arm64 (use x64 for Intel). GitHub Actions also builds both architectures. ZIP builds are ad-hoc signed, without Apple notarization. If macOS blocks the app, use the source build. Choose Life with Mai → Pair with Windows from the menu bar and select your own Mai.mai. Allow local network access if macOS requests it.

## Memory

First pairing adopts the Windows identity. Back up any existing local diary first. Paired devices exchange Mai's identity, hours, preferred spots, toy preferences, affection and recent diary events. Duplicate events are removed. Counters merge by maximum, so simultaneous activity can be undercounted. The latest touch selects transient state on the host. A live client keeps its own local screen position. Single presence is the default. Open Life with Mai → One Mai in the Windows tray to bring Mai here, send her to an awake paired device, or mirror her. Explicit desktop choices hold for a minute unless another device deliberately summons her. On Android, use Bring Mai here. Phone unlock and computer activity also prompt changes after a short hold. An awake phone can take over after 45 seconds of Windows inactivity. A sleeping or disconnected owner expires after seven seconds. In single mode, separated clients wait for the host to avoid two independent copies. Keep the host PC awake. Mirrored views follow one device’s pose and mood, with local movement and a small network delay. Network loss delays synchronization. The diary and pairing file are stored locally and should be treated as private files.


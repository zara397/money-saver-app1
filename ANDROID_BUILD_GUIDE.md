# Money Saver — Android APK Build Guide (Capacitor)

Aa project folder **PWA + Capacitor Android APK** mate fully ready che. Tamara app ma pehle thi j **Native LocalNotifications bridge** (`window.Capacitor.Plugins.LocalNotifications`) add karelu che, etle Android APK install karta j daily reminder alarm native Android notification tarike kaam karse!

## Option 1: GitHub Actions (No Android Studio / SDK Needed — Recommended)

1. Aa aakho `money-saver-app` folder GitHub repository ma push karo.
2. GitHub repo ma **Actions** tab open karo → **Build Android APK** workflow automatically run thase (athva **Run workflow** click karo).
3. Build complete thay etle **Artifacts** mathi **`MoneySaver-debug-apk`** download kari unzip karo.
4. `app-debug.apk` ne tamara Android phone ma copy karine install karo.

## Option 2: Local Machine Par Build Karvu (Node + Java 17 + Android Studio/SDK)

```bash
cd money-saver-app
bash scripts/build-android.sh
```

Output APK location:
```
android/app/build/outputs/apk/debug/app-debug.apk
```

### Included Capacitor Files
- `package.json` — Capacitor core, Android platform, LocalNotifications, StatusBar, SplashScreen
- `capacitor.config.json` — App ID `com.moneysaver.goaltracker`, Name `Money Saver`, Theme `#0d9f6e`
- `scripts/prepare-www.mjs` — Copies all offline web assets cleanly to `www/`
- `scripts/build-android.sh` — One-command local APK builder
- `.github/workflows/build-android-apk.yml` — Cloud APK build workflow

## Option 3: Instant Mobile Install (Without Building APK)

1. Phone browser ma aa app URL open karo (HTTPS athva local network).
2. Chrome menu (`⋮`) → **Add to Home screen / Install app** click karo.
3. Offline Service Worker (`sw.js`) sathe app seedha mobile app jem kaam karse!

## Privacy & PIN Lock Note
- **PIN Lock** 4-digit PIN ne salted SHA-256 hash tarike tamara device ma save kare che.
- Badha goals, auto-save rules, daily grid, ane transaction history 100% offline local storage ma rahe che.
- Settings mathi tame **JSON Backup Export/Import** ane **CSV Export** kari shako cho.

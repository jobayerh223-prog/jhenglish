# JH English – Android project

A small WebView app: it shows the offline web app in `assets/index.html`. Links to the movie-clip sites open in a second in-app screen (`PlayerActivity`); Back returns to the app.

- App name: **JH English** · package `com.jh.english` · version 1.0.0 · Android 7.0+
- Built without Android Studio: [Apktool](https://github.com/iBotPeaches/Apktool) assembles the project and [uber-apk-signer](https://github.com/patrickfav/uber-apk-signer) aligns and signs it.

## Build
```sh
KEYSTORE_PASS=choose-a-password ./build-apk.sh
```
The APK appears in `signed/`. The first run creates `jh-english.keystore`; **keep it private and backed up** – an update only installs over an existing install if it is signed with the same key. (`*.apk` and `*.keystore` are git-ignored on purpose.)

## Update the app inside
Rebuild the offline single-file web app from `../web-app` and replace `assets/index.html`, then build again.

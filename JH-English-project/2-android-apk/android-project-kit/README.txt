JH English – Android project
============================
App name : JH English        Package : com.jh.english        Version : 1.0.0
What it is: a full-screen WebView that shows the offline app (android-project/assets/index.html).
Movie-clip links open in a second in-app screen (PlayerActivity); Back returns to the app.

Rebuild:  ./build-apk.sh        (output: signed/JH-English-aligned-signed.apk)

IMPORTANT: keep jh-english.keystore. A new version of the app can only update an installed one
if it is signed with the same key. Password: jhenglish2026. For the Play Store, make your own key instead.

To change the app: rebuild android-project/assets/index.html from the web source, then run build-apk.sh.

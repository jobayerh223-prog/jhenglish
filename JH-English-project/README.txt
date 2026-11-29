JH ENGLISH - WHOLE PROJECT
==========================
English-Bangla learning app (Words Flash Cards) + Android APK + promo website.

1-web-app-source/        The web app: index.html + public/ (app.js, video.js, brand.css, data, fonts).
                         words-flash-cards-single-file.html = the whole app in ONE file (open it in any browser).
                         To run the source: npm install, then npm run dev
2-android-apk/
   JH-English.apk        Ready-to-install Android app (name JH English, package com.jh.english, v1.0.0, Android 7.0+).
   android-project-kit/  Android project (WebView app: android-project/), build-apk.sh, and jh-english.keystore.
                         KEEP THE KEYSTORE SAFE: updates of the app must be signed with the same key
                         (password is in the kit's README.txt). The offline app inside the APK is
                         android-project/assets/index.html.
3-website/
   static-site/          The promo website: upload this whole folder to any web host.
                         Download button -> JH-English.apk, "Learn online" buttons -> learn/index.html (the web app),
                         demo videos -> media/. index.html is plain HTML/CSS/JS and can be edited directly.
   website-single-page-version.html   The version used on the hosted page (download saved as a zip).
4-assets/                Logo, app icon, the 3 screen recordings used on the website, phone screenshots.

HOW THE PIECES FIT
  web app -> one offline file (assets/index.html inside the APK) -> APK (built with Apktool + apk signer)
  web app -> learn/index.html in the website -> "Learn online" buttons
  screen recordings (the real app in a phone-size browser) -> website demo section

NOTES
- Movie clips need internet and open PlayPhrase / Clip.Cafe / Yarn pages; they are not bundled in the app.
- The APK was assembled and its signature checked, but it was not tested on a physical Android phone.
- The helper scripts used to generate the website and the recordings were temporary and are not included.

# JH English

**Learn English the Bangla way.** An English ⇄ বাংলা learning app: word flashcards with Bangla meanings and examples, phrase practice, movie-phrase clips, progress tracking, a study timer and dark mode. The cards, phrases and progress work offline.

| | |
|---|---|
| Android app | `JH English` · package `com.jh.english` · v1.0.0 · Android 7.0+ |
| Website | `index.html` in the repo root – the home page (GitHub Pages) |
| Web learning app | `learn/index.html` – opened by the website's **Learn online** buttons |

> The APK file is **not stored in this repository**. Publish it as a **Release** (see below).

## Repository layout
```
index.html   The website's home page (plain HTML/CSS/JS) – this is what visitors see first
config.js    Optional: paste a custom APK link here
logo.png     Logo used by the website
media/       Screen recordings used on the website
learn/       The web learning app as one offline file (opened by "Learn online")
web-app/     Web app source (Vite shell + public/app.js, video.js, data, fonts)
android/     Android project (WebView app) + build-apk.sh
assets/      Logo, app icon, screen recordings, phone screenshots
.github/workflows/build-apk.yml   Optional cloud build of the APK
```

## Put it online in 4 steps
1. **Create a repository** on GitHub and upload the contents of this folder (drag and drop works: about 80 files, none over 25 MB; include the hidden `.github` and `.gitignore` too).
2. **Turn on the website:** *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)` → Save.* Your site's home page appears at `https://<you>.github.io/<repo>/`, and the learning app at `.../learn/`.
3. **Publish the APK:** *Releases → Draft a new release → tag `v1.0.0` → attach your APK **named exactly `JH-English.apk`** → Publish.*
4. **Done.** The website's **Download APK** button automatically links to `https://github.com/<you>/<repo>/releases/latest/download/JH-English.apk`. If you use another host, paste the full link into `config.js`.

After you publish a new APK, update the version, size and SHA-256 shown in the "Download" section of `index.html`.

## Build the APK
See [`android/README.md`](android/README.md). In short:
```sh
cd android && KEYSTORE_PASS=choose-a-password ./build-apk.sh
```
Or run the **Build APK** workflow from the repo's *Actions* tab (not run yet; add the repository secrets `KEYSTORE_BASE64` and `KEYSTORE_PASS` to keep the same signing key every time).

**Signing key:** `*.keystore` is git-ignored. Back it up privately – updates only install over an existing app if signed with the same key.

## Run the web app locally
```sh
cd web-app
npm install
npm run dev
```

## Notes
- Movie clips are streamed from third-party sites (PlayPhrase, Clip.Cafe, Yarn) and need internet; no clips are bundled.
- Word pictures and animated emoji are loaded from the web when online; offline the app shows plain emoji.

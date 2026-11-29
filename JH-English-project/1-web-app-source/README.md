<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/9bf2de59-550d-4fb3-ad5b-075612f2e903

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Phrase → Sentence | Video

The Phrase section now has a **Sentence | Video** switch (top of the phrase area).

- **Sentence** – the existing phrase flashcards (unchanged).
- **Video** – a Skiper-24-style colour list of every phrase in the selected category (category chips on top, or use the left sidebar). Scroll: the page colour follows the centred phrase. Click a phrase (or the draggable preview chip) to open movie-clip results for that phrase from **Clip.Cafe**, **PlayPhrase** and **Yarn**.

Files: `index.html` (markup), `public/video.js`, `public/video.css`, small hooks in `public/app.js`
(`phraseSubMode`, `setPhraseSubMode`, `renderPhraseVideoPage`, `window.PhraseBridge`).
The three sites have no public API, so each phrase is opened via their search URLs (see `SOURCES` in `video.js`).

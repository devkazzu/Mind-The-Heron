# Mind the Heron

A browser-playable koi pond game, packaged for Android with Capacitor.

## Run locally

```bash
npm ci
npm run dev
```

## Build for browser / GitHub Pages

```bash
npm ci
npm run build
```

The GitHub Actions workflow `.github/workflows/deploy-pages.yml` automatically builds and deploys the `dist/` folder to GitHub Pages when you push to `main` or `master`.

In the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. After the workflow succeeds, the game will be available at:

`https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPOSITORY/`

## Build Android APK

The workflow `.github/workflows/build-android.yml` builds a debug APK automatically on every push to `main` / `master`, or manually from **Actions → Build Android APK → Run workflow**.

Download `app-debug.apk` from the workflow run's **Artifacts** section.

App ID: `com.rjnx.mindtheheron`

For a Play Store release, create a signed release keystore and configure a separate signed-release workflow. The APK produced by this workflow is a debug/test APK, not a Play Store release.

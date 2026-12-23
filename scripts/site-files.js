// The files in the repo root that make up the site's identity: icons, logo,
// share image and manifest. Shared by build.js (copies them into dist-preview/)
// and make-dist.js (publishes them), so a new one is added in one place.
export const ICON_FILES = [
  'site.webmanifest',
  'favicon.ico', 'favicon.svg', 'favicon-16x16.png', 'favicon-32x32.png',
  'apple-touch-icon.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png',
  'logo.png', 'logo.svg', 'preview.png',
];

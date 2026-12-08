// Öffentliche Firebase-Web-App-Konfiguration der Festivalbörse.
// Alle Werte gehören zur selben Firebase-Web-App des Vereinsprojekts und
// werden über NEXT_PUBLIC_-Variablen zur Buildzeit eingebunden. Es sind
// öffentliche Client-Werte, keine Secrets – Dienstkontoschlüssel oder
// Admin-Zugangsdaten gehören hier nicht hinein.
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};

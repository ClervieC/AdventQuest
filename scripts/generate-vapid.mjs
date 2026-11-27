// Génère une paire de clés VAPID pour les notifications push (à faire une seule fois).
// La clé publique va dans EXPO_PUBLIC_VAPID_PUBLIC_KEY (.env + Vercel), la clé privée dans VAPID_PRIVATE_KEY (Vercel seulement).
// Usage : node scripts/generate-vapid.mjs
import webpush from 'web-push';

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log(`EXPO_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log('\nLa clé privée ne doit jamais être publiée (ni dans le code, ni dans une variable EXPO_PUBLIC_).');

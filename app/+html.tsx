import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

// Adresse publique du site : les aperçus de lien (WhatsApp, Messages...) exigent une adresse complète pour l'image
const SITE_URL = 'https://advent-quest.vercel.app';

// Page HTML racine de la version web (build statique, Vercel).
// Les icônes sont dans public/ (servies à la racine du site) et générées à partir de assets/images/logo.png.
const REGISTER_SERVICE_WORKER = `
if ('serviceWorker' in navigator && !/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}`;

// iPhone, appli ajoutée à l'écran d'accueil (même correctif que dans Epify) : juste après un lancement depuis
// l'icône, iOS donne une hauteur de fenêtre fausse (window.innerHeight, donc 100dvh) tant qu'on n'a rien fait
// défiler, ce qui laissait une bande vide sous les onglets. En mode écran d'accueil, il n'y a aucune barre du
// navigateur : la fenêtre fait exactement la taille de l'écran, on prend donc directement celle-ci.
// screen.width/height ne s'inversent pas en paysage sur iOS, d'où min/max. Seulement si la fenêtre occupe toute
// la largeur de l'écran (pas une fenêtre réduite sur iPad), sinon on garde 100dvh. Dans <head> : bon dès le 1er affichage.
const IOS_APP_HEIGHT = `
if (window.navigator.standalone) {
  (function () {
    var root = document.documentElement;
    function applyAppHeight() {
      var sw = screen.width;
      var sh = screen.height;
      var landscape = window.innerWidth > window.innerHeight;
      var fullWidth = landscape ? Math.max(sw, sh) : Math.min(sw, sh);
      var fullHeight = landscape ? Math.min(sw, sh) : Math.max(sw, sh);
      if (Math.abs(window.innerWidth - fullWidth) <= 1) {
        root.style.setProperty('--app-height', fullHeight + 'px');
        root.classList.add('app-height');
      } else {
        root.classList.remove('app-height');
      }
    }
    applyAppHeight();
    window.addEventListener('resize', applyAppHeight);
    window.addEventListener('orientationchange', applyAppHeight);
    window.addEventListener('pageshow', applyAppHeight);
  })();
}`;

// Deuxième moitié du correctif : iOS 26.0 a aussi un bug WebKit où la fenêtre ne dessine pas sa bande du bas
// tant que rien n'a défilé (corrigé par Apple dans Safari 26.1). Un tout petit défilement au chargement force
// le dessin. Ne surtout pas mettre html/body/#root en position: fixed : c'est ce qui déclenche ce bug
// (constaté dans Epify, et c'était le cas ici avant).
const IOS_REPAINT = `
if (window.navigator.standalone) {
  var nudgeViewport = function () {
    try {
      var prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'auto';
      window.scrollTo(0, 1);
      requestAnimationFrame(function () {
        window.scrollTo(0, 0);
        document.body.style.overflow = prevOverflow;
      });
    } catch (e) {}
  };
  window.addEventListener('load', function () { requestAnimationFrame(nudgeViewport); });
  window.addEventListener('pageshow', nudgeViewport);
}`;

const FULL_HEIGHT_CSS = `
html, body { background-color: #0c1521; }
body { overflow: hidden; }
#root { display: flex; height: 100%; height: 100dvh; flex: 1; }
html.app-height, html.app-height body, html.app-height #root { height: var(--app-height); }
`;

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {/* maximum-scale=1 : l'iPhone ne zoome plus tout seul quand on touche un champ de saisie
            (pseudo, mot de passe, avis...). Le zoom à deux doigts reste possible sur iPhone. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>AdventQuest</title>
        <meta name="description" content="Calendrier de l'Avent interactif : 24 mini-jeux pour réparer le Cœur de Noël." />
        {/* Aperçu du lien partagé (défi, récap) dans WhatsApp, Messages, Discord... */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="AdventQuest" />
        <meta property="og:title" content="AdventQuest — relève le défi !" />
        <meta property="og:description" content="Calendrier de l'Avent interactif : 24 mini-jeux pour réparer le Cœur de Noël." />
        <meta property="og:url" content={SITE_URL} />
        {/* Bannière 1200 × 630 : public/og-image.jpg, générée par npm run generate:og */}
        <meta property="og:image" content={`${SITE_URL}/og-image.jpg`} />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="AdventQuest : calendrier de l'Avent, 24 mini-jeux pour réparer le Cœur de Noël" />
        <meta name="twitter:card" content="summary_large_image" />

        {/* Icônes : onglet du navigateur, favoris et écran d'accueil iPhone/iPad, Android */}
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />
        {/* Moteur des jeux Phaser : téléchargé en arrière-plan pour que le premier jeu s'ouvre vite */}
        <link rel="prefetch" href="/phaser.min.js" as="script" />
        {/* Appli gardée sur l'appareil pour s'ouvrir sans réseau (public/sw.js). Pas en local (localhost) :
            pendant le développement, on veut toujours le code tout frais. */}
        <script dangerouslySetInnerHTML={{ __html: REGISTER_SERVICE_WORKER }} />

        {/* Ajout à l'écran d'accueil sur iPhone : nom sous l'icône et barre d'état sombre */}
        <meta name="apple-mobile-web-app-title" content="AdventQuest" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        {/* Translucide : l'appli occupe tout l'écran, barre d'état comprise (les écrans laissent déjà la place
            de l'encoche et de la barre du bas grâce aux marges de sécurité). La hauteur est corrigée plus bas. */}
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content="#0c1521" />

        <ScrollViewStyleReset />
        {/* Fond sombre dès le premier affichage (pas de flash blanc), et la page à la hauteur exacte de l'écran :
            100dvh (zone réellement affichée, sans la barre d'outils de Safari), ou la taille de l'écran sur iPhone
            en mode écran d'accueil (voir IOS_APP_HEIGHT) */}
        <style dangerouslySetInnerHTML={{ __html: FULL_HEIGHT_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: IOS_APP_HEIGHT }} />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: IOS_REPAINT }} />
      </body>
    </html>
  );
}

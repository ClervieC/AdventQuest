jest.mock('./supabase', () => ({ supabase: {} }));

import { isIOS, needsInstall, urlBase64ToUint8Array } from './push';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

describe('urlBase64ToUint8Array', () => {
  it('décode une clé base64url sans remplissage', () => {
    // « ÿþý » en octets : ff fe fd → base64url « __79 »
    expect(Array.from(urlBase64ToUint8Array('__79'))).toEqual([255, 254, 253]);
    expect(Array.from(urlBase64ToUint8Array('AQ'))).toEqual([1]);
  });

  it('une clé VAPID publique fait 65 octets', () => {
    const key = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    expect(urlBase64ToUint8Array(key)).toHaveLength(65);
  });
});

describe('iPhone : écran d’accueil obligatoire', () => {
  it('reconnaît iPhone et iPad (même déguisé en Mac)', () => {
    expect(isIOS({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe(true);
    expect(isIOS({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe(true);
    expect(isIOS({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 })).toBe(false); // vrai Mac
    expect(isIOS({ userAgent: ANDROID, maxTouchPoints: 5 })).toBe(false);
  });

  it('demande l’ajout à l’écran d’accueil seulement sur iPhone dans Safari', () => {
    expect(needsInstall({ userAgent: IPHONE, maxTouchPoints: 5, standalone: false })).toBe(true);
    expect(needsInstall({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true })).toBe(false);
    expect(needsInstall({ userAgent: ANDROID, maxTouchPoints: 5, standalone: false })).toBe(false);
  });
});

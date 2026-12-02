/* Phare : serrure. PBKDF2-HMAC-SHA256 et AES-256-GCM via WebCrypto.
 * Le même fichier sert à l'usine (Node) pour chiffrer et au site pour déchiffrer.
 */
(function (racine) {
  'use strict';
  var Phare = racine.Phare = racine.Phare || {};

  /* Un code se compare sans accents, sans espaces, sans ponctuation, en majuscules. */
  function normaliserCode(texte) {
    return String(texte || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function subtle() { return racine.crypto && racine.crypto.subtle ? racine.crypto.subtle : null; }
  function disponible() { return !!subtle() && typeof racine.TextEncoder === 'function'; }

  function b64VersOctets(b64) {
    var bin = racine.atob(b64);
    var o = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i += 1) { o[i] = bin.charCodeAt(i); }
    return o;
  }
  function octetsVersB64(octets) {
    var vue = new Uint8Array(octets);
    var bin = '';
    for (var i = 0; i < vue.length; i += 0x8000) { bin += String.fromCharCode.apply(null, vue.subarray(i, i + 0x8000)); }
    return racine.btoa(bin);
  }

  function clef(code, sel, id, iterations) {
    var enc = new racine.TextEncoder();
    return subtle().importKey('raw', enc.encode(normaliserCode(code)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return subtle().deriveKey(
          { name: 'PBKDF2', salt: enc.encode(sel + ':' + id), iterations: iterations, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  function chiffrer(objet, code, sel, id, iterations) {
    var iv = racine.crypto.getRandomValues(new Uint8Array(12));
    return clef(code, sel, id, iterations).then(function (k) {
      return subtle().encrypt({ name: 'AES-GCM', iv: iv }, k, new racine.TextEncoder().encode(JSON.stringify(objet)));
    }).then(function (ct) { return { iv: octetsVersB64(iv), ct: octetsVersB64(ct) }; });
  }

  /* Rejette la promesse si le code est faux (l'authentification AES-GCM échoue). */
  function dechiffrer(paquet, code, sel, id, iterations) {
    return clef(code, sel, id, iterations).then(function (k) {
      return subtle().decrypt({ name: 'AES-GCM', iv: b64VersOctets(paquet.iv) }, k, b64VersOctets(paquet.ct));
    }).then(function (clair) { return JSON.parse(new racine.TextDecoder().decode(clair)); });
  }

  var api = { normaliserCode: normaliserCode, disponible: disponible, chiffrer: chiffrer, dechiffrer: dechiffrer };
  Phare.serrure = api;
  if (typeof module === 'object' && module && module.exports) { module.exports = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this);

const Auth = {
  garam() {
    return Utilities.getUuid();
  },

  hash(password, salt) {
    const pepper =
      PropertiesService.getScriptProperties().getProperty('PEPPER');
    return Utilities.base64Encode(
      Utilities.computeHmacSha256Signature(password + ':' + salt, pepper),
    );
  },

  samaAman(a, b) {
    a = String(a);
    b = String(b);
    if (a.length !== b.length) return false;
    let r = 0;
    for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  },

  sidik(token) {
    return Utilities.base64EncodeWebSafe(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token)),
    );
  },

  buatSesi(user) {
    const token =
      Utilities.getUuid().replace(/-/g, '') +
      Utilities.getUuid().replace(/-/g, '');
    CacheService.getScriptCache().put(
      'sesi:' + this.sidik(token),
      user.id,
      APP.SESI_DETIK,
    );
    return token;
  },

  pakai(token) {
    if (!token || String(token).length < 40) return null;
    const uid = CacheService.getScriptCache().get('sesi:' + this.sidik(token));
    if (!uid) return null;
    const user = Db.cari('users', 'id', uid);
    return user && user.aktif === '1' ? user : null;
  },

  akhiri(token) {
    CacheService.getScriptCache().remove('sesi:' + this.sidik(token));
  },

  publik(u) {
    return {
      id: u.id,
      nip: u.nip,
      nama: u.nama,
      jabatan: u.jabatan,
      role: u.role,
      peran: labelRole_(u.role),
    };
  },
};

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

  akhiri(token) {
    CacheService.getScriptCache().remove('sesi:' + this.sidik(token));
  },

  buatSesi(user) {
    const token =
      Utilities.getUuid().replace(/-/g, '') +
      Utilities.getUuid().replace(/-/g, '');
    CacheService.getScriptCache().put(
      'sesi:' + this.sidik(token),
      user.id + '|' + Date.now(),
      APP.SESI_DETIK,
    );
    return token;
  },

  pakai(token) {
    if (!token || String(token).length < 40) return null;
    const nilai = CacheService.getScriptCache().get(
      'sesi:' + this.sidik(token),
    );
    if (!nilai) return null;
    const bagian = String(nilai).split('|');
    const user = Db.cari('users', 'id', bagian[0]);
    if (!user || user.aktif !== '1') return null;
    // Sesi yang dibuat sebelum reset sandi / penonaktifan / ganti peran tidak berlaku lagi
    if (user.sesi_min && Number(bagian[1] || 0) < Number(user.sesi_min))
      return null;
    return user;
  },

  publik(u) {
    return {
      id: u.id,
      nip: u.nip,
      nama: u.nama,
      jabatan: u.jabatan,
      role: u.role,
      peran: labelRole_(u.role),
      wajibGanti: u.ganti_sandi === '1',
    };
  },

  // 14 karakter acak tanpa 0/O, 1/l/I. Nibble tetap pada UUID (versi dan varian) dibuang.
  sandiAcak() {
    const abjad = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const acak = () => {
      const h = Utilities.getUuid().replace(/-/g, '');
      return h.slice(0, 12) + h.slice(13, 16) + h.slice(17);
    };
    const hex = acak() + acak();
    let s = '';
    for (let i = 0; i < 14; i++)
      s += abjad.charAt(parseInt(hex.substr(i * 2, 2), 16) % abjad.length);
    return s;
  },

  periksaSandi(baru, user, lama) {
    const galat = [];
    if (baru.length < 12) galat.push('Kata sandi baru minimal 12 karakter.');
    if (baru.length > 100) galat.push('Kata sandi terlalu panjang.');
    if (baru === user.nip)
      galat.push('Kata sandi tidak boleh sama dengan NIP.');
    if (lama && baru === lama)
      galat.push('Kata sandi baru harus berbeda dari yang lama.');
    return galat;
  },
};

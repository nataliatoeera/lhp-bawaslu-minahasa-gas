function roleTersedia_() {
  return Object.keys(PERAN)
    .filter((k) => PERAN[k].tampil)
    .map((k) => ({ role: PERAN[k].role, label: PERAN[k].label }));
}

function wajibAdmin_(token) {
  const u = butuhSesi_(token);
  if (u.role !== 'admin') throw new Error('DILARANG');
  return u;
}

function publikPengguna_(x) {
  return {
    id: x.id,
    nip: x.nip,
    nama: x.nama,
    jabatan: x.jabatan,
    email: x.email,
    role: x.role,
    peran: labelRole_(x.role),
    aktif: x.aktif === '1',
    wajibGanti: x.ganti_sandi === '1',
    dibuat: x.dibuat,
  };
}

function adminLain_(semua, idKecuali) {
  return semua.filter(
    (x) => x.role === 'admin' && x.aktif === '1' && x.id !== idKecuali,
  ).length;
}

// Panggil di dalam dalamKunci_()
function catatAdmin_(admin, aksi, targetId, ket) {
  Db.sisip('log_admin', {
    id: Db.idBaru('log_admin'),
    waktu: new Date().toISOString(),
    admin_id: admin.id,
    aksi: aksi,
    target_id: targetId || '',
    keterangan: ket || '',
  });
}

function ringkasPerubahan_(lama, baru) {
  const ubah = ['nip', 'nama', 'jabatan', 'email', 'role'].filter(
    (k) => String(lama[k] || '') !== String(baru[k] || ''),
  );
  return ubah.length ? 'Mengubah: ' + ubah.join(', ') : 'Tanpa perubahan';
}

// roleSaatIni: peran yang sudah dimiliki boleh dipertahankan walau sedang disembunyikan
function bersihPengguna_(d, roleSaatIni) {
  d = d || {};
  const galat = [];
  const nip = String(d.nip || '').replace(/\s+/g, '');
  const nama = String(d.nama || '').trim();
  const jabatan = String(d.jabatan || '').trim();
  const email = String(d.email || '')
    .trim()
    .toLowerCase();
  const role = String(d.role || '');

  if (!/^[A-Za-z0-9]{5,30}$/.test(nip))
    galat.push(
      'NIP wajib diisi (5 sampai 30 karakter, hanya huruf dan angka).',
    );
  if (!nama) galat.push('Nama wajib diisi.');
  else if (nama.length > 100)
    galat.push('Nama terlalu panjang (maksimal 100 karakter).');
  if (jabatan.length > 150)
    galat.push('Jabatan terlalu panjang (maksimal 150 karakter).');
  if (
    email &&
    (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  )
    galat.push('Format email tidak valid.');
  if (!roleTersedia_().some((r) => r.role === role) && role !== roleSaatIni)
    galat.push('Peran tidak valid.');

  return {
    nilai: { nip: nip, nama: nama, jabatan: jabatan, email: email, role: role },
    galat: galat,
  };
}

function api_daftarPengguna(token) {
  wajibAdmin_(token);
  return {
    pengguna: Db.semua('users')
      .map(publikPengguna_)
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    peran: roleTersedia_(),
  };
}

function api_buatPengguna(token, data) {
  const adm = wajibAdmin_(token);
  const h = bersihPengguna_(data, '');
  if (h.galat.length) return { ok: false, galat: h.galat };

  return dalamKunci_(() => {
    const semua = Db.semua('users');
    const galat = [];
    if (semua.some((x) => x.nip === h.nilai.nip))
      galat.push('NIP sudah terdaftar.');
    if (
      h.nilai.email &&
      semua.some((x) => x.email.toLowerCase() === h.nilai.email)
    )
      galat.push('Email sudah terdaftar.');
    if (galat.length) return { ok: false, galat: galat };

    const sandi = Auth.sandiAcak();
    const salt = Auth.garam();
    const sekarang = new Date().toISOString();
    const id = Db.idBaru('users');
    Db.sisip(
      'users',
      Object.assign(
        {
          id: id,
          aktif: '1',
          hash: Auth.hash(sandi, salt),
          salt: salt,
          ganti_sandi: '1',
          sesi_min: '',
          dibuat: sekarang,
          diubah: sekarang,
        },
        h.nilai,
      ),
    );
    catatAdmin_(
      adm,
      'buat_pengguna',
      id,
      h.nilai.nip + ' (' + h.nilai.role + ')',
    );
    return { ok: true, id: id, nip: h.nilai.nip, sandi: sandi };
  });
}

function api_ubahPengguna(token, id, data) {
  const adm = wajibAdmin_(token);
  const awal = Db.cari('users', 'id', id);
  if (!awal) throw new Error('TIDAK_ADA');

  const h = bersihPengguna_(data, awal.role);
  if (h.galat.length) return { ok: false, galat: h.galat };

  return dalamKunci_(() => {
    const lama = Db.cari('users', 'id', id);
    const semua = Db.semua('users');
    const galat = [];
    if (semua.some((x) => x.nip === h.nilai.nip && x.id !== lama.id))
      galat.push('NIP sudah dipakai pengguna lain.');
    if (
      h.nilai.email &&
      semua.some(
        (x) => x.email.toLowerCase() === h.nilai.email && x.id !== lama.id,
      )
    )
      galat.push('Email sudah dipakai pengguna lain.');

    const ubahRole = h.nilai.role !== lama.role;
    if (ubahRole && lama.id === adm.id)
      galat.push('Peran akun sendiri tidak bisa diubah.');
    if (ubahRole && lama.role === 'admin' && adminLain_(semua, lama.id) === 0)
      galat.push('Tidak bisa mengubah peran administrator aktif terakhir.');
    if (galat.length) return { ok: false, galat: galat };

    const patch = Object.assign({}, h.nilai, {
      diubah: new Date().toISOString(),
    });
    if (ubahRole) patch.sesi_min = String(Date.now()); // dipaksa masuk ulang agar menu mengikuti peran baru
    Db.ubah('users', 'id', lama.id, patch);
    catatAdmin_(
      adm,
      'ubah_pengguna',
      lama.id,
      ringkasPerubahan_(lama, h.nilai),
    );
    return { ok: true };
  });
}

function api_aturAktif(token, id, aktif) {
  const adm = wajibAdmin_(token);
  aktif = aktif === true || aktif === '1' || aktif === 1;
  if (!Db.cari('users', 'id', id)) throw new Error('TIDAK_ADA');

  return dalamKunci_(() => {
    const lama = Db.cari('users', 'id', id);
    const semua = Db.semua('users');
    if (!aktif && lama.id === adm.id)
      return { ok: false, galat: ['Akun sendiri tidak bisa dinonaktifkan.'] };
    if (!aktif && lama.role === 'admin' && adminLain_(semua, lama.id) === 0) {
      return {
        ok: false,
        galat: ['Tidak bisa menonaktifkan administrator aktif terakhir.'],
      };
    }

    const patch = {
      aktif: aktif ? '1' : '0',
      diubah: new Date().toISOString(),
    };
    if (!aktif) patch.sesi_min = String(Date.now());
    Db.ubah('users', 'id', lama.id, patch);
    catatAdmin_(adm, aktif ? 'aktifkan' : 'nonaktifkan', lama.id, lama.nip);
    return { ok: true };
  });
}

function api_resetSandi(token, id) {
  const adm = wajibAdmin_(token);
  if (!Db.cari('users', 'id', id)) throw new Error('TIDAK_ADA');

  return dalamKunci_(() => {
    const lama = Db.cari('users', 'id', id);
    if (lama.id === adm.id)
      return {
        ok: false,
        galat: ['Untuk akun sendiri, gunakan menu "Kata sandi".'],
      };

    const sandi = Auth.sandiAcak();
    const salt = Auth.garam();
    Db.ubah('users', 'id', lama.id, {
      hash: Auth.hash(sandi, salt),
      salt: salt,
      ganti_sandi: '1',
      sesi_min: String(Date.now()),
      diubah: new Date().toISOString(),
    });
    CacheService.getScriptCache().remove('gagal:' + lama.nip); // sekalian membuka kunci login
    catatAdmin_(adm, 'reset_sandi', lama.id, lama.nip);
    return { ok: true, nip: lama.nip, sandi: sandi };
  });
}

function api_gantiSandi(token, lama, baru) {
  const u = butuhSesi_(token, true);
  lama = String(lama || '');
  baru = String(baru || '');

  const cache = CacheService.getScriptCache();
  const kunciGagal = 'gagal:' + u.nip;
  const gagal = Number(cache.get(kunciGagal) || 0);
  if (gagal >= APP.GAGAL_LOGIN_MAKS)
    return {
      ok: false,
      galat: ['Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'],
    };

  if (!Auth.samaAman(Auth.hash(lama, u.salt), u.hash)) {
    cache.put(kunciGagal, String(gagal + 1), APP.KUNCI_DETIK);
    return { ok: false, galat: ['Kata sandi saat ini salah.'] };
  }

  const galat = Auth.periksaSandi(baru, u, lama);
  if (galat.length) return { ok: false, galat: galat };

  return dalamKunci_(() => {
    const salt = Auth.garam();
    Db.ubah('users', 'id', u.id, {
      hash: Auth.hash(baru, salt),
      salt: salt,
      ganti_sandi: '',
      sesi_min: String(Date.now()),
      diubah: new Date().toISOString(),
    });
    // Sesi di perangkat lain berakhir; perangkat ini mendapat sesi baru
    Auth.akhiri(token);
    const segar = Db.cari('users', 'id', u.id);
    return {
      ok: true,
      token: Auth.buatSesi(segar),
      pengguna: Auth.publik(segar),
      menu: menuUntuk_(segar.role),
    };
  });
}

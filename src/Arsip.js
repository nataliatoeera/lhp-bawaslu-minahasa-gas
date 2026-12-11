function bolehArsip_(u) {
  return ['sekretariat', 'admin'].includes(u.role);
}

// ID folder disimpan sementara di cache agar tidak mencari folder bertingkat di setiap berkas
function folderArsip_(r) {
  const cache = CacheService.getScriptCache();
  const tersimpan = cache.get('fa:' + r.id);
  if (tersimpan) {
    try {
      return DriveApp.getFolderById(tersimpan);
    } catch (e) {
      /* dibuat ulang di bawah */
    }
  }
  const induk = DriveApp.getFolderById(
    PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
  );
  const folder = subfolder_(
    subfolder_(subfolder_(subfolder_(induk, 'arsip'), String(r.tahun)), 'ttd'),
    String(r.id),
  );
  cache.put('fa:' + r.id, folder.getId(), 600);
  return folder;
}

// Satu pengunggah per LHP dalam satu waktu (berlaku 10 menit sejak aktivitas terakhir)
function pegangArsip_(u, r) {
  const cache = CacheService.getScriptCache();
  const kunci = 'arsip:' + r.id;
  const pemegang = cache.get(kunci);
  if (pemegang && pemegang !== u.id) return false;
  cache.put(kunci, u.id, 600);
  return true;
}

function api_daftarArsip(token, f) {
  const u = butuhSesi_(token);
  if (!bolehArsip_(u)) throw new Error('DILARANG');
  f = f && typeof f === 'object' ? f : {};

  const jenis = JENIS[f.jenis] ? f.jenis : '';
  const status = ['terverifikasi', 'final'].includes(f.status) ? f.status : '';
  const jumlah = {};
  Db.semua('arsip').forEach((x) => {
    jumlah[x.lhp_id] = (jumlah[x.lhp_id] || 0) + 1;
  });
  const nama = namaPengguna_();

  return saring_(u, jenis, Object.assign({}, f, { status: status }))
    .filter((r) => ['terverifikasi', 'final'].includes(r.status) && r.nomor_lhp)
    .slice(0, 200)
    .map((r) =>
      Object.assign(ringkas_(r, nama), { halaman: jumlah[r.id] || 0 }),
    );
}

// Isi dropdown: semua LHP yang sudah bernomor tetapi belum ada unggahan bertanda tangan
function api_opsiArsip(token) {
  const u = butuhSesi_(token);
  if (!bolehArsip_(u)) throw new Error('DILARANG');

  return Db.semua('lhp')
    .filter((r) => r.status === 'terverifikasi' && r.nomor_lhp)
    .sort((a, b) =>
      (a.diverifikasi_at || '').localeCompare(b.diverifikasi_at || ''),
    )
    .map((r) => ({ id: r.id, nomor: r.nomor_lhp, jenis: r.jenis }));
}

// Dipanggil sekali di awal tiap sesi unggah: membersihkan sisa unggahan yang gagal sebelumnya
function api_mulaiArsip(token, lhpId) {
  const u = butuhSesi_(token);
  if (!bolehArsip_(u)) throw new Error('DILARANG');
  const r = Db.cari('lhp', 'id', lhpId);
  if (!r) throw new Error('TIDAK_ADA');
  if (r.status !== 'terverifikasi' || !r.nomor_lhp) {
    return {
      ok: false,
      galat: ['LHP ini tidak menunggu unggahan (mungkin sudah final).'],
    };
  }
  if (!pegangArsip_(u, r)) {
    return {
      ok: false,
      galat: [
        'LHP ini sedang diunggah oleh pengguna lain. Coba lagi beberapa menit lagi.',
      ],
    };
  }

  const lama = Db.semua('arsip').filter((x) => x.lhp_id === r.id);
  dalamKunci_(() => lama.forEach((x) => Db.hapus('arsip', 'id', x.id)));
  lama.forEach((x) => {
    try {
      DriveApp.getFileById(x.file_id).setTrashed(true);
    } catch (e) {
      console.error(e);
    }
  });
  return { ok: true, nomor: r.nomor_lhp };
}

function api_unggahArsip(token, lhpId, nama, base64) {
  const u = butuhSesi_(token);
  if (!bolehArsip_(u)) throw new Error('DILARANG');
  const r = Db.cari('lhp', 'id', lhpId);
  if (!r) throw new Error('TIDAK_ADA');

  nama =
    String(nama || 'berkas')
      .replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_')
      .trim()
      .slice(0, 120) || 'berkas';
  const galat = (t) => ({ ok: false, galat: [nama + ': ' + t] });

  if (r.status !== 'terverifikasi' || !r.nomor_lhp)
    return galat('LHP ini tidak menunggu unggahan.');
  if (!pegangArsip_(u, r))
    return galat('LHP ini sedang diunggah oleh pengguna lain.');

  let bytes;
  try {
    bytes = Utilities.base64Decode(String(base64 || ''));
  } catch (e) {
    return galat('data tidak valid.');
  }
  if (!bytes.length) return galat('berkas kosong.');

  // Jenis ditentukan dari isi berkas, bukan dari nama atau tipe kiriman browser
  const jpeg =
    bytes.length > 3 && bytes[0] === -1 && bytes[1] === -40 && bytes[2] === -1;
  const pdf =
    bytes.length > 4 &&
    bytes[0] === 37 &&
    bytes[1] === 80 &&
    bytes[2] === 68 &&
    bytes[3] === 70;
  if (!jpeg && !pdf)
    return galat('hanya foto (JPG/PNG) dan PDF yang diperbolehkan.');
  if (jpeg && bytes.length > ARSIP.MAKS_FOTO)
    return galat('ukuran foto terlalu besar.');
  if (pdf && bytes.length > ARSIP.MAKS_PDF)
    return galat(
      'ukuran PDF melebihi ' + Math.round(ARSIP.MAKS_PDF / 1048576) + ' MB.',
    );

  const ada = Db.semua('arsip').filter((x) => x.lhp_id === r.id);
  if (ada.length >= ARSIP.MAKS_BERKAS)
    return galat('jumlah berkas sudah mencapai ' + ARSIP.MAKS_BERKAS + '.');
  if (
    ada.reduce((n, x) => n + Number(x.ukuran || 0), 0) + bytes.length >
    ARSIP.MAKS_TOTAL
  ) {
    return galat(
      'total ukuran berkas melebihi ' +
        Math.round(ARSIP.MAKS_TOTAL / 1048576) +
        ' MB.',
    );
  }

  const mime = jpeg ? 'image/jpeg' : 'application/pdf';
  const namaDrive =
    namaBerkas_(r) +
    '-' +
    String(ada.length + 1).padStart(2, '0') +
    (jpeg ? '.jpg' : '.pdf');
  const berkas = folderArsip_(r).createFile(
    Utilities.newBlob(bytes, mime, namaDrive),
  );

  try {
    return dalamKunci_(() => {
      const baru = Db.cari('lhp', 'id', r.id);
      if (!baru || baru.status !== 'terverifikasi') throw new Error('DILARANG');
      const urutan =
        Db.semua('arsip').filter((x) => x.lhp_id === r.id).length + 1;
      const id = Db.idBaru('arsip');
      Db.sisip('arsip', {
        id: id,
        lhp_id: r.id,
        nama_asli: nama,
        file_id: berkas.getId(),
        mime: mime,
        ukuran: bytes.length,
        urutan: urutan,
        diunggah_oleh: u.id,
        dibuat: new Date().toISOString(),
      });
      return { ok: true, id: id };
    });
  } catch (e) {
    berkas.setTrashed(true);
    throw e;
  }
}

// Dipanggil setelah SEMUA berkas berhasil terunggah: LHP menjadi final
function api_selesaikanArsip(token, lhpId) {
  const u = butuhSesi_(token);
  if (!bolehArsip_(u)) throw new Error('DILARANG');

  const hasil = dalamKunci_(() => {
    const r = Db.cari('lhp', 'id', lhpId);
    if (!r) throw new Error('TIDAK_ADA');
    if (r.status !== 'terverifikasi')
      return { ok: false, galat: ['LHP ini tidak menunggu unggahan.'] };

    const jumlah = Db.semua('arsip').filter((x) => x.lhp_id === r.id).length;
    if (!jumlah)
      return { ok: false, galat: ['Belum ada berkas yang berhasil diunggah.'] };

    Db.ubah('lhp', 'id', r.id, {
      status: 'final',
      diubah: new Date().toISOString(),
    });
    catatStatus_(
      r.id,
      'terverifikasi',
      'final',
      u.id,
      'LHP bertanda tangan diunggah (' + jumlah + ' berkas)',
    );
    return { ok: true, nomor: r.nomor_lhp, jumlah: jumlah };
  });

  if (hasil.ok) CacheService.getScriptCache().remove('arsip:' + lhpId);
  return hasil;
}

function api_ambilArsip(token, id) {
  const u = butuhSesi_(token);
  const a = Db.cari('arsip', 'id', id);
  const r = a ? Db.cari('lhp', 'id', a.lhp_id) : null;
  if (!r || r.status !== 'final' || !bolehLihat_(u, r))
    throw new Error('TIDAK_ADA');

  const blob = DriveApp.getFileById(a.file_id).getBlob();
  return {
    nama: a.nama_asli,
    mime: a.mime,
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

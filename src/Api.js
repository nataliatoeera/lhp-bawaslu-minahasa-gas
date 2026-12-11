function api_login(nip, password, peran) {
  try {
    nip = String(nip || '').replace(/\s+/g, '');
    const umum = {
      ok: false,
      pesan:
        'NIP atau kata sandi salah, atau akun tidak terdaftar pada peran yang dipilih.',
    };
    const cfg = PERAN[peran];
    if (!cfg || !cfg.tampil || !nip || !password) return umum;

    const cache = CacheService.getScriptCache();
    const kunciGagal = 'gagal:' + nip;
    const gagal = Number(cache.get(kunciGagal) || 0);
    if (gagal >= APP.GAGAL_LOGIN_MAKS) {
      return {
        ok: false,
        pesan: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
      };
    }

    const user = Db.cari('users', 'nip', nip);
    const sah =
      user &&
      user.aktif === '1' &&
      user.role === cfg.role &&
      Auth.samaAman(Auth.hash(String(password), user.salt), user.hash);

    if (!sah) {
      cache.put(kunciGagal, String(gagal + 1), APP.KUNCI_DETIK);
      return umum;
    }

    cache.remove(kunciGagal);
    return {
      ok: true,
      token: Auth.buatSesi(user),
      pengguna: Auth.publik(user),
      menu: menuUntuk_(user.role),
    };
  } catch (err) {
    console.error(err);
    return { ok: false, pesan: 'Terjadi kesalahan di server. Coba lagi.' };
  }
}

function api_saya(token) {
  const u = butuhSesi_(token);
  return { pengguna: Auth.publik(u), menu: menuUntuk_(u.role) };
}

function api_keluar(token) {
  Auth.akhiri(token);
  return true;
}

function api_ringkasan(token) {
  const u = butuhSesi_(token);
  const rows = Db.semua('lhp').filter((r) => bolehLihat_(u, r));
  const status = {
    draft: 0,
    diajukan: 0,
    perlu_perbaikan: 0,
    terverifikasi: 0,
  };
  const jenis = { pemilu: 0, pemilihan: 0, pdpb: 0 };
  rows.forEach((r) => {
    if (status[r.status] !== undefined) status[r.status]++;
    if (jenis[r.jenis] !== undefined) jenis[r.jenis]++;
  });
  return { total: rows.length, status, jenis };
}

function api_daftarLhp(token, jenis, f) {
  const u = butuhSesi_(token);
  f = f || {};
  const nama = {};
  Db.semua('users').forEach((x) => (nama[x.id] = x.nama));
  const q = String(f.q || '')
    .toLowerCase()
    .trim();

  return Db.semua('lhp')
    .filter((r) => bolehLihat_(u, r))
    .filter((r) => !jenis || r.jenis === jenis)
    .filter((r) => !f.status || r.status === f.status)
    .filter((r) => !f.dari || (r.tanggal_selesai || r.tanggal_mulai) >= f.dari)
    .filter((r) => !f.sampai || r.tanggal_mulai <= f.sampai)
    .filter(
      (r) =>
        !q ||
        [
          r.nomor_lhp,
          teks_(r.tujuan),
          teks_(r.uraian_hasil),
          r.tempat,
          r.pengawas,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
    )
    .sort(
      (a, b) =>
        (b.tanggal_mulai || '').localeCompare(a.tanggal_mulai || '') ||
        Number(b.id) - Number(a.id),
    )
    .slice(0, 100)
    .map((r) => ringkas_(r, nama));
}

// Menu Verifikasi: semua LHP berstatus diajukan, yang terlama di atas
function api_daftarVerifikasi(token) {
  const u = butuhSesi_(token);
  if (!['sekretariat', 'admin'].includes(u.role)) throw new Error('DILARANG');
  const nama = {};
  Db.semua('users').forEach((x) => (nama[x.id] = x.nama));

  return Db.semua('lhp')
    .filter((r) => r.status === 'diajukan')
    .sort((a, b) => (a.diajukan_at || '').localeCompare(b.diajukan_at || ''))
    .map((r) => ringkas_(r, nama));
}

function api_ambilLhp(token, id) {
  const u = butuhSesi_(token);
  const r = Db.cari('lhp', 'id', id);
  if (!r || !bolehLihat_(u, r)) throw new Error('TIDAK_ADA');

  const nilai = {};
  const html = {};
  fieldJenis_(r.jenis).forEach((f) => {
    const v = r[f.k] || '';
    if (f.tipe === 'daftar') nilai[f.k] = urai_(v);
    else if (f.tipe === 'uraian') {
      nilai[f.k] = keTeks_(v);
      html[f.k] = v;
    } else nilai[f.k] = v;
  });

  const orang = (uid) => {
    const x = uid ? Db.cari('users', 'id', uid) : null;
    return x ? x.nama : '';
  };
  const sekre = ['sekretariat', 'admin'].includes(u.role);
  const milikSendiri = r.penyusun_id === u.id;
  const bisaUbah =
    milikSendiri && ['draft', 'perlu_perbaikan'].includes(r.status);

  // Hasil checklist = kumpulan baris dengan waktu terakhir
  const cek = Db.semua('checklist').filter((c) => c.lhp_id === r.id);
  const waktuAkhir = cek.reduce((m, c) => (c.waktu > m ? c.waktu : m), '');

  return {
    id: r.id,
    jenis: r.jenis,
    status: r.status,
    nomor: r.nomor_lhp,
    catatan: r.catatan_verifikasi,
    penyusun: orang(r.penyusun_id),
    verifikator: orang(r.verifikator_id),
    nilai,
    html,
    butir: checklistJenis_(r.jenis).map((b) => ({ k: b.k, label: b.label })),
    hasilChecklist: cek
      .filter((c) => c.waktu === waktuAkhir)
      .map((c) => ({
        butir: c.butir,
        sesuai: c.sesuai === '1',
        keterangan: c.keterangan,
      })),
    lampiran: Db.semua('lampiran')
      .filter((x) => x.lhp_id === r.id)
      .map((x) => ({
        id: x.id,
        nama: x.nama_asli,
        mime: x.mime,
        ukuran: Number(x.ukuran || 0),
      })),
    izin: {
      ubah: bisaUbah,
      ajukan: bisaUbah,
      verifikasi:
        sekre &&
        r.status === 'diajukan' &&
        (APP.VERIFIKASI_SENDIRI || !milikSendiri),
      pdf: r.status === 'terverifikasi' && !!r.pdf_file_id,
      buatUlangPdf: sekre && r.status === 'terverifikasi' && !r.pdf_file_id,
      lampiran: bisaUbah,
      perbaruiPdf:
        u.role === 'admin' && r.status === 'terverifikasi' && !!r.pdf_file_id,
    },
  };
}

function api_simpanLhp(token, jenis, id, data) {
  const u = butuhSesi_(token);
  if (!['sekretariat', 'admin'].includes(u.role)) throw new Error('DILARANG');

  let lama = null;
  if (id) {
    lama = Db.cari('lhp', 'id', id);
    if (!lama) throw new Error('TIDAK_ADA');
    if (
      lama.penyusun_id !== u.id ||
      !['draft', 'perlu_perbaikan'].includes(lama.status)
    )
      throw new Error('DILARANG');
    jenis = lama.jenis; // jenis tidak bisa diganti setelah dibuat
  }
  if (!JENIS[jenis]) throw new Error('JENIS_TIDAK_VALID');

  const h = bersihkan_(jenis, data || {});
  if (h.galat.length) return { ok: false, galat: h.galat };

  const sekarang = new Date().toISOString();
  return dalamKunci_(() => {
    if (!lama) {
      const idBaru = Db.idBaru('lhp');
      Db.sisip(
        'lhp',
        Object.assign(
          {
            id: idBaru,
            jenis,
            status: 'draft',
            penyusun_id: u.id,
            dibuat: sekarang,
            diubah: sekarang,
          },
          h.nilai,
        ),
      );
      catatStatus_(idBaru, '', 'draft', u.id, 'LHP dibuat');
      return { ok: true, id: idBaru };
    }
    Db.ubah(
      'lhp',
      'id',
      lama.id,
      Object.assign({}, h.nilai, { diubah: sekarang }),
    );
    return { ok: true, id: lama.id };
  });
}

function api_ajukanLhp(token, id) {
  const u = butuhSesi_(token);
  return dalamKunci_(() => {
    const r = Db.cari('lhp', 'id', id);
    if (!r) throw new Error('TIDAK_ADA');
    if (
      r.penyusun_id !== u.id ||
      !['draft', 'perlu_perbaikan'].includes(r.status)
    )
      throw new Error('DILARANG');

    const sekarang = new Date().toISOString();
    Db.ubah('lhp', 'id', r.id, {
      status: 'diajukan',
      diajukan_at: sekarang,
      diubah: sekarang,
    });
    catatStatus_(
      r.id,
      r.status,
      'diajukan',
      u.id,
      'LHP diajukan untuk verifikasi',
    );
    return { ok: true };
  });
}

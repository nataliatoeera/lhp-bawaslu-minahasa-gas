function urutanBerikut_(tahun) {
  const baris = Db.cari('counter', 'tahun', tahun);
  if (!baris) {
    Db.sisip('counter', { tahun: tahun, terakhir: 1 });
    return 1;
  }
  const n = Number(baris.terakhir) + 1;
  Db.ubah('counter', 'tahun', tahun, { terakhir: n });
  return n;
}

function api_verifikasiLhp(token, id, aksi, cek, ket, catatan) {
  const u = butuhSesi_(token);
  if (!['sekretariat', 'admin'].includes(u.role)) throw new Error('DILARANG');
  if (!['lolos', 'kembalikan'].includes(aksi))
    throw new Error('AKSI_TIDAK_VALID');

  cek = cek || {};
  ket = ket || {};
  catatan = String(catatan || '').trim();
  if (catatan.length > 2000)
    return {
      ok: false,
      galat: ['Catatan terlalu panjang (maksimal 2.000 karakter).'],
    };

  const awal = Db.cari('lhp', 'id', id);
  if (!awal) throw new Error('TIDAK_ADA');
  const butir = checklistJenis_(awal.jenis);

  if (aksi === 'lolos' && butir.some((b) => !cek[b.k])) {
    return {
      ok: false,
      galat: [
        'Semua butir harus sesuai sebelum nomor diterbitkan. Jika ada yang belum sesuai, pilih "Kembalikan".',
      ],
    };
  }
  if (aksi === 'kembalikan' && !catatan) {
    return { ok: false, galat: ['Catatan wajib diisi jika LHP dikembalikan.'] };
  }

  const hasil = dalamKunci_(() => {
    // Baca ulang di dalam kunci: dua verifikator tidak boleh memproses LHP yang sama
    const r = Db.cari('lhp', 'id', id);
    if (!r || r.status !== 'diajukan')
      return { ok: false, galat: ['LHP ini sudah diproses.'] };
    if (!APP.VERIFIKASI_SENDIRI && r.penyusun_id === u.id)
      throw new Error('DILARANG');

    const kode = KODE_NOMOR[r.jenis];
    if (aksi === 'lolos' && (!kode || /XX/.test(kode))) {
      return {
        ok: false,
        galat: [
          'Kode klasifikasi untuk jenis ini belum diatur di Config.js (KODE_NOMOR).',
        ],
      };
    }

    const waktu = new Date().toISOString();
    butir.forEach((b) => {
      Db.sisip('checklist', {
        id: Db.idBaru('checklist'),
        lhp_id: r.id,
        butir: b.label,
        sesuai: cek[b.k] ? '1' : '0',
        keterangan: String(ket[b.k] || '').slice(0, 255),
        verifikator_id: u.id,
        waktu: waktu,
      });
    });

    if (aksi === 'lolos') {
      const tanggal = r.tanggal_laporan || r.tanggal_mulai;
      const tahun = Number(tanggal.slice(0, 4));
      const bulan = Number(tanggal.slice(5, 7));
      const urutan = urutanBerikut_(tahun);
      const nomor =
        String(urutan).padStart(3, '0') +
        '/LHP/' +
        kode +
        '/' +
        bulan +
        '/' +
        tahun;

      Db.ubah('lhp', 'id', r.id, {
        status: 'terverifikasi',
        nomor_lhp: nomor,
        tahun: tahun,
        urutan: urutan,
        verifikator_id: u.id,
        catatan_verifikasi: catatan,
        diverifikasi_at: waktu,
        diubah: waktu,
      });
      catatStatus_(
        r.id,
        'diajukan',
        'terverifikasi',
        u.id,
        'Lolos verifikasi, nomor ' + nomor,
      );
      return { ok: true, nomor: nomor };
    }

    Db.ubah('lhp', 'id', r.id, {
      status: 'perlu_perbaikan',
      verifikator_id: u.id,
      catatan_verifikasi: catatan,
      diverifikasi_at: waktu,
      diubah: waktu,
    });
    catatStatus_(r.id, 'diajukan', 'perlu_perbaikan', u.id, catatan);
    return { ok: true, kembali: true };
  });

  if (!hasil.ok) return hasil;
  if (hasil.kembali)
    return {
      ok: true,
      pesan: 'LHP dikembalikan ke penyusun untuk diperbaiki.',
    };

  // PDF dibuat di luar kunci karena bisa lama; kegagalannya tidak membatalkan nomor
  let pdf = true;
  let alasan = '';
  try {
    simpanPdf_(id);
  } catch (err) {
    console.error(err);
    pdf = false;
    const m = String((err && err.message) || err);
    if (m.indexOf('TEMPLATE:') === 0)
      alasan = ' Penyebab: ' + m.slice(9).trim();
  }
  return {
    ok: true,
    pesan:
      'LHP lolos verifikasi. Nomor: ' +
      hasil.nomor +
      (pdf
        ? '. PDF sudah dibuat: cetak, tandatangani, lalu unggah di menu Arsip.'
        : '. PDF belum terbentuk.' +
          alasan +
          ' Gunakan tombol "Buat ulang PDF" setelah diperbaiki.'),
  };
}

function simpanPdf_(id) {
  const fileId = buatPdf_(id);
  dalamKunci_(() =>
    Db.ubah('lhp', 'id', id, {
      pdf_file_id: fileId,
      diubah: new Date().toISOString(),
    }),
  );
  return fileId;
}

function api_buatUlangPdf(token, id, timpa) {
  const u = butuhSesi_(token);
  if (!['sekretariat', 'admin'].includes(u.role)) throw new Error('DILARANG');
  const r = Db.cari('lhp', 'id', id);
  if (!r || r.status !== 'terverifikasi') throw new Error('DILARANG');
  // PDF yang sudah ada hanya boleh diperbarui oleh administrator
  if (r.pdf_file_id && !(timpa && u.role === 'admin'))
    throw new Error('DILARANG');

  const cache = CacheService.getScriptCache();
  if (cache.get('pdf:' + id)) {
    return {
      ok: false,
      pesan:
        'PDF sedang dibuat. Tunggu beberapa saat, lalu muat ulang halaman.',
    };
  }
  cache.put('pdf:' + id, '1', 120);

  try {
    const lama = r.pdf_file_id;
    const baru = buatPdf_(id);
    dalamKunci_(() => {
      Db.ubah('lhp', 'id', id, {
        pdf_file_id: baru,
        diubah: new Date().toISOString(),
      });
      catatStatus_(
        id,
        'terverifikasi',
        'terverifikasi',
        u.id,
        lama ? 'PDF final diperbarui' : 'PDF final dibuat ulang',
      );
    });
    if (lama) simpanVersiLama_(lama, r.tahun);
    return { ok: true };
  } catch (e) {
    const m = String((e && e.message) || e);
    if (m.indexOf('TEMPLATE:') === 0)
      return { ok: false, pesan: m.slice(9).trim() };
    console.error(e);
    throw e;
  } finally {
    cache.remove('pdf:' + id);
  }
}

function api_unduhPdf(token, id) {
  const u = butuhSesi_(token);
  const r = Db.cari('lhp', 'id', id);
  if (!r || !bolehLihat_(u, r) || !r.pdf_file_id) throw new Error('TIDAK_ADA');
  const blob = DriveApp.getFileById(r.pdf_file_id).getBlob();
  return {
    nama: namaBerkas_(r) + '.pdf',
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

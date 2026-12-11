const KOLOM_DUGAAN_ = [
  'dugaan_peristiwa',
  'dugaan_tempat',
  'dugaan_waktu',
  'dugaan_pelaku',
  'dugaan_alamat',
  'dugaan_pasal',
  'dugaan_alat_bukti',
  'dugaan_barang_bukti',
  'dugaan_uraian',
  'dugaan_jenis',
  'dugaan_fakta',
  'dugaan_analisa',
  'dugaan_tindak_lanjut',
];
const KOLOM_SENGKETA_ = [
  'sengketa_peserta',
  'sengketa_tempat',
  'sengketa_waktu',
  'sengketa_bentuk_objek',
  'sengketa_identitas_objek',
  'sengketa_kerugian',
  'sengketa_uraian',
];

function adaDugaan_(r) {
  return urai_(r.dugaan_saksi).length > 0 || KOLOM_DUGAAN_.some((c) => r[c]);
}
function adaSengketa_(r) {
  return !!r.sengketa_tanggal_dikeluarkan || KOLOM_SENGKETA_.some((c) => r[c]);
}

function namaPengguna_() {
  const nama = {};
  Db.semua('users').forEach((x) => (nama[x.id] = x.nama));
  return nama;
}

function tahunDari_(r) {
  return Number(String(r.tanggal_mulai || '').slice(0, 4)) || 0;
}

function hariMenunggu_(iso) {
  const t = new Date(iso).getTime();
  return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

function waktuLokal_(iso) {
  const d = new Date(iso);
  return iso && !isNaN(d.getTime())
    ? Utilities.formatDate(d, 'Asia/Makassar', 'yyyy-MM-dd HH:mm')
    : '';
}

/** Penyaringan yang sama untuk daftar dan ekspor, sehingga hasilnya selalu konsisten. */
function saring_(u, jenis, f) {
  f = f && typeof f === 'object' ? f : {};
  const q = String(f.q || '')
    .toLowerCase()
    .trim();

  return Db.semua('lhp')
    .filter((r) => bolehLihat_(u, r))
    .filter((r) => !jenis || r.jenis === jenis)
    .filter((r) => !f.status || r.status === f.status)
    .filter(
      (r) =>
        !f.tahun || String(r.tanggal_mulai || '').startsWith(String(f.tahun)),
    )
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
    );
}

function api_dashboard(token, tahun) {
  const u = butuhSesi_(token);
  const tampak = Db.semua('lhp').filter((r) => bolehLihat_(u, r));
  const tahunIni = Number(
    Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy'),
  );

  const daftarTahun = tampak
    .map(tahunDari_)
    .filter(Boolean)
    .concat([tahunIni])
    .filter((t, i, a) => a.indexOf(t) === i)
    .sort((a, b) => b - a);
  tahun = Number(tahun) || tahunIni;

  const kosongStatus = () => ({
    draft: 0,
    diajukan: 0,
    perlu_perbaikan: 0,
    terverifikasi: 0,
  });
  const status = kosongStatus();
  const perJenis = {};
  Object.keys(JENIS).forEach((j) => {
    perJenis[j] = { total: 0, status: kosongStatus(), dugaan: 0, sengketa: 0 };
  });
  const bulan = Array.from({ length: 12 }, () => ({
    pemilu: 0,
    pemilihan: 0,
    pdpb: 0,
  }));
  let total = 0;
  let dugaan = 0;
  let sengketa = 0;

  tampak
    .filter((r) => tahunDari_(r) === tahun)
    .forEach((r) => {
      const pj = perJenis[r.jenis];
      if (!pj || status[r.status] === undefined) return;
      total++;
      status[r.status]++;
      pj.total++;
      pj.status[r.status]++;

      const b = Number(String(r.tanggal_mulai).slice(5, 7)) - 1;
      if (b >= 0 && b < 12) bulan[b][r.jenis]++;

      if (r.jenis !== 'pdpb') {
        if (adaDugaan_(r)) {
          pj.dugaan++;
          dugaan++;
        }
        if (adaSengketa_(r)) {
          pj.sengketa++;
          sengketa++;
        }
      }
    });

  // Antrian verifikasi: tidak dibatasi tahun, yang paling lama menunggu di atas
  let antrian = null;
  let jumlahAntrian = 0;
  if (['sekretariat', 'admin'].includes(u.role)) {
    const nama = namaPengguna_();
    const menunggu = Db.semua('lhp')
      .filter((r) => r.status === 'diajukan')
      .sort((a, b) => (a.diajukan_at || '').localeCompare(b.diajukan_at || ''));
    jumlahAntrian = menunggu.length;
    antrian = menunggu
      .slice(0, 5)
      .map((r) =>
        Object.assign(ringkas_(r, nama), {
          hari: hariMenunggu_(r.diajukan_at),
        }),
      );
  }

  return {
    tahun,
    daftarTahun,
    total,
    status,
    perJenis,
    bulan,
    dugaan,
    sengketa,
    antrian,
    jumlahAntrian,
    batasHari: APP.BATAS_HARI,
  };
}

/* ---------- Ekspor CSV ---------- */
function selCsv_(v) {
  let s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // cegah rumus berbahaya di Excel
  if (s.length > 32000) s = s.slice(0, 32000);
  return /[;,"]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function api_ekspor(token, jenis, f) {
  const u = butuhSesi_(token);
  if (jenis && !JENIS[jenis]) throw new Error('JENIS_TIDAK_VALID');

  const nama = namaPengguna_();
  const rows = saring_(u, jenis, f).slice(0, 5000);

  const kepala = [
    'Nomor LHP',
    'Jenis',
    'Status',
    'Tanggal mulai',
    'Tanggal selesai',
    'Tahapan',
    'Tempat',
    'Tujuan',
    'Uraian hasil pengawasan',
    'Pelaksana tugas',
    'Nomor surat tugas',
    'Dugaan pelanggaran',
    'Potensi sengketa',
    'Penyusun',
    'Verifikator',
    'Diajukan',
    'Diverifikasi',
  ];

  const baris = rows.map((r) => [
    r.nomor_lhp || '',
    JENIS[r.jenis] || r.jenis,
    STATUS[r.status] || r.status,
    r.tanggal_mulai,
    r.tanggal_selesai,
    r.tahapan_diawasi,
    r.tempat,
    teks_(r.tujuan),
    teks_(r.uraian_hasil),
    urai_(r.pengawas)
      .map((p) => p.nama)
      .join('; '),
    urai_(r.surat_tugas)
      .map((s) => s.nomor)
      .filter(Boolean)
      .join('; '),
    r.jenis === 'pdpb' ? '' : adaDugaan_(r) ? 'Ada' : 'Tidak ada',
    r.jenis === 'pdpb' ? '' : adaSengketa_(r) ? 'Ada' : 'Tidak ada',
    nama[r.penyusun_id] || '',
    nama[r.verifikator_id] || '',
    waktuLokal_(r.diajukan_at),
    waktuLokal_(r.diverifikasi_at),
  ]);

  const csv = [kepala]
    .concat(baris)
    .map((b) => b.map(selCsv_).join(APP.CSV_PEMISAH))
    .join('\r\n');

  return {
    nama:
      'rekap-lhp-' +
      Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd-HHmm') +
      '.csv',
    csv: csv,
    jumlah: rows.length,
  };
}

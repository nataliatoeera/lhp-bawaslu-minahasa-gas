const BULAN_ = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const HARI_ = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ROMAWI_ = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const JUDUL_JENIS_ = {
  pemilu: 'PEMILU',
  pemilihan: 'PEMILIHAN',
  pdpb: 'PEMUTAKHIRAN DATA PEMILIH BERKELANJUTAN',
};
const JABATAN_TTD_ = {
  pemilu: 'Pengawas Pemilu',
  pemilihan: 'Pengawas Pemilihan',
  pdpb: 'Pengawas',
};
const FONT_ = 'Times New Roman';

function tglId_(iso) {
  if (!iso) return '-';
  const p = iso.split('-').map(Number);
  return p[2] + ' ' + BULAN_[p[1] - 1] + ' ' + p[0];
}
function hariTglId_(iso) {
  return HARI_[new Date(iso + 'T00:00:00Z').getUTCDay()] + ', ' + tglId_(iso);
}
function rentangId_(a, b) {
  return !b || b === a
    ? hariTglId_(a)
    : hariTglId_(a) + ' s.d. ' + hariTglId_(b);
}
function abjad_(i) {
  return String.fromCharCode(97 + i) + '.';
}
function namaBerkas_(r) {
  return (r.nomor_lhp || 'LHP-' + r.id).replace(/[\/\\:*?"<>|]/g, '-');
}

function subfolder_(induk, nama) {
  const it = induk.getFoldersByName(nama);
  return it.hasNext() ? it.next() : induk.createFolder(nama);
}

function logoBlob_() {
  const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(logoDataUri_());
  return m
    ? Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], 'logo.png')
    : null;
}

/** Membuat PDF final dan mengembalikan ID filenya di Drive. */
function buatPdf_(id) {
  const r = Db.cari('lhp', 'id', id);
  if (!r) throw new Error('TIDAK_ADA');

  const doc = DocumentApp.create('LHP ' + id + ' (sementara)');
  const docId = doc.getId();
  try {
    isiDokumen_(doc, r);
    doc.saveAndClose();

    const blob = DriveApp.getFileById(docId).getAs('application/pdf');
    blob.setName(namaBerkas_(r) + '.pdf');

    const induk = DriveApp.getFolderById(
      PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
    );
    const folder = subfolder_(subfolder_(induk, 'arsip'), String(r.tahun));
    return folder.createFile(blob).getId();
  } finally {
    try {
      DriveApp.getFileById(docId).setTrashed(true);
    } catch (e) {
      /* diabaikan */
    }
  }
}

/* ---------- Gaya dasar ---------- */
function gaya_(p, o) {
  o = o || {};
  p.setFontFamily(FONT_);
  p.setFontSize(o.ukuran || 11);
  p.setBold(!!o.tebal);
  p.setSpacingBefore(o.sebelum || 0);
  p.setSpacingAfter(o.sesudah || 0);
  p.setLineSpacing(1.1);
  if (o.rata) p.setAlignment(o.rata);
  return p;
}

function tulisDaftar_(wadah, items, glyph, indent, rata) {
  let pertama = null;
  items.forEach((t) => {
    const it = wadah.appendListItem(String(t));
    if (pertama) it.setListId(pertama);
    else pertama = it;
    it.setGlyphType(glyph);
    gaya_(it, {
      rata: rata ? DocumentApp.HorizontalAlignment.JUSTIFY : null,
      sesudah: 1,
    });
    it.setIndentStart(indent + 18).setIndentFirstLine(indent);
  });
}

/** HTML hasil dariTeks_() -> paragraf dan daftar di body atau sel tabel. */
function tulisHtml_(wadah, html, indent, rata) {
  let ada = false;
  const re = /<(p|ul|ol)>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(html || ''))) {
    ada = true;
    if (m[1] === 'p') {
      const baris = dekode_(m[2]).split('\n');
      baris.forEach((b, i) => {
        const p = wadah.appendParagraph(b);
        gaya_(p, {
          rata: rata ? DocumentApp.HorizontalAlignment.JUSTIFY : null,
          sesudah: i === baris.length - 1 ? 4 : 0,
        });
        p.setIndentStart(indent).setIndentFirstLine(indent);
      });
    } else {
      const li = [];
      const rl = /<li>([\s\S]*?)<\/li>/g;
      let x;
      while ((x = rl.exec(m[2]))) li.push(dekode_(x[1]).replace(/\n/g, ' '));
      tulisDaftar_(
        wadah,
        li,
        m[1] === 'ol'
          ? DocumentApp.GlyphType.NUMBER
          : DocumentApp.GlyphType.BULLET,
        indent,
        rata,
      );
    }
  }
  if (!ada) {
    const p = wadah.appendParagraph('-');
    gaya_(p, { sesudah: 3 });
    p.setIndentStart(indent).setIndentFirstLine(indent);
  }
}

/* ---------- Tabel label : isi ---------- */
function isiSel_(sel, spec) {
  sel.setPaddingTop(1).setPaddingBottom(1).setPaddingLeft(2).setPaddingRight(2);
  const awal = sel.getChild(0).asParagraph();

  if (spec.teks !== undefined) {
    const baris = String(spec.teks).split('\n');
    awal.setText(baris[0]);
    gaya_(awal);
    baris.slice(1).forEach((b) => gaya_(sel.appendParagraph(b)));
    return;
  }

  gaya_(awal);
  if (spec.daftar) tulisDaftar_(sel, spec.daftar, spec.glyph, 0, false);
  else tulisHtml_(sel, spec.html, 0, false);
  if (sel.getNumChildren() > 1) awal.removeFromParent(); // paragraf kosong bawaan sel
}

// level 1: [huruf, label, :, isi]; level 2 (menjorok): [kosong, huruf, label, :, isi]. Total lebar 476 pt.
function tabelKv_(body, rows, level) {
  const lebar = level === 1 ? [24, 150, 12, 290] : [22, 22, 130, 12, 290];
  const t = body.appendTable(rows.map(() => lebar.map(() => '')));
  t.setBorderWidth(0);
  lebar.forEach((w, i) => t.setColumnWidth(i, w));

  rows.forEach((r, i) => {
    const kolom =
      level === 1 ? [r.huruf, r.l, ':', r.isi] : ['', r.huruf, r.l, ':', r.isi];
    kolom.forEach((v, j) =>
      isiSel_(t.getRow(i).getCell(j), typeof v === 'string' ? { teks: v } : v),
    );
  });
}

function bagianBertingkat_(body, ops) {
  let k = 0;
  ops.forEach((op) => {
    if (op.g) {
      gaya_(body.appendParagraph(++k + '.   ' + op.g), {
        sebelum: 3,
        sesudah: 1,
      });
    } else if (op.sub) {
      tabelKv_(
        body,
        op.sub.map((s, i) => ({
          huruf: s.huruf !== undefined ? s.huruf : abjad_(i),
          l: s.l,
          isi: s.isi,
        })),
        2,
      );
    } else if (op.blok) {
      gaya_(body.appendParagraph(++k + '.   ' + op.blok), {
        sebelum: 3,
        sesudah: 1,
      });
      tulisHtml_(body, op.html, 22, true);
    }
  });
}

function judulBagian_(body, no, teks) {
  gaya_(body.appendParagraph(ROMAWI_[no] + '.   ' + teks), {
    tebal: true,
    sebelum: 10,
    sesudah: 3,
  });
}

function nihil_(body) {
  gaya_(body.appendParagraph('Nihil.'), { sesudah: 3 });
}

/* ---------- Isi dokumen ---------- */
function isiDokumen_(doc, r) {
  const body = doc.getBody();
  body
    .setPageWidth(595.28)
    .setPageHeight(841.89)
    .setMarginTop(56.7)
    .setMarginBottom(56.7)
    .setMarginLeft(62.4)
    .setMarginRight(56.7);

  const CENTER = DocumentApp.HorizontalAlignment.CENTER;
  const A = DocumentApp.GlyphType.LATIN_LOWER;
  const N = DocumentApp.GlyphType.NUMBER;
  const jenis = r.jenis;
  const pengawas = urai_(r.pengawas);
  const surat = urai_(r.surat_tugas);
  const saksi = urai_(r.dugaan_saksi);

  const T = (v) => ({ teks: v ? String(v) : '-' });
  const H = (v) => ({ html: v || '' });
  const D = (items, glyph) => ({
    daftar: items.length ? items : ['-'],
    glyph: glyph,
  });
  const beri = (rows) =>
    rows.map((x, i) => Object.assign({ huruf: abjad_(i) }, x));
  let no = 0;

  // Kop dan judul
  const p0 = body.getParagraphs()[0];
  gaya_(p0, { sesudah: 2 });
  const logo = logoBlob_();
  if (logo) {
    p0.appendInlineImage(logo).setWidth(210).setHeight(64);
  } else {
    p0.setText('BADAN PENGAWAS PEMILIHAN UMUM');
    gaya_(p0, { tebal: true, ukuran: 14, rata: CENTER });
    gaya_(body.appendParagraph('KABUPATEN MINAHASA'), {
      tebal: true,
      ukuran: 13,
      rata: CENTER,
    });
  }
  gaya_(body.appendParagraph(APP.ALAMAT), {
    tebal: true,
    ukuran: 10,
    sesudah: 2,
  });
  body.appendHorizontalRule();

  [
    'FORMULIR MODEL A',
    'LAPORAN HASIL PENGAWASAN',
    JUDUL_JENIS_[jenis],
    'NOMOR : ' + (r.nomor_lhp || '(belum diterbitkan)'),
  ].forEach((t, i, a) =>
    gaya_(body.appendParagraph(t), {
      rata: CENTER,
      sebelum: i === 0 ? 10 : 0,
      sesudah: i === a.length - 1 ? 10 : 0,
    }),
  );

  // Data pengawas
  judulBagian_(body, no++, 'DATA PENGAWAS PEMILIHAN');
  const dp = [];
  if (jenis === 'pemilu')
    dp.push({ l: 'Tahapan yang diawasi', isi: T(r.tahapan_diawasi) });
  dp.push({
    l: 'Nama Pelaksana Tugas Pengawasan',
    isi: D(
      pengawas.map((p) => p.nama),
      A,
    ),
  });
  dp.push({
    l: 'Jabatan',
    isi: D(
      pengawas.map((p) => p.jabatan || '-'),
      A,
    ),
  });
  if (jenis === 'pdpb') {
    dp.push({
      l: 'Nomor Surat Perintah Tugas',
      isi: D(
        surat.map((s) => s.nomor || '-'),
        N,
      ),
    });
    dp.push({
      l: 'Tanggal Surat',
      isi: D(
        surat.map((s) => (s.tanggal ? tglId_(s.tanggal) : '-')),
        N,
      ),
    });
  } else {
    dp.push({
      l: 'Nomor Surat Perintah Tugas',
      isi: D(
        surat.map(
          (s) =>
            (s.nomor || '-') +
            (s.tanggal ? ', tanggal ' + tglId_(s.tanggal) : ''),
        ),
        N,
      ),
    });
  }
  dp.push({ l: 'Alamat', isi: T(r.alamat_pengawas) });
  tabelKv_(body, beri(dp), 1);

  if (jenis === 'pemilihan') {
    judulBagian_(body, no++, 'JENIS DAN TAHAPAN PEMILIHAN YANG DIAWASI');
    tabelKv_(
      body,
      beri([
        { l: 'Jenis Pemilihan', isi: T(r.jenis_pemilihan) },
        { l: 'Tahapan Pemilihan', isi: T(r.tahapan_diawasi) },
      ]),
      1,
    );
  }

  // Kegiatan
  judulBagian_(body, no++, 'KEGIATAN PENGAWASAN');
  tabelKv_(
    body,
    beri([
      { l: 'Bentuk', isi: T(r.bentuk) },
      { l: 'Tujuan', isi: H(r.tujuan) },
      { l: 'Sasaran', isi: H(r.sasaran) },
      {
        l: 'Waktu dan Tempat',
        isi: T(
          'Hari / Tanggal : ' +
            rentangId_(r.tanggal_mulai, r.tanggal_selesai) +
            '\nTempat : ' +
            (r.tempat || '-'),
        ),
      },
    ]),
    1,
  );

  // Uraian
  judulBagian_(body, no++, 'URAIAN SINGKAT HASIL PENGAWASAN');
  tulisHtml_(body, r.uraian_hasil, 0, true);

  if (jenis !== 'pdpb') {
    // Dugaan pelanggaran
    const kolD = [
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
    judulBagian_(body, no++, 'INFORMASI DUGAAN PELANGGARAN');
    if (!(saksi.length > 0 || kolD.some((c) => r[c]))) {
      nihil_(body);
    } else {
      const ops = [
        { g: 'Peristiwa' },
        {
          sub: [
            { l: 'Peristiwa', isi: T(r.dugaan_peristiwa) },
            { l: 'Tempat Kejadian', isi: T(r.dugaan_tempat) },
            { l: 'Waktu Kejadian', isi: T(r.dugaan_waktu) },
            { l: 'Pelaku', isi: T(r.dugaan_pelaku) },
            { l: 'Alamat', isi: T(r.dugaan_alamat) },
          ],
        },
      ];
      if (jenis === 'pemilihan')
        ops.push({ blok: 'Pasal yang diduga dilanggar', html: r.dugaan_pasal });
      if (saksi.length) {
        const s = [];
        saksi.forEach((x, i) => {
          s.push({ huruf: abjad_(i), l: 'Nama', isi: T(x.nama) });
          s.push({ huruf: '', l: 'Alamat', isi: T(x.alamat) });
        });
        ops.push({ g: 'Saksi-saksi' }, { sub: s });
      } else {
        ops.push({ blok: 'Saksi-saksi', html: '' });
      }
      ops.push({
        blok: jenis === 'pemilihan' ? 'Bukti' : 'Alat Bukti',
        html: r.dugaan_alat_bukti,
      });
      if (jenis === 'pemilu')
        ops.push({ blok: 'Barang Bukti', html: r.dugaan_barang_bukti });
      ops.push({
        blok:
          jenis === 'pemilihan'
            ? 'Uraian singkat dugaan pelanggaran Pemilihan'
            : 'Uraian singkat dugaan pelanggaran',
        html: r.dugaan_uraian,
      });
      if (jenis === 'pemilihan')
        ops.push({ blok: 'Jenis dugaan Pelanggaran', html: r.dugaan_jenis });
      ops.push(
        { blok: 'Fakta dan Keterangan', html: r.dugaan_fakta },
        { blok: 'Analisa', html: r.dugaan_analisa },
      );
      if (jenis === 'pemilihan')
        ops.push({ blok: 'Tindak Lanjut', html: r.dugaan_tindak_lanjut });
      bagianBertingkat_(body, ops);
    }

    // Potensi sengketa
    const kolS = [
      'sengketa_peserta',
      'sengketa_tempat',
      'sengketa_waktu',
      'sengketa_bentuk_objek',
      'sengketa_identitas_objek',
      'sengketa_kerugian',
      'sengketa_uraian',
    ];
    judulBagian_(
      body,
      no++,
      jenis === 'pemilihan'
        ? 'INFORMASI POTENSI SENGKETA PEMILIHAN'
        : 'INFORMASI POTENSI SENGKETA',
    );
    if (!(r.sengketa_tanggal_dikeluarkan || kolS.some((c) => r[c]))) {
      nihil_(body);
    } else {
      bagianBertingkat_(body, [
        { g: 'Peristiwa' },
        {
          sub: [
            {
              l: jenis === 'pemilihan' ? 'Peserta Pemilihan' : 'Peserta Pemilu',
              isi: T(r.sengketa_peserta),
            },
            { l: 'Tempat kejadian', isi: T(r.sengketa_tempat) },
            { l: 'Waktu kejadian', isi: T(r.sengketa_waktu) },
          ],
        },
        { g: 'Objek Sengketa' },
        {
          sub: [
            { l: 'Bentuk objek sengketa', isi: T(r.sengketa_bentuk_objek) },
            {
              l: 'Identitas objek sengketa',
              isi: T(r.sengketa_identitas_objek),
            },
            {
              l: 'Hari/tanggal dikeluarkan',
              isi: T(
                r.sengketa_tanggal_dikeluarkan
                  ? hariTglId_(r.sengketa_tanggal_dikeluarkan)
                  : '',
              ),
            },
            { l: 'Kerugian langsung', isi: T(r.sengketa_kerugian) },
          ],
        },
        {
          blok:
            jenis === 'pemilihan'
              ? 'Uraian singkat potensi sengketa Pemilihan'
              : 'Uraian singkat potensi sengketa',
          html: r.sengketa_uraian,
        },
      ]);
    }
  }

  // Tanda tangan
  const tglLap = r.tanggal_laporan || r.tanggal_mulai;
  [
    (r.kota_laporan || APP.KOTA) + ', ' + tglId_(tglLap),
    JABATAN_TTD_[jenis],
  ].forEach((t, i) => {
    const p = body.appendParagraph(t);
    gaya_(p, { sebelum: i === 0 ? 24 : 0 });
    p.setIndentStart(276).setIndentFirstLine(276);
  });
  pengawas.forEach((x, i) => {
    const p = body.appendParagraph(
      (pengawas.length > 1 ? i + 1 + '. ' : '') + x.nama,
    );
    gaya_(p, { sebelum: 34 });
    p.setIndentStart(276).setIndentFirstLine(276);
  });

  // Dokumentasi (foto dari lampiran; diisi pada Tahap 5)
  const foto = Db.semua('lampiran').filter(
    (x) => x.lhp_id === r.id && /^image\/(jpeg|png|gif)$/.test(x.mime),
  );
  if (foto.length) {
    body.appendPageBreak();
    gaya_(body.appendParagraph('DOKUMENTASI PENGAWASAN'), {
      tebal: true,
      rata: CENTER,
      sesudah: 8,
    });
    foto.forEach((x) => {
      try {
        const blob = DriveApp.getFileById(x.file_id).getBlob();
        const p = body.appendParagraph('');
        gaya_(p, { rata: CENTER, sesudah: 8 });
        const im = p.appendInlineImage(blob);
        const w = im.getWidth();
        const h = im.getHeight();
        const skala = Math.min(400 / w, 280 / h, 1);
        im.setWidth(Math.round(w * skala)).setHeight(Math.round(h * skala));
      } catch (err) {
        console.error('Foto dilewati: ' + x.id, err);
      }
    });
  }
}

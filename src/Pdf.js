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

// Huruf isi blok mengikuti huruf pada penanda di template
let GAYA_ = { font: 'Times New Roman', ukuran: 11 };

// Susunan template tiap jenis: [judul bagian, nama penanda]
const BAGIAN_TEMPLATE_ = {
  pemilu: [
    ['DATA PENGAWAS PEMILIHAN', 'DATA_PENGAWAS'],
    ['KEGIATAN PENGAWASAN', 'KEGIATAN'],
    ['URAIAN SINGKAT HASIL PENGAWASAN', 'URAIAN'],
    ['INFORMASI DUGAAN PELANGGARAN', 'DUGAAN'],
    ['INFORMASI POTENSI SENGKETA', 'SENGKETA'],
  ],
  pemilihan: [
    ['DATA PENGAWAS PEMILIHAN', 'DATA_PENGAWAS'],
    ['JENIS DAN TAHAPAN PEMILIHAN YANG DIAWASI', 'JENIS_TAHAPAN'],
    ['KEGIATAN PENGAWASAN', 'KEGIATAN'],
    ['URAIAN SINGKAT HASIL PENGAWASAN', 'URAIAN'],
    ['INFORMASI DUGAAN PELANGGARAN', 'DUGAAN'],
    ['INFORMASI POTENSI SENGKETA PEMILIHAN', 'SENGKETA'],
  ],
  pdpb: [
    ['DATA PENGAWAS PEMILIHAN', 'DATA_PENGAWAS'],
    ['KEGIATAN PENGAWASAN', 'KEGIATAN'],
    ['URAIAN SINGKAT HASIL PENGAWASAN', 'URAIAN'],
  ],
};

/* ---------- Bantu ---------- */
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

/* ---------- Template ---------- */
function folderTemplate_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('FOLDER_TEMPLATE_ID');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (e) {
      /* dibuat ulang di bawah */
    }
  }
  const f = DriveApp.createFolder('LHP Bawaslu Minahasa - Template');
  p.setProperty('FOLDER_TEMPLATE_ID', f.getId());
  return f;
}

// Membuat template bawaan: bagian tetap + penanda
function bangunTemplate_(jenis) {
  const doc = DocumentApp.create('Template LHP ' + JENIS[jenis]);
  const body = doc.getBody();
  const CENTER = DocumentApp.HorizontalAlignment.CENTER;
  body
    .setPageWidth(595.28)
    .setPageHeight(841.89)
    .setMarginTop(56.7)
    .setMarginBottom(56.7)
    .setMarginLeft(62.4)
    .setMarginRight(56.7);
  GAYA_ = { font: 'Times New Roman', ukuran: 11 };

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
  gaya_(body.appendParagraph('{{ALAMAT_KANTOR}}'), {
    tebal: true,
    ukuran: 10,
    sesudah: 2,
  });
  body.appendHorizontalRule();

  [
    'FORMULIR MODEL A',
    'LAPORAN HASIL PENGAWASAN',
    JUDUL_JENIS_[jenis],
    'NOMOR : {{NOMOR}}',
  ].forEach((t, i, a) =>
    gaya_(body.appendParagraph(t), {
      rata: CENTER,
      sebelum: i === 0 ? 10 : 0,
      sesudah: i === a.length - 1 ? 10 : 0,
    }),
  );

  BAGIAN_TEMPLATE_[jenis].forEach((b, i) => {
    gaya_(body.appendParagraph(ROMAWI_[i] + '.   ' + b[0]), {
      tebal: true,
      sebelum: 10,
      sesudah: 3,
    });
    gaya_(body.appendParagraph('{{BLOK:' + b[1] + '}}'));
  });

  [
    '{{KOTA}}, {{TANGGAL_LAPORAN}}',
    '{{JABATAN_TTD}}',
    '{{BLOK:NAMA_PENGAWAS}}',
  ].forEach((t, i) => {
    const p = body.appendParagraph(t);
    gaya_(p, { sebelum: i === 0 ? 24 : 0 });
    p.setIndentStart(276).setIndentFirstLine(276);
  });
  gaya_(body.appendParagraph('{{BLOK:DOKUMENTASI}}'));

  doc.saveAndClose();
  return doc.getId();
}

// ID template tiap jenis; dibuat otomatis kalau belum ada atau terhapus
function idTemplate_(jenis) {
  const p = PropertiesService.getScriptProperties();
  const kunci = 'TPL_' + jenis.toUpperCase();

  const ada = () => {
    const id = p.getProperty(kunci);
    if (!id) return null;
    try {
      return DriveApp.getFileById(id).isTrashed() ? null : id;
    } catch (e) {
      return null;
    }
  };

  return (
    ada() ||
    dalamKunci_(() => {
      const lagi = ada();
      if (lagi) return lagi;
      const id = bangunTemplate_(jenis);
      DriveApp.getFileById(id).moveTo(folderTemplate_());
      p.setProperty(kunci, id);
      return id;
    })
  );
}

/* ---------- Gaya dan penulisan ---------- */
function gaya_(p, o) {
  o = o || {};
  p.setFontFamily(GAYA_.font);
  p.setFontSize(o.ukuran || GAYA_.ukuran);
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

// HTML hasil dariTeks_() -> paragraf dan daftar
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

function isiSel_(sel, spec) {
  sel.setPaddingTop(1).setPaddingBottom(1).setPaddingLeft(2).setPaddingRight(2);
  const awal = sel.getChild(0).asParagraph();

  if (spec.teks !== undefined) {
    const baris = String(spec.teks).split('\n');
    if (baris[0]) awal.setText(baris[0]);
    gaya_(awal);
    baris.slice(1).forEach((b) => gaya_(sel.appendParagraph(b)));
    return;
  }

  gaya_(awal);
  if (spec.daftar) tulisDaftar_(sel, spec.daftar, spec.glyph, 0, false);
  else tulisHtml_(sel, spec.html, 0, false);
  if (sel.getNumChildren() > 1) awal.removeFromParent();
}

// Lebar kolom diskalakan mengikuti lebar halaman template ('total', dalam pt)
function tabelKv_(wadah, rows, level, total) {
  const dasar = level === 1 ? [24, 150, 12, 290] : [22, 22, 130, 12, 290];
  const jumlah = dasar.reduce((a, b) => a + b, 0);
  const lebar = dasar.map((w) => (w * total) / jumlah);
  const t = wadah.appendTable(rows.map(() => lebar.map(() => '')));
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

function bagianBertingkat_(wadah, ops, total) {
  let k = 0;
  ops.forEach((op) => {
    if (op.g) {
      gaya_(wadah.appendParagraph(++k + '.   ' + op.g), {
        sebelum: 3,
        sesudah: 1,
      });
    } else if (op.sub) {
      tabelKv_(
        wadah,
        op.sub.map((s, i) => ({
          huruf: s.huruf !== undefined ? s.huruf : abjad_(i),
          l: s.l,
          isi: s.isi,
        })),
        2,
        total,
      );
    } else if (op.blok) {
      gaya_(wadah.appendParagraph(++k + '.   ' + op.blok), {
        sebelum: 3,
        sesudah: 1,
      });
      tulisHtml_(wadah, op.html, 22, true);
    }
  });
}

function nihil_(wadah) {
  gaya_(wadah.appendParagraph('Nihil.'), { sesudah: 3 });
}

/* ---------- Mengisi template ---------- */
// Mengganti {{KUNCI}} sambil mempertahankan format teks sekitarnya
function ganti_(wadah, kunci, nilai) {
  const pola = '\\{\\{' + kunci + '\\}\\}';
  let r;
  while ((r = wadah.findText(pola))) {
    const t = r.getElement().asText();
    const a = r.getStartOffset();
    const b = r.getEndOffsetInclusive();
    const attr = t.getAttributes(a);
    t.deleteText(a, b);
    const v = String(nilai == null ? '' : nilai);
    if (v) {
      t.insertText(a, v);
      t.setAttributes(a, a + v.length - 1, attr);
    }
  }
}

// Pembungkus agar fungsi penulis (appendXxx) menyisipkan di posisi tertentu
function sisipDi_(body, index) {
  let i = index;
  return {
    appendParagraph: (t) => body.insertParagraph(i++, t),
    appendListItem: (t) => body.insertListItem(i++, t),
    appendTable: (c) => body.insertTable(i++, c),
    appendPageBreak: () => body.insertPageBreak(i++),
  };
}

function periksaPenanda_(body, dikenal) {
  const pola = '\\{\\{[A-Z_:]+\\}\\}';
  let r = body.findText(pola);
  while (r) {
    const t = r
      .getElement()
      .asText()
      .getText()
      .substring(r.getStartOffset(), r.getEndOffsetInclusive() + 1);
    if (!dikenal.includes(t)) {
      throw new Error(
        'TEMPLATE: penanda ' +
          t +
          ' tidak dikenali. Periksa ejaannya di template.',
      );
    }
    r = body.findText(pola, r);
  }
}

function sisipkanBlok_(body, nama, isi) {
  const cari = body.findText('\\{\\{BLOK:' + nama + '\\}\\}');
  if (!cari) return; // penanda tidak ada di template: bagian dilewati

  const teks = cari.getElement().asText();
  const par = teks.getParent();
  if (
    par.getType() !== DocumentApp.ElementType.PARAGRAPH ||
    par.getParent().getType() !== DocumentApp.ElementType.BODY_SECTION
  ) {
    throw new Error(
      'TEMPLATE: penanda {{BLOK:' +
        nama +
        '}} harus berada di paragraf biasa di badan dokumen (bukan di tabel atau daftar).',
    );
  }

  GAYA_ = {
    font: teks.getFontFamily(cari.getStartOffset()) || GAYA_.font,
    ukuran: teks.getFontSize(cari.getStartOffset()) || GAYA_.ukuran,
  };
  const indent = par.asParagraph().getIndentStart() || 0;

  isi(sisipDi_(body, body.getChildIndex(par)), indent);

  try {
    par.removeFromParent();
  } catch (e) {
    par.asParagraph().clear(); // paragraf terakhir dokumen tidak bisa dihapus
  }
}

function isiDariTemplate_(doc, r) {
  const body = doc.getBody();
  const lebar =
    body.getPageWidth() - body.getMarginLeft() - body.getMarginRight();
  const CENTER = DocumentApp.HorizontalAlignment.CENTER;
  const A = DocumentApp.GlyphType.LATIN_LOWER;
  const N = DocumentApp.GlyphType.NUMBER;
  const jenis = r.jenis;
  const pengawas = urai_(r.pengawas);
  const surat = urai_(r.surat_tugas);
  const saksi = urai_(r.dugaan_saksi);
  const tglLap = r.tanggal_laporan || r.tanggal_mulai;

  // 1. Nilai tunggal
  const skalar = {
    NOMOR: r.nomor_lhp || '(belum diterbitkan)',
    KOTA: r.kota_laporan || APP.KOTA,
    TANGGAL_LAPORAN: tglId_(tglLap),
    JABATAN_TTD: JABATAN_TTD_[jenis],
    ALAMAT_KANTOR: APP.ALAMAT,
  };
  [body, doc.getHeader(), doc.getFooter()].filter(Boolean).forEach((w) => {
    Object.keys(skalar).forEach((k) => ganti_(w, k, skalar[k]));
  });

  // 2. Blok dinamis
  const T = (v) => ({ teks: v ? String(v) : '-' });
  const H = (v) => ({ html: v || '' });
  const D = (items, glyph) => ({
    daftar: items.length ? items : ['-'],
    glyph: glyph,
  });
  const beri = (rows) =>
    rows.map((x, i) => Object.assign({ huruf: abjad_(i) }, x));

  const B = {};

  B.DATA_PENGAWAS = (w) => {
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
    tabelKv_(w, beri(dp), 1, lebar);
  };

  B.JENIS_TAHAPAN = (w) => {
    tabelKv_(
      w,
      beri([
        { l: 'Jenis Pemilihan', isi: T(r.jenis_pemilihan) },
        { l: 'Tahapan Pemilihan', isi: T(r.tahapan_diawasi) },
      ]),
      1,
      lebar,
    );
  };

  B.KEGIATAN = (w) => {
    tabelKv_(
      w,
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
      lebar,
    );
  };

  B.URAIAN = (w) => tulisHtml_(w, r.uraian_hasil, 0, true);

  B.DUGAAN = (w) => {
    const kol = [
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
    if (!(saksi.length > 0 || kol.some((c) => r[c]))) {
      nihil_(w);
      return;
    }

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
    bagianBertingkat_(w, ops, lebar);
  };

  B.SENGKETA = (w) => {
    const kol = [
      'sengketa_peserta',
      'sengketa_tempat',
      'sengketa_waktu',
      'sengketa_bentuk_objek',
      'sengketa_identitas_objek',
      'sengketa_kerugian',
      'sengketa_uraian',
    ];
    if (!(r.sengketa_tanggal_dikeluarkan || kol.some((c) => r[c]))) {
      nihil_(w);
      return;
    }

    bagianBertingkat_(
      w,
      [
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
      ],
      lebar,
    );
  };

  B.NAMA_PENGAWAS = (w, indent) => {
    pengawas.forEach((x, i) => {
      const p = w.appendParagraph(
        (pengawas.length > 1 ? i + 1 + '. ' : '') + x.nama,
      );
      gaya_(p, { sebelum: 34 });
      p.setIndentStart(indent).setIndentFirstLine(indent);
    });
  };

  B.DOKUMENTASI = (w) => {
    const foto = Db.semua('lampiran').filter(
      (x) => x.lhp_id === r.id && /^image\/(jpeg|png|gif)$/.test(x.mime),
    );
    if (!foto.length) return;
    w.appendPageBreak();
    gaya_(w.appendParagraph('DOKUMENTASI PENGAWASAN'), {
      tebal: true,
      rata: CENTER,
      sesudah: 8,
    });
    foto.forEach((x) => {
      try {
        const blob = DriveApp.getFileById(x.file_id).getBlob();
        const p = w.appendParagraph('');
        gaya_(p, { rata: CENTER, sesudah: 8 });
        const im = p.appendInlineImage(blob);
        const skala = Math.min(400 / im.getWidth(), 280 / im.getHeight(), 1);
        im.setWidth(Math.round(im.getWidth() * skala)).setHeight(
          Math.round(im.getHeight() * skala),
        );
      } catch (err) {
        console.error('Foto dilewati: ' + x.id, err);
      }
    });
  };

  // 3. Periksa penanda, lalu sisipkan semua blok
  periksaPenanda_(
    body,
    Object.keys(B).map((k) => '{{BLOK:' + k + '}}'),
  );
  Object.keys(B).forEach((k) => sisipkanBlok_(body, k, B[k]));
}

/* ---------- Membuat PDF ---------- */
// Mengembalikan ID file PDF di Drive
function buatPdf_(id) {
  const r = Db.cari('lhp', 'id', id);
  if (!r) throw new Error('TIDAK_ADA');

  const induk = DriveApp.getFolderById(
    PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
  );
  const salinan = DriveApp.getFileById(idTemplate_(r.jenis)).makeCopy(
    'LHP ' + id + ' (sementara)',
    subfolder_(induk, 'sementara'),
  );
  const docId = salinan.getId();

  try {
    const doc = DocumentApp.openById(docId);
    isiDariTemplate_(doc, r);
    doc.saveAndClose();

    const blob = DriveApp.getFileById(docId).getAs('application/pdf');
    blob.setName(namaBerkas_(r) + '.pdf');
    return subfolder_(subfolder_(induk, 'arsip'), String(r.tahun))
      .createFile(blob)
      .getId();
  } finally {
    try {
      DriveApp.getFileById(docId).setTrashed(true);
    } catch (e) {
      /* diabaikan */
    }
  }
}

// PDF lama dipindah ke folder versi-lama, bukan dihapus
function simpanVersiLama_(fileId, tahun) {
  try {
    const induk = DriveApp.getFolderById(
      PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
    );
    DriveApp.getFileById(fileId).moveTo(
      subfolder_(
        subfolder_(subfolder_(induk, 'arsip'), String(tahun)),
        'versi-lama',
      ),
    );
  } catch (e) {
    console.error(e);
  }
}

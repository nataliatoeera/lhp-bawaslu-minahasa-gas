function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle(APP.NAMA)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Dipakai di template. Jangan taruh rahasia di berkas .html, karena bisa dibaca lewat fungsi ini.
function include(nama) {
  return HtmlService.createHtmlOutputFromFile(nama).getContent();
}

function konfigPublik_() {
  return {
    nama: APP.NAMA,
    jenis: JENIS,
    status: STATUS,
    peran: Object.keys(PERAN)
      .filter((k) => PERAN[k].tampil)
      .map((k) => ({
        kunci: k,
        label: PERAN[k].label,
        ket: PERAN[k].ket,
        kartu: PERAN[k].kartu !== false,
      })),
    form: FORM,
    kota: APP.KOTA,
    lampiran: LAMPIRAN,
    arsip: ARSIP,
  };
}

function logoDataUri_() {
  try {
    return HtmlService.createHtmlOutputFromFile('Logo').getContent().trim();
  } catch (e) {
    return '';
  }
}

function labelRole_(role) {
  const p = Object.keys(PERAN)
    .map((k) => PERAN[k])
    .find((x) => x.role === role);
  return p ? p.label : role;
}

function menuUntuk_(role) {
  const menu = [
    { id: 'dashboard', label: 'Dashboard' },
    {
      id: 'lhp',
      label: 'LHP',
      grup: [
        {
          judul: 'Tahapan',
          item: [
            { id: 'lhp:pemilu', label: 'Pemilu' },
            { id: 'lhp:pemilihan', label: 'Pemilihan' },
          ],
        },
        { judul: 'Non-Tahapan', item: [{ id: 'lhp:pdpb', label: 'PDPB' }] },
      ],
    },
  ];
  if (['sekretariat', 'admin'].includes(role)) {
    menu.push({ id: 'verifikasi', label: 'Verifikasi' });
    menu.push({ id: 'arsip', label: 'Arsip' });
  }
  if (role === 'admin') menu.push({ id: 'pengguna', label: 'Pengguna' });
  return menu;
}

function butuhSesi_(token, bolehWajibGanti) {
  const u = Auth.pakai(token);
  if (!u) throw new Error('SESI_HABIS');
  if (u.ganti_sandi === '1' && !bolehWajibGanti) throw new Error('GANTI_SANDI');
  return u;
}

// Draft hanya terlihat oleh pembuatnya dan administrator
function bolehLihat_(u, r) {
  return r.status !== 'draft' || r.penyusun_id === u.id || u.role === 'admin';
}

function teks_(v) {
  const spasi = String(v || '')
    .replace(/<\/(p|li)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ');
  return dekode_(spasi).replace(/\s+/g, ' ').trim();
}

function ringkas_(r, nama) {
  return {
    id: r.id,
    jenis: r.jenis,
    status: r.status,
    nomor: r.nomor_lhp,
    mulai: r.tanggal_mulai,
    selesai: r.tanggal_selesai,
    ringkasan: teks_(r.tujuan).slice(0, 140),
    penyusun: nama[r.penyusun_id] || '-',
    diajukan: r.diajukan_at,
  };
}

// Jalankan sekali dari editor setelah kode memakai layanan Google baru, agar izinnya disetujui.
function izinkan() {
  return 'ok';
}

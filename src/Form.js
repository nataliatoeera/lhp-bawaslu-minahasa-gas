function fieldJenis_(jenis) {
  const hasil = [];
  FORM.forEach((b) => {
    if (b.jenis && !b.jenis.includes(jenis)) return;
    b.isi.forEach((f) => {
      if (!f.jenis || f.jenis.includes(jenis)) hasil.push(f);
    });
  });
  return hasil;
}

function labelField_(f, jenis) {
  return (f.labelJenis && f.labelJenis[jenis]) || f.label;
}

function tanggalSah_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function urai_(s) {
  try {
    const a = JSON.parse(s || '[]');
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return [];
  }
}

function bersihDaftar_(f, v, label, galat) {
  const hasil = [];
  (Array.isArray(v) ? v : []).slice(0, 30).forEach((r, i) => {
    const item = {};
    let berisi = false;
    f.kolom.forEach((c) => {
      const t = String((r && r[c.k]) == null ? '' : r[c.k]).trim();
      item[c.k] = t;
      if (t) berisi = true;
    });
    if (!berisi) return; // baris kosong dibuang

    f.kolom.forEach((c) => {
      const t = item[c.k];
      const awal = label + ' baris ' + (i + 1) + ': ' + c.label;
      if (c.wajib && !t) galat.push(awal + ' wajib diisi.');
      if (t.length > 500) galat.push(awal + ' terlalu panjang.');
      if (c.tipe === 'tanggal' && t && !tanggalSah_(t))
        galat.push(awal + ' bukan tanggal yang valid.');
    });
    hasil.push(item);
  });
  return hasil;
}

// Hanya kolom milik jenis ini yang diambil; kiriman lain diabaikan.
function bersihkan_(jenis, data) {
  const galat = [];
  const nilai = {};
  const hariIni = Utilities.formatDate(
    new Date(),
    'Asia/Makassar',
    'yyyy-MM-dd',
  );

  fieldJenis_(jenis).forEach((f) => {
    const label = labelField_(f, jenis);

    if (f.tipe === 'daftar') {
      const baris = bersihDaftar_(f, data[f.k], label, galat);
      if (f.wajib && baris.length === 0)
        galat.push(label + ' wajib diisi (minimal satu baris).');
      nilai[f.k] = JSON.stringify(baris);
      return;
    }

    let v = String(data[f.k] == null ? '' : data[f.k])
      .replace(/\r\n?/g, '\n')
      .trim();
    if (f.wajib && !v) {
      galat.push(label + ' wajib diisi.');
      nilai[f.k] = '';
      return;
    }

    if (f.tipe === 'tanggal') {
      if (v && !tanggalSah_(v)) {
        galat.push(label + ' bukan tanggal yang valid.');
        v = '';
      } else if (v && f.bukanMasaDepan && v > hariIni) {
        galat.push(label + ' tidak boleh melewati hari ini.');
        v = '';
      }
    } else if (f.tipe === 'uraian') {
      if (v.length > 30000)
        galat.push(label + ' terlalu panjang (maksimal 30.000 karakter).');
      v = dariTeks_(v);
      if (v.length > 45000)
        galat.push(label + ' terlalu panjang untuk disimpan.');
    } else if (v.length > (f.tipe === 'area' ? 2000 : 255)) {
      galat.push(label + ' terlalu panjang.');
    }
    nilai[f.k] = v;
  });

  const mulai = nilai.tanggal_mulai;
  const selesai = nilai.tanggal_selesai;
  if (mulai && selesai) {
    if (selesai < mulai)
      galat.push('Tanggal selesai tidak boleh sebelum tanggal mulai.');
    else if (selesai === mulai) nilai.tanggal_selesai = ''; // satu hari
  }

  return { nilai, galat };
}

// Harus dipanggil di dalam dalamKunci_()
function catatStatus_(lhpId, dari, ke, userId, catatan) {
  Db.sisip('log_status', {
    id: Db.idBaru('log_status'),
    lhp_id: lhpId,
    dari,
    ke,
    user_id: userId,
    catatan,
    waktu: new Date().toISOString(),
  });
}

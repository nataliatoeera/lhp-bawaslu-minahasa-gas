const Db = {
  _ss: null,

  ss() {
    if (!this._ss) {
      const id =
        PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
      if (!id) throw new Error('Spreadsheet belum dibuat. Jalankan setup().');
      this._ss = SpreadsheetApp.openById(id);
    }
    return this._ss;
  },

  sheet(nama) {
    const sh = this.ss().getSheetByName(nama);
    if (!sh) throw new Error('Sheet tidak ditemukan: ' + nama);
    return sh;
  },

  semua(nama) {
    const nilai = this.sheet(nama).getDataRange().getValues();
    const kolom = nilai.shift();
    return nilai
      .filter((r) => r[0] !== '')
      .map((r) => {
        const o = {};
        kolom.forEach(
          (k, i) =>
            (o[k] = r[i] === null || r[i] === undefined ? '' : String(r[i])),
        );
        return o;
      });
  },

  cari(nama, kolom, nilai) {
    return this.semua(nama).find((o) => o[kolom] === String(nilai)) || null;
  },

  // Panggil di dalam dalamKunci_()
  idBaru(nama) {
    const sh = this.sheet(nama);
    const n = sh.getLastRow();
    return n < 2 ? '1' : String(Number(sh.getRange(n, 1).getValue()) + 1);
  },

  sisip(nama, data) {
    const sh = this.sheet(nama);
    const kolom = SKEMA[nama];
    const baris = sh.getLastRow() + 1;
    const r = sh.getRange(baris, 1, 1, kolom.length);
    r.setNumberFormat('@');
    r.setValues([
      kolom.map((k) =>
        data[k] === undefined || data[k] === null ? '' : String(data[k]),
      ),
    ]);
    return data;
  },

  ubah(nama, kunci, nilaiKunci, patch) {
    const sh = this.sheet(nama);
    const nilai = sh.getDataRange().getValues();
    const kolom = nilai[0];
    const ik = kolom.indexOf(kunci);
    Object.keys(patch).forEach((k) => {
      if (kolom.indexOf(k) === -1)
        throw new Error('Kolom tidak ada: ' + k + '. Jalankan setup().');
    });
    for (let i = 1; i < nilai.length; i++) {
      if (String(nilai[i][ik]) === String(nilaiKunci)) {
        kolom.forEach((k, j) => {
          if (patch[k] !== undefined) nilai[i][j] = String(patch[k] ?? '');
        });
        const r = sh.getRange(i + 1, 1, 1, kolom.length);
        r.setNumberFormat('@');
        r.setValues([nilai[i].map((v) => String(v ?? ''))]);
        return true;
      }
    }
    return false;
  },

  hapus(nama, kunci, nilaiKunci) {
    const sh = this.sheet(nama);
    const nilai = sh.getDataRange().getValues();
    const ik = nilai[0].indexOf(kunci);
    for (let i = 1; i < nilai.length; i++) {
      if (String(nilai[i][ik]) === String(nilaiKunci)) {
        sh.deleteRow(i + 1);
        return true;
      }
    }
    return false;
  },
};

// Semua penulisan dan penomoran dibungkus ini agar dua orang tidak bentrok
function dalamKunci_(fn) {
  const kunci = LockService.getScriptLock();
  kunci.waitLock(30000);
  try {
    return fn();
  } finally {
    kunci.releaseLock();
  }
}

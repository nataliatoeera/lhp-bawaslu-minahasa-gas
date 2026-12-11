function wajibModeSetup_() {
  if (
    PropertiesService.getScriptProperties().getProperty('MODE_SETUP') !== 'ya'
  ) {
    throw new Error('Mode setup tidak aktif.');
  }
}

// Jalankan sekali dari editor. Aman diulang.
function setup() {
  wajibModeSetup_();
  const props = PropertiesService.getScriptProperties();

  let ss;
  const id = props.getProperty('SPREADSHEET_ID');
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('LHP Bawaslu Minahasa - Data');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }

  Object.keys(SKEMA).forEach((nama) => {
    const kolom = SKEMA[nama];
    const sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
    sh.getRange(1, 1, 1, kolom.length)
      .setNumberFormat('@')
      .setValues([kolom])
      .setFontWeight('bold');
    sh.setFrozenRows(1);
    if (sh.getMaxRows() > 1)
      sh.getRange(2, 1, sh.getMaxRows() - 1, kolom.length).setNumberFormat('@');
  });

  // Hapus sheet bawaan (namanya tergantung bahasa)
  ss.getSheets()
    .filter((s) => !SKEMA[s.getName()])
    .forEach((s) => ss.deleteSheet(s));

  if (!props.getProperty('PEPPER')) {
    props.setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid());
  }
  if (!props.getProperty('FOLDER_ID')) {
    props.setProperty(
      'FOLDER_ID',
      DriveApp.createFolder('LHP Bawaslu Minahasa - Berkas').getId(),
    );
  }

  Logger.log('Spreadsheet: ' + ss.getUrl());
}

// Isi dulu Script Properties: U_NIP, U_NAMA, U_ROLE (sekretariat | admin), U_PASSWORD
function buatPengguna() {
  wajibModeSetup_();
  const p = PropertiesService.getScriptProperties();
  const nip = String(p.getProperty('U_NIP') || '').replace(/\s+/g, '');
  const nama = p.getProperty('U_NAMA');
  const role = p.getProperty('U_ROLE');
  const password = p.getProperty('U_PASSWORD');

  if (
    !nip ||
    !nama ||
    !password ||
    !['sekretariat', 'admin', 'panwascam', 'pkd'].includes(role)
  ) {
    throw new Error(
      'Isi U_NIP, U_NAMA, U_ROLE, dan U_PASSWORD di Script Properties.',
    );
  }
  if (password.length < 12) throw new Error('Password minimal 12 karakter.');

  dalamKunci_(() => {
    if (Db.cari('users', 'nip', nip)) throw new Error('NIP sudah terdaftar.');
    const salt = Auth.garam();
    const sekarang = new Date().toISOString();
    Db.sisip('users', {
      id: Db.idBaru('users'),
      nip,
      nama,
      jabatan: '',
      role,
      aktif: '1',
      email: '',
      hash: Auth.hash(password, salt),
      salt,
      dibuat: sekarang,
      diubah: sekarang,
    });
  });

  p.deleteProperty('U_PASSWORD'); // password tidak tersimpan setelah dipakai
  Logger.log('Pengguna dibuat: ' + nama + ' (' + role + ')');
}

function buatBanyakPengguna() {
  wajibModeSetup_();

  const daftarPengguna = [
    /*{
      nip: '197001012000011001',
      nama: 'El Shaddai Langi',
      role: 'admin',
      password: 'Password123!',
    },
    {
      nip: '197001012000011002',
      nama: 'Angelica Wangkai',
      role: 'sekretariat',
      password: 'Password123!',
    },*/
    {
      nip: '197001012000011003',
      nama: 'Clint Langi',
      role: 'sekretariat',
      password: 'Password123!',
    },
  ];

  dalamKunci_(() => {
    daftarPengguna.forEach((u) => {
      const nipBersih = String(u.nip).replace(/\s+/g, '');
      if (Db.cari('users', 'nip', nipBersih)) {
        Logger.log('Dilewati (NIP sudah ada): ' + nipBersih);
        return;
      }
      if (u.password.length < 12) {
        Logger.log('Dilewati (Password < 12 karakter): ' + u.nama);
        return;
      }
      const salt = Auth.garam();
      const sekarang = new Date().toISOString();
      Db.sisip('users', {
        id: Db.idBaru('users'),
        nip: nipBersih,
        nama: u.nama,
        jabatan: '',
        role: u.role,
        aktif: '1',
        email: '',
        hash: Auth.hash(u.password, salt),
        salt,
        dibuat: sekarang,
        diubah: sekarang,
      });
      Logger.log('Berhasil dibuat: ' + u.nama + ' (' + u.role + ')');
    });
  });
}

// Satu LHP berstatus "diajukan" untuk menguji tampilan
function contohLhp() {
  wajibModeSetup_();
  const user = Db.semua('users')[0];
  if (!user) throw new Error('Buat pengguna dulu.');

  dalamKunci_(() => {
    const hari = Utilities.formatDate(
      new Date(),
      'Asia/Makassar',
      'yyyy-MM-dd',
    );
    const sekarang = new Date().toISOString();
    Db.sisip('lhp', {
      id: Db.idBaru('lhp'),
      jenis: 'pdpb',
      status: 'diajukan',
      penyusun_id: user.id,
      tanggal_mulai: hari,
      tanggal_selesai: '',
      kota_laporan: APP.KOTA,
      pengawas: JSON.stringify([{ nama: user.nama, jabatan: user.jabatan }]),
      tujuan: 'Contoh LHP untuk menguji tampilan daftar.',
      uraian_hasil: 'Contoh uraian.',
      tempat: 'Kantor Bawaslu',
      diajukan_at: sekarang,
      dibuat: sekarang,
      diubah: sekarang,
    });
  });
}

// Membuat ketiga template sekarang (jika belum ada) dan menampilkan tautannya
function siapkanTemplate() {
  wajibModeSetup_();
  Object.keys(JENIS).forEach((j) => {
    Logger.log(
      'Template ' +
        JENIS[j] +
        ': ' +
        DriveApp.getFileById(idTemplate_(j)).getUrl(),
    );
  });
}

// Mengembalikan template ke bawaan. Template lama diganti namanya, tidak dihapus.
function setelUlangTemplate() {
  wajibModeSetup_();
  const p = PropertiesService.getScriptProperties();
  const tgl = Utilities.formatDate(
    new Date(),
    'Asia/Makassar',
    'yyyy-MM-dd HH:mm',
  );
  Object.keys(JENIS).forEach((j) => {
    const kunci = 'TPL_' + j.toUpperCase();
    const id = p.getProperty(kunci);
    if (id) {
      try {
        const f = DriveApp.getFileById(id);
        f.setName(f.getName() + ' (lama ' + tgl + ')');
      } catch (e) {
        /* diabaikan */
      }
      p.deleteProperty(kunci);
    }
  });
  Logger.log(
    'Template akan dibuat ulang saat dibutuhkan, atau jalankan siapkanTemplate().',
  );
}

// Darurat: ganti kata sandi akun yang sudah ada. Isi U_NIP dan U_PASSWORD di Script Properties.
function setSandiPengguna() {
  wajibModeSetup_();
  const p = PropertiesService.getScriptProperties();
  const nip = String(p.getProperty('U_NIP') || '').replace(/\s+/g, '');
  const sandi = p.getProperty('U_PASSWORD');
  if (!nip || !sandi)
    throw new Error('Isi U_NIP dan U_PASSWORD di Script Properties.');
  if (sandi.length < 12) throw new Error('Password minimal 12 karakter.');

  dalamKunci_(() => {
    const u = Db.cari('users', 'nip', nip);
    if (!u) throw new Error('NIP tidak ditemukan.');
    const salt = Auth.garam();
    Db.ubah('users', 'id', u.id, {
      hash: Auth.hash(sandi, salt),
      salt: salt,
      aktif: '1',
      ganti_sandi: '',
      sesi_min: String(Date.now()),
      diubah: new Date().toISOString(),
    });
    CacheService.getScriptCache().remove('gagal:' + nip);
  });

  p.deleteProperty('U_PASSWORD');
  Logger.log('Kata sandi diganti untuk NIP ' + nip);
}

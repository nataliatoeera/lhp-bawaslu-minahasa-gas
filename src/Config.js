const APP = {
  NAMA: 'Sistem Tata Kelola LHP',
  KOTA: 'Tondano',
  ALAMAT: 'Jl. Manguni, Kelurahan Sasaran, Tondano Utara, Kode Pos 956511',
  VERIFIKASI_SENDIRI: false, // true = boleh memverifikasi LHP buatan sendiri
  SESI_DETIK: 21600, // batas maksimum CacheService (6 jam)
  GAGAL_LOGIN_MAKS: 5,
  KUNCI_DETIK: 900, // kunci 15 menit setelah terlalu banyak percobaan
  BATAS_HARI: 3, // antrian verifikasi ditandai merah jika menunggu sejak sekian hari
  CSV_PEMISAH: ';', // ubah ke ',' jika Excel di komputer Anda memakai pengaturan regional Inggris
};

// tampil:false = disembunyikan (tidak dihapus). kartu:false = tidak berbentuk kartu.
const PERAN = {
  sekretariat: {
    label: 'Sekretariat Bawaslu',
    ket: 'Menyusun dan memverifikasi LHP',
    role: 'sekretariat',
    tampil: true,
  },
  administrator: {
    label: 'Administrator',
    ket: '',
    role: 'admin',
    tampil: true,
    kartu: false,
  },
  panwascam: {
    label: 'Panwascam',
    ket: 'Memeriksa kelengkapan LHP',
    role: 'panwascam',
    tampil: false,
  },
  pkd: { label: 'PKD', ket: 'Menyetujui LHP', role: 'pkd', tampil: false },
};

const JENIS = { pemilu: 'Pemilu', pemilihan: 'Pemilihan', pdpb: 'PDPB' };

const STATUS = {
  draft: 'Draft',
  diajukan: 'Diajukan',
  perlu_perbaikan: 'Perlu Perbaikan',
  terverifikasi: 'Terverifikasi',
  final: 'Final',
};

// Dipakai di tahap penomoran. Isi kode Pemilihan yang benar.
const KODE_NOMOR = {
  pemilu: 'PM.01.03',
  pemilihan: 'PM.01.03',
  pdpb: 'PM.01.03',
};

// Urutan kolom = urutan di spreadsheet. Jangan diubah sembarangan setelah ada data.
const SKEMA = {
  users: [
    'id',
    'nip',
    'nama',
    'jabatan',
    'role',
    'aktif',
    'email',
    'hash',
    'salt',
    'dibuat',
    'diubah',
    'ganti_sandi',
    'sesi_min',
  ],
  log_admin: ['id', 'waktu', 'admin_id', 'aksi', 'target_id', 'keterangan'],
  lhp: [
    'id',
    'jenis',
    'status',
    'nomor_lhp',
    'tahun',
    'urutan',
    'penyusun_id',
    'verifikator_id',
    'tanggal_mulai',
    'tanggal_selesai',
    'tanggal_laporan',
    'kota_laporan',
    'alamat_pengawas',
    'pengawas',
    'surat_tugas',
    'tahapan_diawasi',
    'jenis_pemilihan',
    'bentuk',
    'tujuan',
    'sasaran',
    'tempat',
    'uraian_hasil',
    'dugaan_peristiwa',
    'dugaan_tempat',
    'dugaan_waktu',
    'dugaan_pelaku',
    'dugaan_alamat',
    'dugaan_saksi',
    'dugaan_pasal',
    'dugaan_alat_bukti',
    'dugaan_barang_bukti',
    'dugaan_uraian',
    'dugaan_jenis',
    'dugaan_fakta',
    'dugaan_analisa',
    'dugaan_tindak_lanjut',
    'sengketa_peserta',
    'sengketa_tempat',
    'sengketa_waktu',
    'sengketa_bentuk_objek',
    'sengketa_identitas_objek',
    'sengketa_tanggal_dikeluarkan',
    'sengketa_kerugian',
    'sengketa_uraian',
    'catatan_verifikasi',
    'diajukan_at',
    'diverifikasi_at',
    'pdf_file_id',
    'dibuat',
    'diubah',
  ],
  lampiran: [
    'id',
    'lhp_id',
    'nama_asli',
    'file_id',
    'mime',
    'ukuran',
    'diunggah_oleh',
    'dibuat',
  ],
  log_status: ['id', 'lhp_id', 'dari', 'ke', 'user_id', 'catatan', 'waktu'],
  checklist: [
    'id',
    'lhp_id',
    'butir',
    'sesuai',
    'keterangan',
    'verifikator_id',
    'waktu',
  ],
  counter: ['tahun', 'terakhir'],
  arsip: [
    'id',
    'lhp_id',
    'nama_asli',
    'file_id',
    'mime',
    'ukuran',
    'urutan',
    'diunggah_oleh',
    'dibuat',
  ],
};

const SEMUA_ = ['pemilu', 'pemilihan', 'pdpb'];
const PL_ = ['pemilu', 'pemilihan'];

// tipe: teks | area | uraian (teks -> HTML) | tanggal | daftar (baris dinamis)
const FORM = [
  {
    judul: 'Data Pengawas',
    isi: [
      {
        k: 'tahapan_diawasi',
        label: 'Tahapan yang diawasi',
        tipe: 'teks',
        jenis: ['pemilu'],
      },
      {
        k: 'pengawas',
        label: 'Nama pelaksana tugas pengawasan dan jabatan',
        tipe: 'daftar',
        wajib: true,
        tambah: 'Tambah pengawas',
        kolom: [
          { k: 'nama', label: 'Nama', wajib: true },
          { k: 'jabatan', label: 'Jabatan' },
        ],
      },
      {
        k: 'surat_tugas',
        label: 'Nomor dan tanggal surat perintah tugas',
        tipe: 'daftar',
        tambah: 'Tambah surat tugas',
        kolom: [
          { k: 'nomor', label: 'Nomor surat' },
          { k: 'tanggal', label: 'Tanggal surat', tipe: 'tanggal' },
        ],
      },
      { k: 'alamat_pengawas', label: 'Alamat', tipe: 'area', baris: 2 },
    ],
  },
  {
    judul: 'Jenis dan Tahapan Pemilihan yang Diawasi',
    jenis: ['pemilihan'],
    isi: [
      { k: 'jenis_pemilihan', label: 'Jenis pemilihan', tipe: 'teks' },
      { k: 'tahapan_diawasi', label: 'Tahapan pemilihan', tipe: 'teks' },
    ],
  },
  {
    judul: 'Kegiatan Pengawasan',
    isi: [
      { k: 'bentuk', label: 'Bentuk', tipe: 'teks' },
      { k: 'tujuan', label: 'Tujuan', tipe: 'uraian', wajib: true },
      { k: 'sasaran', label: 'Sasaran', tipe: 'uraian' },
      {
        k: 'tanggal_mulai',
        label: 'Tanggal mulai',
        tipe: 'tanggal',
        wajib: true,
        bukanMasaDepan: true,
      },
      {
        k: 'tanggal_selesai',
        label: 'Tanggal selesai (kosongkan jika hanya satu hari)',
        tipe: 'tanggal',
        bukanMasaDepan: true,
      },
      { k: 'tempat', label: 'Tempat', tipe: 'area', baris: 2 },
    ],
  },
  {
    judul: 'Uraian Singkat Hasil Pengawasan',
    isi: [
      {
        k: 'uraian_hasil',
        label: 'Uraian singkat hasil pengawasan',
        tipe: 'uraian',
        wajib: true,
      },
    ],
  },
  {
    judul: 'Informasi Dugaan Pelanggaran',
    jenis: PL_,
    petunjuk: 'Kosongkan seluruh bagian ini jika tidak ada dugaan pelanggaran.',
    isi: [
      { k: 'dugaan_peristiwa', label: 'Peristiwa', tipe: 'area', baris: 2 },
      { k: 'dugaan_tempat', label: 'Tempat kejadian', tipe: 'teks' },
      { k: 'dugaan_waktu', label: 'Waktu kejadian', tipe: 'teks' },
      { k: 'dugaan_pelaku', label: 'Pelaku', tipe: 'teks' },
      { k: 'dugaan_alamat', label: 'Alamat', tipe: 'teks' },
      {
        k: 'dugaan_pasal',
        label: 'Pasal yang diduga dilanggar',
        tipe: 'uraian',
        jenis: ['pemilihan'],
      },
      {
        k: 'dugaan_saksi',
        label: 'Saksi-saksi',
        tipe: 'daftar',
        tambah: 'Tambah saksi',
        kolom: [
          { k: 'nama', label: 'Nama' },
          { k: 'alamat', label: 'Alamat' },
        ],
      },
      {
        k: 'dugaan_alat_bukti',
        label: 'Alat bukti',
        labelJenis: { pemilihan: 'Bukti' },
        tipe: 'uraian',
      },
      {
        k: 'dugaan_barang_bukti',
        label: 'Barang bukti',
        tipe: 'uraian',
        jenis: ['pemilu'],
      },
      {
        k: 'dugaan_uraian',
        label: 'Uraian singkat dugaan pelanggaran',
        tipe: 'uraian',
      },
      {
        k: 'dugaan_jenis',
        label: 'Jenis dugaan pelanggaran',
        tipe: 'uraian',
        jenis: ['pemilihan'],
      },
      { k: 'dugaan_fakta', label: 'Fakta dan keterangan', tipe: 'uraian' },
      { k: 'dugaan_analisa', label: 'Analisa', tipe: 'uraian' },
      {
        k: 'dugaan_tindak_lanjut',
        label: 'Tindak lanjut',
        tipe: 'uraian',
        jenis: ['pemilihan'],
      },
    ],
  },
  {
    judul: 'Informasi Potensi Sengketa',
    jenis: PL_,
    petunjuk: 'Kosongkan seluruh bagian ini jika tidak ada potensi sengketa.',
    isi: [
      {
        k: 'sengketa_peserta',
        label: 'Peserta Pemilu',
        labelJenis: { pemilihan: 'Peserta Pemilihan' },
        tipe: 'teks',
      },
      { k: 'sengketa_tempat', label: 'Tempat kejadian', tipe: 'teks' },
      { k: 'sengketa_waktu', label: 'Waktu kejadian', tipe: 'teks' },
      {
        k: 'sengketa_bentuk_objek',
        label: 'Bentuk objek sengketa',
        tipe: 'teks',
      },
      {
        k: 'sengketa_identitas_objek',
        label: 'Identitas objek sengketa',
        tipe: 'teks',
      },
      {
        k: 'sengketa_tanggal_dikeluarkan',
        label: 'Hari/tanggal dikeluarkan',
        tipe: 'tanggal',
      },
      { k: 'sengketa_kerugian', label: 'Kerugian langsung', tipe: 'teks' },
      {
        k: 'sengketa_uraian',
        label: 'Uraian singkat potensi sengketa',
        tipe: 'uraian',
      },
    ],
  },
  {
    judul: 'Penutup',
    isi: [
      { k: 'kota_laporan', label: 'Kota', tipe: 'teks' },
      { k: 'tanggal_laporan', label: 'Tanggal laporan', tipe: 'tanggal' },
    ],
  },
];

const CHECKLIST = [
  {
    k: 'pengawas',
    label: 'Data pengawas (nama, jabatan, surat tugas, alamat) lengkap',
  },
  {
    k: 'kegiatan',
    label:
      'Kegiatan pengawasan (bentuk, tujuan, sasaran, waktu, tempat) lengkap',
  },
  {
    k: 'uraian',
    label: 'Uraian singkat hasil pengawasan jelas, faktual, dan runtut',
  },
  {
    k: 'dugaan',
    label:
      'Informasi dugaan pelanggaran dan potensi sengketa sesuai (atau dikosongkan bila nihil)',
    jenis: ['pemilu', 'pemilihan'],
  },
  { k: 'format', label: 'Format dan tata bahasa sesuai formulir' },
];

function checklistJenis_(jenis) {
  return CHECKLIST.filter((b) => !b.jenis || b.jenis.includes(jenis));
}

const LAMPIRAN = {
  MAKS_BERKAS: 20,
  MAKS_FOTO: 1536 * 1024,
  MAKS_PDF: 3 * 1024 * 1024,
  MAKS_TOTAL: 25 * 1024 * 1024,
};

const ARSIP = {
  MAKS_BERKAS: 40,
  MAKS_FOTO: 2 * 1024 * 1024,
  MAKS_PDF: 4 * 1024 * 1024,
  MAKS_TOTAL: 40 * 1024 * 1024,
};

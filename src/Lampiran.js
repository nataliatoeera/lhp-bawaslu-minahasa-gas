function folderLampiran_(lhpId) {
  const induk = DriveApp.getFolderById(
    PropertiesService.getScriptProperties().getProperty('FOLDER_ID'),
  );
  return subfolder_(subfolder_(induk, 'lampiran'), String(lhpId));
}

function bolehKelolaLampiran_(u, r) {
  return (
    !!r &&
    r.penyusun_id === u.id &&
    ['draft', 'perlu_perbaikan'].includes(r.status)
  );
}

function api_unggahLampiran(token, lhpId, nama, base64) {
  const u = butuhSesi_(token);
  const r = Db.cari('lhp', 'id', lhpId);
  if (!r) throw new Error('TIDAK_ADA');
  if (!bolehKelolaLampiran_(u, r)) throw new Error('DILARANG');

  nama =
    String(nama || 'berkas')
      .replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_')
      .trim()
      .slice(0, 120) || 'berkas';
  const galat = (t) => ({ ok: false, galat: [nama + ': ' + t] });

  let bytes;
  try {
    bytes = Utilities.base64Decode(String(base64 || ''));
  } catch (e) {
    return galat('data tidak valid.');
  }
  if (!bytes.length) return galat('berkas kosong.');

  // Jenis ditentukan dari isi berkas (byte Java bertanda: 0xFF = -1, 0xD8 = -40)
  const jpeg =
    bytes.length > 3 && bytes[0] === -1 && bytes[1] === -40 && bytes[2] === -1;
  const pdf =
    bytes.length > 4 &&
    bytes[0] === 37 &&
    bytes[1] === 80 &&
    bytes[2] === 68 &&
    bytes[3] === 70;
  if (!jpeg && !pdf)
    return galat('hanya foto (JPG/PNG) dan PDF yang diperbolehkan.');
  if (jpeg && bytes.length > LAMPIRAN.MAKS_FOTO)
    return galat('ukuran foto terlalu besar.');
  if (pdf && bytes.length > LAMPIRAN.MAKS_PDF)
    return galat('ukuran PDF melebihi 3 MB.');

  const mime = jpeg ? 'image/jpeg' : 'application/pdf';
  if (jpeg && !/\.jpe?g$/i.test(nama))
    nama = nama.replace(/\.[^.]*$/, '') + '.jpg';
  if (pdf && !/\.pdf$/i.test(nama))
    nama = nama.replace(/\.[^.]*$/, '') + '.pdf';

  const ada = Db.semua('lampiran').filter((x) => x.lhp_id === r.id);
  if (ada.length >= LAMPIRAN.MAKS_BERKAS)
    return galat(
      'jumlah lampiran sudah mencapai ' + LAMPIRAN.MAKS_BERKAS + ' berkas.',
    );
  if (
    ada.reduce((n, x) => n + Number(x.ukuran || 0), 0) + bytes.length >
    LAMPIRAN.MAKS_TOTAL
  ) {
    return galat('total ukuran lampiran melebihi 25 MB.');
  }

  // Berkas dibuat di luar kunci (lambat); barisnya dicatat di dalam kunci
  const berkas = folderLampiran_(r.id).createFile(
    Utilities.newBlob(bytes, mime, nama),
  );
  try {
    return dalamKunci_(() => {
      if (!bolehKelolaLampiran_(u, Db.cari('lhp', 'id', r.id)))
        throw new Error('DILARANG');
      const id = Db.idBaru('lampiran');
      Db.sisip('lampiran', {
        id: id,
        lhp_id: r.id,
        nama_asli: nama,
        file_id: berkas.getId(),
        mime: mime,
        ukuran: bytes.length,
        diunggah_oleh: u.id,
        dibuat: new Date().toISOString(),
      });
      return { ok: true, id: id };
    });
  } catch (e) {
    berkas.setTrashed(true);
    throw e;
  }
}

function api_hapusLampiran(token, id) {
  const u = butuhSesi_(token);
  const l = Db.cari('lampiran', 'id', id);
  if (!l) throw new Error('TIDAK_ADA');
  if (!bolehKelolaLampiran_(u, Db.cari('lhp', 'id', l.lhp_id)))
    throw new Error('DILARANG');

  dalamKunci_(() => Db.hapus('lampiran', 'id', l.id));
  try {
    DriveApp.getFileById(l.file_id).setTrashed(true);
  } catch (e) {
    console.error(e);
  }
  return { ok: true };
}

function api_ambilBerkas(token, id) {
  const u = butuhSesi_(token);
  const l = Db.cari('lampiran', 'id', id);
  const r = l ? Db.cari('lhp', 'id', l.lhp_id) : null;
  if (!r || !bolehLihat_(u, r)) throw new Error('TIDAK_ADA');

  const blob = DriveApp.getFileById(l.file_id).getBlob();
  return {
    nama: l.nama_asli,
    mime: l.mime,
    base64: Utilities.base64Encode(blob.getBytes()),
  };
}

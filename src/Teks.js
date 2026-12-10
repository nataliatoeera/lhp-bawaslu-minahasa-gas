function esc_(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function dekode_(h) {
  return String(h)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * Teks biasa -> HTML aman. "- butir" jadi poin, "1. butir" jadi nomor,
 * baris kosong memisahkan paragraf, baris berawalan dua spasi melanjutkan butir sebelumnya.
 * Semua teks di-escape, jadi HTML yang diketik pengguna tampil apa adanya.
 */
function dariTeks_(teks) {
  teks = String(teks || '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!teks) return '';

  const blok = [];
  let jeda = false;

  teks.split('\n').forEach((mentah) => {
    if (mentah.trim() === '') {
      jeda = true;
      return;
    }

    const baris = mentah.replace(/\s+$/, '');
    const akhir = blok.length - 1;
    let jenis = null;
    let isi = '';
    let m;

    if ((m = baris.match(/^\s*[-*•]\s+(.+)$/))) {
      jenis = 'ul';
      isi = m[1];
    } else if ((m = baris.match(/^\s*\d+[.)]\s+(.+)$/))) {
      jenis = 'ol';
      isi = m[1];
    }

    if (jenis) {
      // Butir sejenis tetap satu daftar walau diselingi baris kosong
      if (akhir >= 0 && blok[akhir].jenis === jenis)
        blok[akhir].item.push([isi.trim()]);
      else blok.push({ jenis, item: [[isi.trim()]] });
    } else if (
      !jeda &&
      akhir >= 0 &&
      blok[akhir].jenis !== 'p' &&
      /^\s{2,}\S/.test(mentah)
    ) {
      const it = blok[akhir].item;
      it[it.length - 1].push(baris.trim());
    } else if (!jeda && akhir >= 0 && blok[akhir].jenis === 'p') {
      blok[akhir].item[0].push(baris.trim());
    } else {
      blok.push({ jenis: 'p', item: [[baris.trim()]] });
    }
    jeda = false;
  });

  return blok
    .map((b) => {
      const item = b.item.map((baris) => baris.map(esc_).join('<br>'));
      return b.jenis === 'p'
        ? '<p>' + item[0] + '</p>'
        : '<' +
            b.jenis +
            '>' +
            item.map((x) => '<li>' + x + '</li>').join('') +
            '</' +
            b.jenis +
            '>';
    })
    .join('');
}

/** HTML hasil dariTeks_() -> teks asli untuk textarea. */
function keTeks_(html) {
  html = String(html || '');
  if (!html.trim()) return '';

  const blok = [];
  const re = /<(p|ul|ol)>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1] === 'p') {
      blok.push(dekode_(m[2]));
      continue;
    }
    const li = [];
    const rl = /<li>([\s\S]*?)<\/li>/g;
    let x;
    while ((x = rl.exec(m[2]))) li.push(x[1]);
    const tag = m[1];
    blok.push(
      li
        .map(
          (t, i) =>
            (tag === 'ul' ? '- ' : i + 1 + '. ') +
            dekode_(t).replace(/\n/g, '\n  '),
        )
        .join('\n'),
    );
  }
  return blok.join('\n\n');
}

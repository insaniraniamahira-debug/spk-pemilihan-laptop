(function (root) {
  'use strict';

  var STORAGE_KEY = 'spk_laptop_moora_unpam2022_v1';

  var DEFAULT_JOURNAL_DATA = {
    meta: {
      judul: 'SPK Pemilihan Laptop (Metode MOORA)',
      metode: 'MOORA (Multi-Objective Optimization on the Basis of Ratio Analysis)'
    },
    kriteria: [
      {
        kode: 'C01',
        nama: 'Processor',
        bobot: 0.30,
        tipe: 'benefit',
        satuan: 'Benchmark / Model',
        keterangan: 'Semakin tinggi performa benchmark semakin baik'
      },
      {
        kode: 'C02',
        nama: 'GPU',
        bobot: 0.25,
        tipe: 'benefit',
        satuan: '3DMark / Model',
        keterangan: 'Semakin tinggi skor grafis semakin baik'
      },
      {
        kode: 'C03',
        nama: 'RAM',
        bobot: 0.10,
        tipe: 'benefit',
        satuan: 'GB',
        keterangan: 'Semakin besar kapasitas memori semakin baik'
      },
      {
        kode: 'C04',
        nama: 'Layar',
        bobot: 0.10,
        tipe: 'benefit',
        satuan: 'Hz',
        keterangan: 'Semakin tinggi refresh rate semakin baik'
      },
      {
        kode: 'C05',
        nama: 'Harga',
        bobot: 0.25,
        tipe: 'cost',
        satuan: 'Rupiah',
        keterangan: 'Semakin terjangkau harga semakin baik (beban cost lebih kecil)'
      }
    ],
    alternatif: [
      {
        kode: 'A01',
        nama: 'ASUS ROG STRIX SCAR G533QM',
        spesifikasi: {
          processor: 'AMD Ryzen 9-5800HX',
          gpu: 'Nvidia RTX 3060 6GB',
          ramGb: 32,
          layarHz: 240,
          hargaRp: 28000000
        },
        skor: { C01: 5, C02: 5, C03: 5, C04: 5, C05: 5 },
        sumber: 'Jurnal UNPAM 2022'
      },
      {
        kode: 'A02',
        nama: 'ASUS ROG STRIX-G G513IM',
        spesifikasi: {
          processor: 'AMD Ryzen 7-4800H',
          gpu: 'Nvidia RTX 3060 6GB',
          ramGb: 16,
          layarHz: 144,
          hargaRp: 22500000
        },
        skor: { C01: 2, C02: 5, C03: 4, C04: 3, C05: 4 },
        sumber: 'Jurnal UNPAM 2022'
      },
      {
        kode: 'A03',
        nama: 'LENOVO LEGION 5 Pro',
        spesifikasi: {
          processor: 'AMD Ryzen 7-5800H',
          gpu: 'Nvidia RTX 3050Ti 4GB',
          ramGb: 16,
          layarHz: 165,
          hargaRp: 26500000
        },
        skor: { C01: 4, C02: 3, C03: 4, C04: 4, C05: 5 },
        sumber: 'Jurnal UNPAM 2022'
      },
      {
        kode: 'A04',
        nama: 'LENOVO LEGION S7',
        spesifikasi: {
          processor: 'Intel Core i7-10750H',
          gpu: 'GTX 1660Ti 6GB',
          ramGb: 16,
          layarHz: 165,
          hargaRp: 22000000
        },
        skor: { C01: 1, C02: 4, C03: 4, C04: 4, C05: 4 },
        sumber: 'Jurnal UNPAM 2022'
      },
      {
        kode: 'A05',
        nama: 'ASUS TUF DASH F15',
        spesifikasi: {
          processor: 'Intel Core i7-11850H',
          gpu: 'Nvidia RTX 3050Ti 4GB',
          ramGb: 16,
          layarHz: 144,
          hargaRp: 18500000
        },
        skor: { C01: 3, C02: 3, C03: 4, C04: 3, C05: 3 },
        sumber: 'Jurnal UNPAM 2022'
      },
      {
        kode: 'A06',
        nama: 'ASUS TUF A15',
        spesifikasi: {
          processor: 'AMD Ryzen 7-4800H',
          gpu: 'Nvidia GTX 1650Ti 4GB',
          ramGb: 8,
          layarHz: 144,
          hargaRp: 16500000
        },
        skor: { C01: 2, C02: 2, C03: 3, C04: 3, C05: 3 },
        sumber: 'Jurnal UNPAM 2022'
      }
    ]
  };

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function validateStatePayload(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Format JSON harus berupa objek data SPK.');
    }
    if (!Array.isArray(data.kriteria) || data.kriteria.length !== 5) {
      throw new Error('Data kriteria harus berisi tepat 5 kriteria (C01 sampai C05).');
    }

    var expectedCodes = ['C01', 'C02', 'C03', 'C04', 'C05'];
    var totalBobot = 0;
    for (var i = 0; i < data.kriteria.length; i++) {
      var k = data.kriteria[i];
      if (!k || k.kode !== expectedCodes[i]) {
        throw new Error('Urutan kode kriteria harus C01, C02, C03, C04, C05.');
      }
      var b = Number(k.bobot);
      if (!Number.isFinite(b) || b < 0) {
        throw new Error('Bobot kriteria ' + k.kode + ' tidak valid.');
      }
      totalBobot += b;
    }
    if (totalBobot <= 0) {
      throw new Error('Total bobot kriteria harus lebih dari nol.');
    }

    if (!Array.isArray(data.alternatif)) {
      throw new Error('Daftar alternatif harus berupa array.');
    }

    var seenNames = {};
    var seenCodes = {};
    var normalizedAlts = data.alternatif.map(function (alt, idx) {
      if (!alt || typeof alt !== 'object') {
        throw new Error('Item alternatif ke-' + (idx + 1) + ' tidak valid.');
      }
      var kode = String(alt.kode || '').trim();
      var nama = String(alt.nama || '').trim();
      if (!kode || !nama) {
        throw new Error('Kode dan nama alternatif ke-' + (idx + 1) + ' wajib diisi.');
      }
      var kodeKey = kode.toLowerCase();
      var namaKey = nama.toLowerCase();
      if (seenCodes[kodeKey]) {
        throw new Error('Kode alternatif ganda ditemukan: ' + kode);
      }
      if (seenNames[namaKey]) {
        throw new Error('Nama alternatif ganda ditemukan: ' + nama);
      }
      seenCodes[kodeKey] = true;
      seenNames[namaKey] = true;

      var spec = alt.spesifikasi || {};
      var skor = alt.skor;

      if (!skor && root.KonversiRubrik && spec.processor) {
        skor = root.KonversiRubrik.konversiSpesifikasi(spec);
      }
      if (!skor) {
        throw new Error('Skor kriteria untuk alternatif ' + kode + ' tidak ditemukan.');
      }

      var cleanSkor = {};
      for (var c = 0; c < expectedCodes.length; c++) {
        var code = expectedCodes[c];
        var val = Number(skor[code]);
        if (!Number.isFinite(val) || val < 1 || val > 5) {
          throw new Error('Skor ' + code + ' untuk ' + kode + ' harus bernilai 1 sampai 5.');
        }
        cleanSkor[code] = val;
      }

      return {
        kode: kode,
        nama: nama,
        spesifikasi: {
          processor: String(spec.processor || '-'),
          gpu: String(spec.gpu || '-'),
          ramGb: Number(spec.ramGb || 0),
          layarHz: Number(spec.layarHz || 0),
          hargaRp: Number(spec.hargaRp || 0)
        },
        skor: cleanSkor,
        sumber: String(alt.sumber || 'Impor JSON')
      };
    });

    return {
      meta: data.meta || cloneData(DEFAULT_JOURNAL_DATA.meta),
      kriteria: data.kriteria.map(function (k) {
        return {
          kode: k.kode,
          nama: String(k.nama),
          bobot: Number(k.bobot),
          tipe: k.tipe === 'cost' ? 'cost' : 'benefit',
          satuan: String(k.satuan || ''),
          keterangan: String(k.keterangan || '')
        };
      }),
      alternatif: normalizedAlts
    };
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadSavedState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return validateStatePayload(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function fetchJournalJson() {
    if (typeof fetch !== 'function') {
      return Promise.resolve(cloneData(DEFAULT_JOURNAL_DATA));
    }
    return fetch('data/data-unpam2022.json', { cache: 'no-store' })
      .then(function (resp) {
        if (!resp.ok) {
          throw new Error('HTTP ' + resp.status);
        }
        return resp.json();
      })
      .then(function (json) {
        return validateStatePayload(json);
      })
      .catch(function () {
        // Fallback aman saat index.html dibuka langsung lewat file://
        return cloneData(DEFAULT_JOURNAL_DATA);
      });
  }

  function loadInitialState() {
    var saved = loadSavedState();
    if (saved) {
      return Promise.resolve({ state: saved, source: 'localStorage' });
    }
    return fetchJournalJson().then(function (journalState) {
      saveState(journalState);
      return { state: journalState, source: 'journal' };
    });
  }

  function resetToJournalState() {
    return fetchJournalJson().then(function (journalState) {
      saveState(journalState);
      return journalState;
    });
  }

  function escapeCsvCell(val) {
    var str = String(val === null || val === undefined ? '' : val);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function buildCsvContent(state, mooraResult) {
    var lines = [];
    function pushRow(cols) {
      lines.push(cols.map(escapeCsvCell).join(','));
    }

    pushRow(['SPK Pemilihan Laptop (Metode MOORA)']);
    pushRow(['Diekspor pada', new Date().toLocaleString('id-ID')]);
    pushRow([]);

    pushRow(['1. RINGKASAN PERINGKAT & NILAI OPTIMASI AKHIR (Yi)']);
    pushRow(['Peringkat', 'Kode', 'Nama Laptop', 'Processor', 'GPU', 'RAM (GB)', 'Layar (Hz)', 'Harga (Rp)', 'Max (Benefit)', 'Min (Cost)', 'Nilai Yi']);
    for (var i = 0; i < mooraResult.peringkat.length; i++) {
      var p = mooraResult.peringkat[i];
      pushRow([
        p.peringkat,
        p.kode,
        p.nama,
        p.spesifikasi.processor,
        p.spesifikasi.gpu,
        p.spesifikasi.ramGb || '-',
        p.spesifikasi.layarHz || '-',
        p.spesifikasi.hargaRp || '-',
        p.maxBenefit.toFixed(6),
        p.minCost.toFixed(6),
        p.yi.toFixed(6)
      ]);
    }
    pushRow([]);

    pushRow(['2. BOBOT KRITERIA']);
    pushRow(['Kode', 'Kriteria', 'Tipe', 'Bobot Input (W)', 'Bobot Normalisasi (w)']);
    for (var b = 0; b < mooraResult.bobotInfo.bobotList.length; b++) {
      var kb = mooraResult.bobotInfo.bobotList[b];
      pushRow([kb.kode, kb.nama, kb.tipe, kb.bobotAwal.toFixed(4), kb.bobotNormal.toFixed(6)]);
    }
    pushRow([]);

    pushRow(['3. MATRIKS KEPUTUSAN AWAL (X) & PEMBAGI NORMALISASI']);
    pushRow(['Kode', 'Nama Laptop', 'C01 (Processor)', 'C02 (GPU)', 'C03 (RAM)', 'C04 (Layar)', 'C05 (Harga)']);
    for (var a = 0; a < state.alternatif.length; a++) {
      var alt = state.alternatif[a];
      pushRow([alt.kode, alt.nama, alt.skor.C01, alt.skor.C02, alt.skor.C03, alt.skor.C04, alt.skor.C05]);
    }
    pushRow([
      'Pembagi',
      'Akar Jumlah Kuadrat (sqrt(sum(X^2)))',
      mooraResult.pembagi.C01.toFixed(6),
      mooraResult.pembagi.C02.toFixed(6),
      mooraResult.pembagi.C03.toFixed(6),
      mooraResult.pembagi.C04.toFixed(6),
      mooraResult.pembagi.C05.toFixed(6)
    ]);
    pushRow([]);

    pushRow(['4. MATRIKS NORMALISASI (X*ij)']);
    pushRow(['Kode', 'Nama Laptop', 'C01', 'C02', 'C03', 'C04', 'C05']);
    for (var n = 0; n < mooraResult.normalisasi.length; n++) {
      var nr = mooraResult.normalisasi[n];
      pushRow([
        nr.kode,
        nr.nama,
        nr.nilai.C01.toFixed(6),
        nr.nilai.C02.toFixed(6),
        nr.nilai.C03.toFixed(6),
        nr.nilai.C04.toFixed(6),
        nr.nilai.C05.toFixed(6)
      ]);
    }
    pushRow([]);

    pushRow(['5. MATRIKS OPTIMASI TERBOBOT (Wj * X*ij)']);
    pushRow(['Kode', 'Nama Laptop', 'C01', 'C02', 'C03', 'C04', 'C05']);
    for (var t = 0; t < mooraResult.terbobot.length; t++) {
      var tr = mooraResult.terbobot[t];
      pushRow([
        tr.kode,
        tr.nama,
        tr.nilai.C01.toFixed(6),
        tr.nilai.C02.toFixed(6),
        tr.nilai.C03.toFixed(6),
        tr.nilai.C04.toFixed(6),
        tr.nilai.C05.toFixed(6)
      ]);
    }

    return '\uFEFF' + lines.join('\r\n');
  }

  function triggerDownload(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_JOURNAL_DATA: DEFAULT_JOURNAL_DATA,
    cloneData: cloneData,
    validateStatePayload: validateStatePayload,
    saveState: saveState,
    loadInitialState: loadInitialState,
    resetToJournalState: resetToJournalState,
    buildCsvContent: buildCsvContent,
    triggerDownload: triggerDownload
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SpkStorage = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

(function (root) {
  'use strict';

  var RUBRIK = {
    C01: {
      kode: 'C01',
      nama: 'Processor',
      tipe: 'benefit',
      catatan: 'Semakin tinggi performa prosesor semakin baik.',
      opsi: [
        { skor: 5, label: 'AMD Ryzen 9-5800HX', keterangan: 'Sangat Baik' },
        { skor: 4, label: 'AMD Ryzen 7-5800H', keterangan: 'Cukup Baik' },
        { skor: 3, label: 'Intel Core i7-11850H', keterangan: 'Menengah' },
        { skor: 2, label: 'AMD Ryzen 7-4800H', keterangan: 'Rendah' },
        { skor: 1, label: 'Intel Core i7-10750H', keterangan: 'Sangat Rendah' }
      ]
    },
    C02: {
      kode: 'C02',
      nama: 'GPU',
      tipe: 'benefit',
      catatan: 'Semakin tinggi performa kartu grafis semakin baik.',
      opsi: [
        { skor: 5, label: 'Nvidia RTX 3060 6GB', keterangan: 'Sangat Baik' },
        { skor: 4, label: 'GTX 1660Ti 6GB', keterangan: 'Cukup Baik' },
        { skor: 3, label: 'Nvidia RTX 3050Ti 4GB', keterangan: 'Menengah' },
        { skor: 2, label: 'Nvidia GTX 1650Ti 4GB', keterangan: 'Rendah' },
        { skor: 1, label: 'Nvidia GTX 1650 4GB', keterangan: 'Sangat Rendah' }
      ]
    },
    C03: {
      kode: 'C03',
      nama: 'RAM',
      tipe: 'benefit',
      catatan: 'Konversi kapasitas RAM dalam satuan GB.',
      opsi: [
        { skor: 5, label: '>= 32 GB', keterangan: 'Sangat Baik' },
        { skor: 4, label: '16 GB - < 32 GB', keterangan: 'Cukup Baik' },
        { skor: 3, label: '8 GB - < 16 GB', keterangan: 'Menengah' },
        { skor: 2, label: '4 GB - < 8 GB', keterangan: 'Rendah' },
        { skor: 1, label: '< 4 GB', keterangan: 'Sangat Rendah' }
      ]
    },
    C04: {
      kode: 'C04',
      nama: 'Layar',
      tipe: 'benefit',
      catatan: 'Konversi refresh rate layar dalam satuan Hz.',
      opsi: [
        { skor: 5, label: '>= 240 Hz (IPS-Level)', keterangan: 'Sangat Baik' },
        { skor: 4, label: '165 Hz - < 240 Hz', keterangan: 'Cukup Baik' },
        { skor: 3, label: '144 Hz - < 165 Hz', keterangan: 'Menengah' },
        { skor: 2, label: '120 Hz - < 144 Hz', keterangan: 'Rendah' },
        { skor: 1, label: '< 120 Hz', keterangan: 'Sangat Rendah' }
      ]
    },
    C05: {
      kode: 'C05',
      nama: 'Harga',
      tipe: 'cost',
      catatan: 'Kriteria Cost: semakin kecil skor (lebih murah), semakin baik.',
      opsi: [
        { skor: 5, label: '> Rp 25.000.000', keterangan: 'Sangat Mahal' },
        { skor: 4, label: 'Rp 20.000.000 - Rp 25.000.000', keterangan: 'Cukup Mahal' },
        { skor: 3, label: 'Rp 15.000.000 - < Rp 20.000.000', keterangan: 'Menengah' },
        { skor: 2, label: 'Rp 10.000.000 - < Rp 15.000.000', keterangan: 'Terjangkau' },
        { skor: 1, label: '< Rp 10.000.000', keterangan: 'Sangat Terjangkau' }
      ]
    }
  };

  function konversiProcessor(nilai) {
    var teks = String(nilai || '').trim().toLowerCase();
    var found = RUBRIK.C01.opsi.find(function (item) {
      return item.label.toLowerCase() === teks;
    });
    if (found) return found.skor;
    var angka = Number(nilai);
    if (Number.isInteger(angka) && angka >= 1 && angka <= 5) return angka;
    throw new Error('Processor harus dipilih dari rubrik yang tersedia.');
  }

  function konversiGpu(nilai) {
    var teks = String(nilai || '').trim().toLowerCase();
    var found = RUBRIK.C02.opsi.find(function (item) {
      return item.label.toLowerCase() === teks;
    });
    if (found) return found.skor;
    var angka = Number(nilai);
    if (Number.isInteger(angka) && angka >= 1 && angka <= 5) return angka;
    throw new Error('GPU harus dipilih dari rubrik yang tersedia.');
  }

  function konversiRam(ramGb) {
    var val = Number(ramGb);
    if (!Number.isFinite(val) || val <= 0) {
      throw new Error('Kapasitas RAM harus berupa angka lebih dari 0 GB.');
    }
    if (val >= 32) return 5;
    if (val >= 16) return 4;
    if (val >= 8) return 3;
    if (val >= 4) return 2;
    return 1;
  }

  function konversiLayar(layarHz) {
    var val = Number(layarHz);
    if (!Number.isFinite(val) || val <= 0) {
      throw new Error('Refresh rate layar harus berupa angka lebih dari 0 Hz.');
    }
    if (val >= 240) return 5;
    if (val >= 165) return 4;
    if (val >= 144) return 3;
    if (val >= 120) return 2;
    return 1;
  }

  function konversiHarga(hargaRp) {
    var val = Number(hargaRp);
    if (!Number.isFinite(val) || val <= 0) {
      throw new Error('Harga laptop harus berupa angka lebih dari Rp 0.');
    }
    if (val > 25000000) return 5;
    if (val >= 20000000) return 4;
    if (val >= 15000000) return 3;
    if (val >= 10000000) return 2;
    return 1;
  }

  function konversiSpesifikasi(spec) {
    return {
      C01: konversiProcessor(spec.processor),
      C02: konversiGpu(spec.gpu),
      C03: konversiRam(spec.ramGb),
      C04: konversiLayar(spec.layarHz),
      C05: konversiHarga(spec.hargaRp)
    };
  }

  function getLabelSkor(kodeKriteria, skor) {
    var meta = RUBRIK[kodeKriteria];
    if (!meta) return '';
    var item = meta.opsi.find(function (o) { return o.skor === skor; });
    return item ? item.keterangan : '';
  }

  function formatRupiah(angka) {
    var val = Number(angka);
    if (!Number.isFinite(val)) return '-';
    return 'Rp ' + Math.round(val).toLocaleString('id-ID');
  }

  var api = {
    RUBRIK: RUBRIK,
    konversiProcessor: konversiProcessor,
    konversiGpu: konversiGpu,
    konversiRam: konversiRam,
    konversiLayar: konversiLayar,
    konversiHarga: konversiHarga,
    konversiSpesifikasi: konversiSpesifikasi,
    getLabelSkor: getLabelSkor,
    formatRupiah: formatRupiah
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.KonversiRubrik = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

(function (root) {
  'use strict';

  var EPSILON = 1e-12;

  function normalisasiBobot(kriteria) {
    if (!Array.isArray(kriteria) || kriteria.length === 0) {
      throw new Error('Daftar kriteria tidak boleh kosong.');
    }

    var totalBobot = 0;
    for (var i = 0; i < kriteria.length; i++) {
      var w = Number(kriteria[i].bobot);
      if (!Number.isFinite(w) || w < 0) {
        throw new Error('Bobot kriteria ' + kriteria[i].kode + ' tidak boleh negatif.');
      }
      totalBobot += w;
    }

    if (totalBobot <= 0) {
      throw new Error('Total bobot semua kriteria harus lebih dari nol.');
    }

    return {
      totalBobot: totalBobot,
      sudahNormal: Math.abs(totalBobot - 1) <= EPSILON,
      bobotList: kriteria.map(function (k) {
        var bobotAwal = Number(k.bobot);
        return {
          kode: k.kode,
          nama: k.nama,
          tipe: k.tipe,
          bobotAwal: bobotAwal,
          bobotNormal: bobotAwal / totalBobot
        };
      })
    };
  }

  function hitungMOORA(alternatif, kriteria) {
    var bobotInfo = normalisasiBobot(kriteria);

    if (!Array.isArray(alternatif) || alternatif.length === 0) {
      return {
        kosong: true,
        bobotInfo: bobotInfo,
        pembagi: {},
        normalisasi: [],
        terbobot: [],
        hasil: [],
        peringkat: []
      };
    }

    var kodeList = kriteria.map(function (k) { return k.kode; });
    var pembagi = {};

    for (var c = 0; c < kodeList.length; c++) {
      var kode = kodeList[c];
      var sumSq = 0;
      for (var r = 0; r < alternatif.length; r++) {
        var val = Number(alternatif[r].skor[kode] || 0);
        sumSq += val * val;
      }
      pembagi[kode] = Math.sqrt(sumSq);
    }

    var normalisasi = [];
    var terbobot = [];
    var hasil = [];

    for (var i = 0; i < alternatif.length; i++) {
      var alt = alternatif[i];
      var rowNorm = {};
      var rowWeighted = {};
      var maxSum = 0;
      var minSum = 0;

      for (var j = 0; j < bobotInfo.bobotList.length; j++) {
        var kInfo = bobotInfo.bobotList[j];
        var xij = Number(alt.skor[kInfo.kode] || 0);
        var div = pembagi[kInfo.kode];
        var normVal = div > 0 ? xij / div : 0;
        var weightedVal = normVal * kInfo.bobotNormal;

        rowNorm[kInfo.kode] = normVal;
        rowWeighted[kInfo.kode] = weightedVal;

        if (kInfo.tipe === 'cost') {
          minSum += weightedVal;
        } else {
          maxSum += weightedVal;
        }
      }

      var yi = maxSum - minSum;

      normalisasi.push({
        kode: alt.kode,
        nama: alt.nama,
        nilai: rowNorm
      });

      terbobot.push({
        kode: alt.kode,
        nama: alt.nama,
        nilai: rowWeighted
      });

      hasil.push({
        kode: alt.kode,
        nama: alt.nama,
        spesifikasi: alt.spesifikasi,
        skor: alt.skor,
        kontribusi: rowWeighted,
        sumber: alt.sumber || 'Input Pengguna',
        maxBenefit: maxSum,
        minCost: minSum,
        yi: yi
      });
    }

    var terurut = hasil.slice().sort(function (a, b) {
      if (Math.abs(b.yi - a.yi) > EPSILON) {
        return b.yi - a.yi;
      }
      return a.kode.localeCompare(b.kode);
    });

    var peringkat = [];
    for (var idx = 0; idx < terurut.length; idx++) {
      var item = terurut[idx];
      var rank;
      if (idx === 0) {
        rank = 1;
      } else if (Math.abs(item.yi - terurut[idx - 1].yi) <= EPSILON) {
        rank = peringkat[idx - 1].peringkat;
      } else {
        rank = idx + 1;
      }

      peringkat.push({
        peringkat: rank,
        kode: item.kode,
        nama: item.nama,
        spesifikasi: item.spesifikasi,
        skor: item.skor,
        kontribusi: item.kontribusi,
        sumber: item.sumber,
        maxBenefit: item.maxBenefit,
        minCost: item.minCost,
        yi: item.yi
      });
    }

    return {
      kosong: false,
      bobotInfo: bobotInfo,
      pembagi: pembagi,
      normalisasi: normalisasi,
      terbobot: terbobot,
      hasil: hasil,
      peringkat: peringkat
    };
  }

  function analisisSensitivitas(alternatif, kriteria, delta) {
    var step = Number(delta);
    if (!Number.isFinite(step) || step <= 0) {
      step = 0.05;
    }

    var dasar = hitungMOORA(alternatif, kriteria);
    if (dasar.kosong) {
      return { kosong: true, delta: step, dasarRank1: null, skenario: [] };
    }

    var pemenangDasar = dasar.peringkat
      .filter(function (p) { return p.peringkat === 1; })
      .map(function (p) { return p.kode; })
      .sort()
      .join(', ');

    var skenario = [];

    for (var i = 0; i < kriteria.length; i++) {
      var target = kriteria[i];
      var arahList = [
        { tanda: '+', delta: step },
        { tanda: '-', delta: -step }
      ];

      for (var a = 0; a < arahList.length; a++) {
        var mod = arahList[a];
        var kriteriaBaru = kriteria.map(function (k, idx) {
          var copy = {
            kode: k.kode,
            nama: k.nama,
            bobot: Number(k.bobot),
            tipe: k.tipe,
            satuan: k.satuan,
            keterangan: k.keterangan
          };
          if (idx === i) {
            copy.bobot = Math.max(0, Number((copy.bobot + mod.delta).toFixed(6)));
          }
          return copy;
        });

        var totalBaru = kriteriaBaru.reduce(function (acc, k) { return acc + k.bobot; }, 0);
        if (totalBaru <= 0) {
          skenario.push({
            label: target.kode + ' (' + target.nama + ') ' + mod.tanda + step.toFixed(2),
            kriteriaKode: target.kode,
            bobotUji: 0,
            valid: false,
            rank1Kode: '-',
            rank1Nama: 'Total bobot menjadi 0',
            rank1Yi: 0,
            berubah: false
          });
          continue;
        }

        var hasilUji = hitungMOORA(alternatif, kriteriaBaru);
        var juaraList = hasilUji.peringkat.filter(function (p) { return p.peringkat === 1; });
        var rank1Kode = juaraList.map(function (p) { return p.kode; }).sort().join(', ');
        var rank1Nama = juaraList.map(function (p) { return p.nama; }).join(' / ');
        var rank1Yi = juaraList[0] ? juaraList[0].yi : 0;

        skenario.push({
          label: target.kode + ' (' + target.nama + ') ' + mod.tanda + step.toFixed(2),
          kriteriaKode: target.kode,
          bobotUji: kriteriaBaru[i].bobot,
          bobotNormalUji: hasilUji.bobotInfo.bobotList[i].bobotNormal,
          valid: true,
          rank1Kode: rank1Kode,
          rank1Nama: rank1Nama,
          rank1Yi: rank1Yi,
          berubah: rank1Kode !== pemenangDasar
        });
      }
    }

    return {
      kosong: false,
      delta: step,
      dasarRank1Kode: pemenangDasar,
      dasarRank1Nama: dasar.peringkat.filter(function (p) { return p.peringkat === 1; }).map(function (p) { return p.nama; }).join(' / '),
      dasarRank1Yi: dasar.peringkat[0].yi,
      skenario: skenario
    };
  }

  var api = {
    normalisasiBobot: normalisasiBobot,
    hitungMOORA: hitungMOORA,
    analisisSensitivitas: analisisSensitivitas
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MooraEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);

(function () {
  'use strict';

  var Konversi = window.KonversiRubrik;
  var Moora = window.MooraEngine;
  var Storage = window.SpkStorage;

  var VIEW_META = {
    ringkasan: {
      titleHtml: 'Rekomendasi <span class="accent-phrase">Laptop Terbaik</span>',
      subtitle: 'Evaluasi laptop kelas high-end berdasarkan performa prosesor, GPU, RAM, refresh rate layar, dan harga.'
    },
    data: {
      titleHtml: 'Kelola Data &amp; <span class="accent-phrase">Rubrik</span>',
      subtitle: 'Tambah, ubah, atau hapus spesifikasi laptop high-end beserta konversi skor otomatis 1 sampai 5.'
    },
    perhitungan: {
      titleHtml: 'Detail Perhitungan <span class="accent-phrase">MOORA</span>',
      subtitle: 'Rincian matriks keputusan, normalisasi rasio, pembobotan kriteria, dan nilai optimasi akhir.'
    },
    bobot: {
      titleHtml: 'Bobot &amp; <span class="accent-phrase">Preferensi</span>',
      subtitle: 'Sesuaikan prioritas kriteria atau pilih profil kebutuhan pembeli dengan total bobot tepat 1,00.'
    }
  };

  var WEIGHT_PRESETS = {
    default: {
      label: 'Default / Seimbang',
      bobot: { C01: 0.30, C02: 0.25, C03: 0.10, C04: 0.10, C05: 0.25 }
    },
    performa: {
      label: 'Fokus Performa',
      bobot: { C01: 0.35, C02: 0.35, C03: 0.10, C04: 0.10, C05: 0.10 }
    },
    budget: {
      label: 'Hemat Budget',
      bobot: { C01: 0.20, C02: 0.20, C03: 0.10, C04: 0.10, C05: 0.40 }
    }
  };

  var WEIGHT_TOLERANCE = 0.001;

  var state = null;
  var mooraResult = null;
  var activeView = 'ringkasan';
  var calcPrecision = 6;
  var selectedBreakdownKode = null;
  var selectedCompareCodes = [];
  var pendingDeleteKode = null;
  var lastFocusedBeforeModal = null;
  var feedbackTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNum(val, decimals) {
    var d = typeof decimals === 'number' ? decimals : calcPrecision;
    return Number(val).toFixed(d);
  }

  function formatComma(num, decimals) {
    return Number(num).toFixed(decimals).replace('.', ',');
  }

  function showFeedback(type, message) {
    var banner = $('app-feedback');
    var iconWrap = $('app-feedback-icon');
    var textEl = $('app-feedback-text');

    banner.className = 'status-banner status-banner--' + type;
    if (type === 'error') {
      iconWrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16h.01"></path></svg>';
    } else if (type === 'success') {
      iconWrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M8.5 12.5l2.5 2.5 4.5-5"></path></svg>';
    } else {
      iconWrap.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8h.01"></path></svg>';
    }
    textEl.textContent = message;
    banner.hidden = false;

    if (feedbackTimer) {
      clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    if (type !== 'error') {
      feedbackTimer = setTimeout(function () {
        hideFeedback();
      }, 4000);
    }
  }

  function hideFeedback() {
    $('app-feedback').hidden = true;
  }

  function updateHeaderContext(viewName) {
    var meta = VIEW_META[viewName] || VIEW_META.ringkasan;
    $('workspace-title').innerHTML = meta.titleHtml;
    $('workspace-subtitle').textContent = meta.subtitle;
  }

  function switchView(viewName) {
    activeView = viewName;
    var views = ['ringkasan', 'data', 'perhitungan', 'bobot'];

    for (var i = 0; i < views.length; i++) {
      var v = views[i];
      var panel = $('view-' + v);
      if (panel) {
        panel.hidden = v !== viewName;
      }
    }

    var allTabs = document.querySelectorAll('[data-view]');
    for (var t = 0; t < allTabs.length; t++) {
      var isSelected = allTabs[t].getAttribute('data-view') === viewName;
      allTabs[t].setAttribute('aria-selected', isSelected ? 'true' : 'false');
    }

    updateHeaderContext(viewName);
  }

  function syncSelectionsWithData() {
    if (mooraResult.kosong) {
      selectedBreakdownKode = null;
      selectedCompareCodes = [];
      return;
    }

    var validCodes = mooraResult.peringkat.map(function (p) { return p.kode; });

    if (!selectedBreakdownKode || validCodes.indexOf(selectedBreakdownKode) === -1) {
      selectedBreakdownKode = validCodes[0];
    }

    selectedCompareCodes = selectedCompareCodes.filter(function (c) {
      return validCodes.indexOf(c) !== -1;
    });

    if (selectedCompareCodes.length < 2) {
      selectedCompareCodes = validCodes.slice(0, Math.min(3, validCodes.length));
    }
  }

  function recalculateAndRender() {
    mooraResult = Moora.hitungMOORA(state.alternatif, state.kriteria);
    Storage.saveState(state);
    syncSelectionsWithData();

    var count = state.alternatif.length;
    $('badge-count').textContent = count + ' Alternatif';
    $('badge-weight-sum').textContent = 'Total Bobot: ' + formatComma(mooraResult.bobotInfo.totalBobot, 2);

    renderRingkasan();
    renderBreakdown();
    renderCompare();
    renderAlternatifTable();
    renderCalculationTables();
    renderWeightsForm();
  }

  function renderRingkasan() {
    var isEmpty = mooraResult.kosong;
    $('ringkasan-empty').hidden = !isEmpty;
    $('ringkasan-content').hidden = isEmpty;

    if (isEmpty) return;

    var topRankItems = mooraResult.peringkat.filter(function (item) {
      return item.peringkat === 1;
    });
    var top = topRankItems[0];

    if (topRankItems.length > 1) {
      $('winner-code').textContent = topRankItems.map(function (t) { return t.kode; }).join(' & ');
      $('winner-rank-badge').textContent = 'Peringkat #1 Bersama';
      $('winner-heading').textContent = topRankItems.map(function (t) { return t.nama; }).join(' / ');
    } else {
      $('winner-code').textContent = top.kode;
      $('winner-rank-badge').textContent = 'Rekomendasi #1';
      $('winner-heading').textContent = top.nama;
    }

    $('winner-yi').textContent = formatNum(top.yi, 6);

    var specs = [
      { label: 'Processor (C01)', val: top.spesifikasi.processor + ' (Skor ' + top.skor.C01 + ')' },
      { label: 'GPU (C02)', val: top.spesifikasi.gpu + ' (Skor ' + top.skor.C02 + ')' },
      { label: 'RAM (C03)', val: (top.spesifikasi.ramGb ? top.spesifikasi.ramGb + ' GB' : '-') + ' (Skor ' + top.skor.C03 + ')' },
      { label: 'Layar (C04)', val: (top.spesifikasi.layarHz ? top.spesifikasi.layarHz + ' Hz' : '-') + ' (Skor ' + top.skor.C04 + ')' },
      { label: 'Harga (C05)', val: (top.spesifikasi.hargaRp ? Konversi.formatRupiah(top.spesifikasi.hargaRp) : '-') + ' (Skor ' + top.skor.C05 + ')' }
    ];

    $('winner-specs').innerHTML = specs.map(function (s) {
      return '<div class="spec-kv-row">' +
        '<span class="spec-kv-label">' + escapeHtml(s.label) + '</span>' +
        '<span class="spec-kv-val tabular">' + escapeHtml(s.val) + '</span>' +
      '</div>';
    }).join('');

    var maxYi = Math.max.apply(null, mooraResult.peringkat.map(function (p) { return Math.max(0, p.yi); }));
    if (maxYi <= 0) maxYi = 1;

    $('ranked-bars').innerHTML = mooraResult.peringkat.map(function (p) {
      var widthPct = Math.max(4, Math.min(100, (Math.max(0, p.yi) / maxYi) * 100));
      var fillClass = p.peringkat === 1 ? 'bar-fill bar-fill--top' : 'bar-fill';
      return '<div class="ranked-bar-item">' +
        '<div class="ranked-bar-meta">' +
          '<span class="ranked-bar-left">' +
            '<span class="rank-num tabular">#' + p.peringkat + '</span>' +
            '<span class="ranked-bar-name">' + escapeHtml(p.kode + ' ' + p.nama) + '</span>' +
          '</span>' +
          '<span class="ranked-bar-val tabular">' + formatNum(p.yi, 6) + '</span>' +
        '</div>' +
        '<div class="bar-track" aria-hidden="true">' +
          '<div class="' + fillClass + '" style="width:' + widthPct.toFixed(2) + '%"></div>' +
        '</div>' +
      '</div>';
    }).join('');

    $('tbody-ranking').innerHTML = mooraResult.peringkat.map(function (p) {
      return '<tr class="' + (p.peringkat === 1 ? 'is-winner' : '') + '">' +
        '<td data-label="Peringkat" class="tabular"><strong>#' + p.peringkat + '</strong></td>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(p.kode) + '</td>' +
        '<td data-label="Alternatif Laptop"><strong>' + escapeHtml(p.nama) + '</strong></td>' +
        '<td data-label="Max (Benefit)" class="num-col">' + formatNum(p.maxBenefit, 6) + '</td>' +
        '<td data-label="Min (Cost)" class="num-col">' + formatNum(p.minCost, 6) + '</td>' +
        '<td data-label="Nilai Yi" class="num-col"><strong>' + formatNum(p.yi, 6) + '</strong></td>' +
      '</tr>';
    }).join('');
  }

  function renderBreakdown() {
    if (mooraResult.kosong) return;

    var selectEl = $('select-breakdown-laptop');
    selectEl.innerHTML = mooraResult.peringkat.map(function (p) {
      return '<option value="' + escapeHtml(p.kode) + '">#' + p.peringkat + ' ' + escapeHtml(p.kode + ' - ' + p.nama) + '</option>';
    }).join('');
    selectEl.value = selectedBreakdownKode;

    var chosen = mooraResult.peringkat.find(function (p) { return p.kode === selectedBreakdownKode; }) || mooraResult.peringkat[0];
    var k = chosen.kontribusi;

    $('breakdown-focus-box').innerHTML =
      '<div class="breakdown-focus-top">' +
        '<span class="breakdown-focus-title">' + escapeHtml('#' + chosen.peringkat + ' ' + chosen.kode + ' ' + chosen.nama) + '</span>' +
        '<span class="tag tag-neutral tabular">Benefit ' + chosen.maxBenefit.toFixed(6) + ' - Cost ' + chosen.minCost.toFixed(6) + '</span>' +
      '</div>' +
      '<div class="breakdown-focus-eq tabular">' +
        '<span class="contrib-pill contrib-pill--benefit">Processor <strong>+' + k.C01.toFixed(6) + '</strong></span>' +
        '<span class="contrib-pill contrib-pill--benefit">GPU <strong>+' + k.C02.toFixed(6) + '</strong></span>' +
        '<span class="contrib-pill contrib-pill--benefit">RAM <strong>+' + k.C03.toFixed(6) + '</strong></span>' +
        '<span class="contrib-pill contrib-pill--benefit">Layar <strong>+' + k.C04.toFixed(6) + '</strong></span>' +
        '<span class="contrib-pill contrib-pill--cost">Harga <strong>-' + k.C05.toFixed(6) + '</strong></span>' +
        '<span class="contrib-pill contrib-pill--total">= Y<sub>i</sub> ' + chosen.yi.toFixed(6) + '</span>' +
      '</div>';

    $('tbody-breakdown').innerHTML = mooraResult.peringkat.map(function (p) {
      var c = p.kontribusi;
      return '<tr class="' + (p.kode === chosen.kode ? 'is-winner' : '') + '">' +
        '<td data-label="Peringkat" class="tabular"><strong>#' + p.peringkat + '</strong></td>' +
        '<td data-label="Laptop"><strong>' + escapeHtml(p.kode) + '</strong> ' + escapeHtml(p.nama) + '</td>' +
        '<td data-label="+ Processor" class="num-col val-benefit">+' + c.C01.toFixed(6) + '</td>' +
        '<td data-label="+ GPU" class="num-col val-benefit">+' + c.C02.toFixed(6) + '</td>' +
        '<td data-label="+ RAM" class="num-col val-benefit">+' + c.C03.toFixed(6) + '</td>' +
        '<td data-label="+ Layar" class="num-col val-benefit">+' + c.C04.toFixed(6) + '</td>' +
        '<td data-label="- Harga" class="num-col val-cost">-' + c.C05.toFixed(6) + '</td>' +
        '<td data-label="= Nilai Yi" class="num-col"><strong>' + p.yi.toFixed(6) + '</strong></td>' +
      '</tr>';
    }).join('');
  }

  function renderCompare() {
    if (mooraResult.kosong) return;

    $('compare-chips').innerHTML = mooraResult.peringkat.map(function (p) {
      var active = selectedCompareCodes.indexOf(p.kode) !== -1;
      return '<button class="compare-chip-btn" type="button" data-compare-kode="' + escapeHtml(p.kode) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="tabular">#' + p.peringkat + '</span>' +
        '<span>' + escapeHtml(p.kode + ' ' + p.nama) + '</span>' +
      '</button>';
    }).join('');

    var selectedItems = selectedCompareCodes.map(function (kode) {
      return mooraResult.peringkat.find(function (p) { return p.kode === kode; });
    }).filter(Boolean);

    var validSelection = selectedItems.length >= 2 && selectedItems.length <= 3;
    $('compare-notice').hidden = validSelection;
    $('compare-table-wrap').hidden = !validSelection;

    if (!validSelection) return;

    $('thead-compare').innerHTML = '<tr>' +
      '<th>Aspek Perbandingan</th>' +
      selectedItems.map(function (item) {
        return '<th>' +
          '<span class="tabular">#' + item.peringkat + ' ' + escapeHtml(item.kode) + '</span> ' +
          escapeHtml(item.nama) +
        '</th>';
      }).join('') +
    '</tr>';

    var rowsConfig = [
      {
        label: 'Nilai Akhir (Yi)',
        bestMode: 'max',
        getVal: function (it) { return it.yi; },
        render: function (it, isBest) {
          return '<div class="compare-cell-main tabular">' + it.yi.toFixed(6) +
            (isBest ? '<span class="compare-best-tag">Terbaik</span>' : '') +
            '</div>';
        }
      },
      {
        label: 'Processor (C01)',
        bestMode: 'max',
        getVal: function (it) { return it.kontribusi.C01; },
        render: function (it, isBest) {
          return '<div class="compare-cell-main">' + escapeHtml(it.spesifikasi.processor) +
            (isBest ? '<span class="compare-best-tag">Unggul</span>' : '') +
            '</div>' +
            '<div class="compare-cell-sub tabular">Skor ' + it.skor.C01 + ' | Kontribusi +' + it.kontribusi.C01.toFixed(6) + '</div>';
        }
      },
      {
        label: 'GPU (C02)',
        bestMode: 'max',
        getVal: function (it) { return it.kontribusi.C02; },
        render: function (it, isBest) {
          return '<div class="compare-cell-main">' + escapeHtml(it.spesifikasi.gpu) +
            (isBest ? '<span class="compare-best-tag">Unggul</span>' : '') +
            '</div>' +
            '<div class="compare-cell-sub tabular">Skor ' + it.skor.C02 + ' | Kontribusi +' + it.kontribusi.C02.toFixed(6) + '</div>';
        }
      },
      {
        label: 'RAM (C03)',
        bestMode: 'max',
        getVal: function (it) { return it.kontribusi.C03; },
        render: function (it, isBest) {
          var ramText = it.spesifikasi.ramGb ? it.spesifikasi.ramGb + ' GB' : '-';
          return '<div class="compare-cell-main tabular">' + escapeHtml(ramText) +
            (isBest ? '<span class="compare-best-tag">Unggul</span>' : '') +
            '</div>' +
            '<div class="compare-cell-sub tabular">Skor ' + it.skor.C03 + ' | Kontribusi +' + it.kontribusi.C03.toFixed(6) + '</div>';
        }
      },
      {
        label: 'Layar (C04)',
        bestMode: 'max',
        getVal: function (it) { return it.kontribusi.C04; },
        render: function (it, isBest) {
          var hzText = it.spesifikasi.layarHz ? it.spesifikasi.layarHz + ' Hz' : '-';
          return '<div class="compare-cell-main tabular">' + escapeHtml(hzText) +
            (isBest ? '<span class="compare-best-tag">Unggul</span>' : '') +
            '</div>' +
            '<div class="compare-cell-sub tabular">Skor ' + it.skor.C04 + ' | Kontribusi +' + it.kontribusi.C04.toFixed(6) + '</div>';
        }
      },
      {
        label: 'Harga (C05 Cost)',
        bestMode: 'min',
        getVal: function (it) { return it.kontribusi.C05; },
        render: function (it, isBest) {
          var rpText = it.spesifikasi.hargaRp ? Konversi.formatRupiah(it.spesifikasi.hargaRp) : '-';
          return '<div class="compare-cell-main tabular">' + escapeHtml(rpText) +
            (isBest ? '<span class="compare-best-tag">Lebih Hemat</span>' : '') +
            '</div>' +
            '<div class="compare-cell-sub tabular">Skor ' + it.skor.C05 + ' | Pengurang -' + it.kontribusi.C05.toFixed(6) + '</div>';
        }
      },
      {
        label: 'Total Benefit / Cost',
        bestMode: 'none',
        getVal: function () { return 0; },
        render: function (it) {
          return '<div class="compare-cell-main tabular"><span class="val-benefit">+' + it.maxBenefit.toFixed(6) + '</span> / <span class="val-cost">-' + it.minCost.toFixed(6) + '</span></div>';
        }
      }
    ];

    $('tbody-compare').innerHTML = rowsConfig.map(function (row) {
      var vals = selectedItems.map(row.getVal);
      var targetVal = row.bestMode === 'max'
        ? Math.max.apply(null, vals)
        : row.bestMode === 'min'
          ? Math.min.apply(null, vals)
          : null;

      return '<tr>' +
        '<td data-label="Aspek"><strong>' + escapeHtml(row.label) + '</strong></td>' +
        selectedItems.map(function (it, idx) {
          var isBest = targetVal !== null && Math.abs(vals[idx] - targetVal) <= 1e-12;
          return '<td data-label="' + escapeHtml(it.kode + ' ' + it.nama) + '">' + row.render(it, isBest) + '</td>';
        }).join('') +
      '</tr>';
    }).join('');
  }

  function renderAlternatifTable() {
    var empty = state.alternatif.length === 0;
    $('alt-empty').hidden = !empty;
    $('alt-table-wrap').hidden = empty;
    if (empty) return;

    $('tbody-alternatif').innerHTML = state.alternatif.map(function (alt) {
      var specSummary = escapeHtml(alt.spesifikasi.processor) + ', ' +
        escapeHtml(alt.spesifikasi.gpu) + ', ' +
        escapeHtml(alt.spesifikasi.ramGb ? alt.spesifikasi.ramGb + ' GB' : '-') + ', ' +
        escapeHtml(alt.spesifikasi.layarHz ? alt.spesifikasi.layarHz + ' Hz' : '-') + ', ' +
        escapeHtml(alt.spesifikasi.hargaRp ? Konversi.formatRupiah(alt.spesifikasi.hargaRp) : '-');

      return '<tr>' +
        '<td data-label="Kode" class="tabular"><strong>' + escapeHtml(alt.kode) + '</strong></td>' +
        '<td data-label="Laptop">' +
          '<div><strong>' + escapeHtml(alt.nama) + '</strong></div>' +
          '<div style="font-size:13px;color:var(--on-surface-variant);">' + specSummary + '</div>' +
        '</td>' +
        '<td data-label="C01" class="num-col">' + alt.skor.C01 + '</td>' +
        '<td data-label="C02" class="num-col">' + alt.skor.C02 + '</td>' +
        '<td data-label="C03" class="num-col">' + alt.skor.C03 + '</td>' +
        '<td data-label="C04" class="num-col">' + alt.skor.C04 + '</td>' +
        '<td data-label="C05" class="num-col">' + alt.skor.C05 + '</td>' +
        '<td data-label="Aksi" class="cell-actions">' +
          '<div class="row-actions">' +
            '<button class="btn-secondary btn-secondary-sm" type="button" data-action="edit" data-kode="' + escapeHtml(alt.kode) + '" aria-label="Ubah ' + escapeHtml(alt.nama) + '">Edit</button>' +
            '<button class="btn-danger-ghost" type="button" data-action="delete" data-kode="' + escapeHtml(alt.kode) + '" aria-label="Hapus ' + escapeHtml(alt.nama) + '">Hapus</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
    }).join('');
  }

  function renderCalculationTables() {
    var isEmpty = mooraResult.kosong;
    $('calc-empty').hidden = !isEmpty;
    $('calc-content').hidden = isEmpty;
    if (isEmpty) return;

    var p = calcPrecision;

    $('tbody-calc-bobot').innerHTML = mooraResult.bobotInfo.bobotList.map(function (b) {
      var badgeClass = b.tipe === 'cost' ? 'tag-warn' : 'tag-primary';
      var tipeLabel = b.tipe === 'cost' ? 'Cost' : 'Benefit';
      return '<tr>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(b.kode) + '</td>' +
        '<td data-label="Kriteria">' + escapeHtml(b.nama) + '</td>' +
        '<td data-label="Tipe"><span class="tag ' + badgeClass + '">' + tipeLabel + '</span></td>' +
        '<td data-label="Bobot Input (Wj)" class="num-col">' + b.bobotAwal.toFixed(4) + '</td>' +
        '<td data-label="Bobot Normalisasi (wj)" class="num-col">' + b.bobotNormal.toFixed(p) + '</td>' +
      '</tr>';
    }).join('');

    $('tfoot-calc-bobot').innerHTML = '<tr>' +
      '<td colspan="3">Total Bobot</td>' +
      '<td data-label="Total Input" class="num-col">' + mooraResult.bobotInfo.totalBobot.toFixed(4) + '</td>' +
      '<td data-label="Total Normalisasi" class="num-col">1.' + '0'.repeat(p) + '</td>' +
    '</tr>';

    $('tbody-calc-x').innerHTML = state.alternatif.map(function (alt) {
      return '<tr>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(alt.kode) + '</td>' +
        '<td data-label="Alternatif">' + escapeHtml(alt.nama) + '</td>' +
        '<td data-label="C01" class="num-col">' + alt.skor.C01 + '</td>' +
        '<td data-label="C02" class="num-col">' + alt.skor.C02 + '</td>' +
        '<td data-label="C03" class="num-col">' + alt.skor.C03 + '</td>' +
        '<td data-label="C04" class="num-col">' + alt.skor.C04 + '</td>' +
        '<td data-label="C05" class="num-col">' + alt.skor.C05 + '</td>' +
      '</tr>';
    }).join('');

    $('tfoot-calc-x').innerHTML = '<tr>' +
      '<td data-label="Simbol" class="tabular">&radic;&Sigma;X&sup2;</td>' +
      '<td data-label="Keterangan">Pembagi Normalisasi Kolom</td>' +
      '<td data-label="C01" class="num-col">' + formatNum(mooraResult.pembagi.C01, p) + '</td>' +
      '<td data-label="C02" class="num-col">' + formatNum(mooraResult.pembagi.C02, p) + '</td>' +
      '<td data-label="C03" class="num-col">' + formatNum(mooraResult.pembagi.C03, p) + '</td>' +
      '<td data-label="C04" class="num-col">' + formatNum(mooraResult.pembagi.C04, p) + '</td>' +
      '<td data-label="C05" class="num-col">' + formatNum(mooraResult.pembagi.C05, p) + '</td>' +
    '</tr>';

    $('tbody-calc-norm').innerHTML = mooraResult.normalisasi.map(function (row) {
      return '<tr>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(row.kode) + '</td>' +
        '<td data-label="Alternatif">' + escapeHtml(row.nama) + '</td>' +
        '<td data-label="C01" class="num-col">' + formatNum(row.nilai.C01, p) + '</td>' +
        '<td data-label="C02" class="num-col">' + formatNum(row.nilai.C02, p) + '</td>' +
        '<td data-label="C03" class="num-col">' + formatNum(row.nilai.C03, p) + '</td>' +
        '<td data-label="C04" class="num-col">' + formatNum(row.nilai.C04, p) + '</td>' +
        '<td data-label="C05" class="num-col">' + formatNum(row.nilai.C05, p) + '</td>' +
      '</tr>';
    }).join('');

    $('tbody-calc-weighted').innerHTML = mooraResult.terbobot.map(function (row) {
      return '<tr>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(row.kode) + '</td>' +
        '<td data-label="Alternatif">' + escapeHtml(row.nama) + '</td>' +
        '<td data-label="C01" class="num-col">' + formatNum(row.nilai.C01, p) + '</td>' +
        '<td data-label="C02" class="num-col">' + formatNum(row.nilai.C02, p) + '</td>' +
        '<td data-label="C03" class="num-col">' + formatNum(row.nilai.C03, p) + '</td>' +
        '<td data-label="C04" class="num-col">' + formatNum(row.nilai.C04, p) + '</td>' +
        '<td data-label="C05" class="num-col">' + formatNum(row.nilai.C05, p) + '</td>' +
      '</tr>';
    }).join('');

    var rankByKode = {};
    for (var r = 0; r < mooraResult.peringkat.length; r++) {
      rankByKode[mooraResult.peringkat[r].kode] = mooraResult.peringkat[r].peringkat;
    }

    $('tbody-calc-yi').innerHTML = mooraResult.hasil.map(function (h) {
      var rank = rankByKode[h.kode];
      return '<tr>' +
        '<td data-label="Kode" class="tabular">' + escapeHtml(h.kode) + '</td>' +
        '<td data-label="Alternatif">' + escapeHtml(h.nama) + '</td>' +
        '<td data-label="Max (Benefit)" class="num-col">' + formatNum(h.maxBenefit, p) + '</td>' +
        '<td data-label="Min (Cost)" class="num-col">' + formatNum(h.minCost, p) + '</td>' +
        '<td data-label="Nilai Yi" class="num-col"><strong>' + formatNum(h.yi, p) + '</strong></td>' +
        '<td data-label="Peringkat" class="num-col"><strong>#' + rank + '</strong></td>' +
      '</tr>';
    }).join('');
  }

  function renderWeightsForm() {
    $('weights-inputs-grid').innerHTML = state.kriteria.map(function (k) {
      var tipeBadge = k.tipe === 'cost' ? 'Cost' : 'Benefit';
      return '<div class="weight-box">' +
        '<div class="weight-box-head">' +
          '<label class="field-label" for="weight-' + k.kode + '">' + escapeHtml(k.kode + ' ' + k.nama) + '</label>' +
          '<span class="tag ' + (k.tipe === 'cost' ? 'tag-warn' : 'tag-primary') + '">' + tipeBadge + '</span>' +
        '</div>' +
        '<input class="field-input tabular" type="number" id="weight-' + k.kode + '" data-weight-kode="' + k.kode + '" min="0" max="1" step="0.01" value="' + Number(k.bobot).toFixed(2) + '">' +
        '<span class="weight-norm-caption tabular" id="weight-pct-' + k.kode + '">Porsi: ' + Math.round(Number(k.bobot) * 100) + '%</span>' +
      '</div>';
    }).join('');

    updateWeightsLiveStatus();
  }

  function readWeightInputs() {
    var inputs = document.querySelectorAll('[data-weight-kode]');
    var values = {};
    var sum = 0;
    var hasInvalid = false;

    for (var i = 0; i < inputs.length; i++) {
      var kode = inputs[i].getAttribute('data-weight-kode');
      var raw = inputs[i].value.trim();
      var val = raw === '' ? NaN : Number(raw);
      if (!Number.isFinite(val) || val < 0 || val > 1) {
        hasInvalid = true;
      } else {
        sum += val;
      }
      values[kode] = val;
    }

    return { values: values, sum: sum, hasInvalid: hasInvalid };
  }

  function syncPresetHighlight(values) {
    var presetBtns = document.querySelectorAll('[data-preset]');
    for (var i = 0; i < presetBtns.length; i++) {
      var key = presetBtns[i].getAttribute('data-preset');
      var p = WEIGHT_PRESETS[key];
      var matches = !!p && ['C01', 'C02', 'C03', 'C04', 'C05'].every(function (code) {
        return Number.isFinite(values[code]) && Math.abs(values[code] - p.bobot[code]) <= WEIGHT_TOLERANCE;
      });
      presetBtns[i].setAttribute('aria-pressed', matches ? 'true' : 'false');
    }
  }

  function updateWeightsLiveStatus() {
    var info = readWeightInputs();
    var sum = info.sum;
    var diff = sum - 1;
    var isExact = !info.hasInvalid && Math.abs(diff) <= WEIGHT_TOLERANCE;

    for (var i = 0; i < state.kriteria.length; i++) {
      var k = state.kriteria[i];
      var v = info.values[k.kode];
      var pctEl = $('weight-pct-' + k.kode);
      if (pctEl) {
        pctEl.textContent = Number.isFinite(v) && v >= 0
          ? 'Porsi: ' + (v * 100).toFixed(0) + '%'
          : 'Porsi: -';
      }
    }

    $('weight-total-live').textContent = Number.isFinite(sum) ? formatComma(sum, 2) : '-';

    var bar = $('weight-total-bar');
    var badge = $('weights-total-badge');
    var note = $('weight-total-note');

    if (info.hasInvalid) {
      bar.className = 'weight-total-bar weight-total-bar--invalid';
      badge.className = 'tag tag-error tabular';
      badge.textContent = 'Bobot tidak valid';
      note.textContent = 'Setiap bobot harus bernilai antara 0,00 sampai 1,00.';
    } else if (isExact) {
      bar.className = 'weight-total-bar weight-total-bar--valid';
      badge.className = 'tag tag-success tabular';
      badge.textContent = 'Total: 1,00 (Valid)';
      note.textContent = 'Siap diterapkan.';
      $('err-weights').hidden = true;
    } else {
      bar.className = 'weight-total-bar weight-total-bar--invalid';
      badge.className = 'tag tag-error tabular';
      badge.textContent = 'Total: ' + formatComma(sum, 2) + ' (Harus 1,00)';
      if (diff > 0) {
        note.textContent = 'Kelebihan ' + formatComma(diff, 2) + '. Kurangi bobot agar totalnya tepat 1,00.';
      } else {
        note.textContent = 'Kurang ' + formatComma(Math.abs(diff), 2) + '. Tambah bobot agar totalnya tepat 1,00.';
      }
    }

    syncPresetHighlight(info.values);
  }

  function applyWeightPreset(presetKey) {
    var preset = WEIGHT_PRESETS[presetKey];
    if (!preset) return;

    for (var i = 0; i < state.kriteria.length; i++) {
      var code = state.kriteria[i].kode;
      state.kriteria[i].bobot = preset.bobot[code];
    }

    $('err-weights').hidden = true;
    recalculateAndRender();
    showFeedback('success', 'Profil "' + preset.label + '" diterapkan (total bobot = 1,00).');
  }

  function buildRubrikAccordion() {
    var codes = ['C01', 'C02', 'C03', 'C04', 'C05'];
    var container = $('accordion-rubrik');

    container.innerHTML = codes.map(function (kode, idx) {
      var r = Konversi.RUBRIK[kode];
      var num = String(idx + 1).padStart(2, '0');
      var expanded = idx === 0 ? 'true' : 'false';
      var hiddenAttr = idx === 0 ? '' : ' hidden';
      var rowsHtml = r.opsi.map(function (o) {
        return '<tr>' +
          '<td data-label="Rentang / Kategori">' + escapeHtml(o.label) + '</td>' +
          '<td data-label="Keterangan">' + escapeHtml(o.keterangan) + '</td>' +
          '<td data-label="Skor" class="num-col"><strong>' + o.skor + '</strong></td>' +
        '</tr>';
      }).join('');

      return '<div class="accordion-item">' +
        '<button class="accordion-trigger" type="button" aria-expanded="' + expanded + '" aria-controls="rubrik-panel-' + kode + '" id="rubrik-btn-' + kode + '">' +
          '<span class="accordion-trigger-left">' +
            '<span class="accordion-num tabular">' + num + '</span>' +
            '<span class="accordion-title">' + escapeHtml(r.kode + ' ' + r.nama + ' (' + (r.tipe === 'cost' ? 'Cost' : 'Benefit') + ')') + '</span>' +
          '</span>' +
          '<span class="accordion-icon-disc" aria-hidden="true">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"></path></svg>' +
          '</span>' +
        '</button>' +
        '<div class="accordion-panel" id="rubrik-panel-' + kode + '" role="region" aria-labelledby="rubrik-btn-' + kode + '"' + hiddenAttr + '>' +
          '<p class="accordion-note">' + escapeHtml(r.catatan) + '</p>' +
          '<div class="table-wrap">' +
            '<table class="data-table responsive-stack">' +
              '<thead><tr><th>Kategori / Rentang Spesifikasi</th><th>Keterangan</th><th class="num-col">Skor</th></tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    var triggers = container.querySelectorAll('.accordion-trigger');
    for (var i = 0; i < triggers.length; i++) {
      (function (btn, index) {
        btn.addEventListener('click', function () {
          var isOpen = btn.getAttribute('aria-expanded') === 'true';
          for (var j = 0; j < triggers.length; j++) {
            triggers[j].setAttribute('aria-expanded', 'false');
            var pId = triggers[j].getAttribute('aria-controls');
            $(pId).hidden = true;
          }
          if (!isOpen) {
            btn.setAttribute('aria-expanded', 'true');
            $(btn.getAttribute('aria-controls')).hidden = false;
          }
        });

        btn.addEventListener('keydown', function (e) {
          var nextIdx = null;
          if (e.key === 'ArrowDown') nextIdx = (index + 1) % triggers.length;
          else if (e.key === 'ArrowUp') nextIdx = (index - 1 + triggers.length) % triggers.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = triggers.length - 1;
          if (nextIdx !== null) {
            e.preventDefault();
            triggers[nextIdx].focus();
          }
        });
      })(triggers[i], i);
    }
  }

  function initFormOptions() {
    var procSel = $('input-processor');
    procSel.innerHTML = Konversi.RUBRIK.C01.opsi.map(function (o) {
      return '<option value="' + escapeHtml(o.label) + '">Skor ' + o.skor + ' - ' + escapeHtml(o.label) + ' (' + escapeHtml(o.keterangan) + ')</option>';
    }).join('');

    var gpuSel = $('input-gpu');
    gpuSel.innerHTML = Konversi.RUBRIK.C02.opsi.map(function (o) {
      return '<option value="' + escapeHtml(o.label) + '">Skor ' + o.skor + ' - ' + escapeHtml(o.label) + ' (' + escapeHtml(o.keterangan) + ')</option>';
    }).join('');

    updateFormPreviews();
  }

  function updateFormPreviews() {
    try {
      var s1 = Konversi.konversiProcessor($('input-processor').value);
      $('preview-c01').textContent = 'Skor: ' + s1 + ' (' + Konversi.getLabelSkor('C01', s1) + ')';
    } catch (e) {
      $('preview-c01').textContent = 'Skor: -';
    }

    try {
      var s2 = Konversi.konversiGpu($('input-gpu').value);
      $('preview-c02').textContent = 'Skor: ' + s2 + ' (' + Konversi.getLabelSkor('C02', s2) + ')';
    } catch (e) {
      $('preview-c02').textContent = 'Skor: -';
    }

    var ramVal = Number($('input-ram').value);
    if (Number.isFinite(ramVal) && ramVal > 0) {
      var s3 = Konversi.konversiRam(ramVal);
      $('preview-c03').textContent = 'Skor: ' + s3 + ' (' + Konversi.getLabelSkor('C03', s3) + ')';
    } else {
      $('preview-c03').textContent = 'Skor: -';
    }

    var layarVal = Number($('input-layar').value);
    if (Number.isFinite(layarVal) && layarVal > 0) {
      var s4 = Konversi.konversiLayar(layarVal);
      $('preview-c04').textContent = 'Skor: ' + s4 + ' (' + Konversi.getLabelSkor('C04', s4) + ')';
    } else {
      $('preview-c04').textContent = 'Skor: -';
    }

    var hargaVal = Number($('input-harga').value);
    if (Number.isFinite(hargaVal) && hargaVal > 0) {
      var s5 = Konversi.konversiHarga(hargaVal);
      $('preview-c05').textContent = 'Skor: ' + s5 + ' (' + Konversi.getLabelSkor('C05', s5) + ')';
      $('help-harga').textContent = 'Terbaca: ' + Konversi.formatRupiah(hargaVal) + ' (Cost: skor lebih kecil lebih menguntungkan)';
    } else {
      $('preview-c05').textContent = 'Skor: -';
      $('help-harga').textContent = 'Masukkan nominal harga dalam Rupiah, misalnya 18500000.';
    }

    syncPresetChips('input-ram');
    syncPresetChips('input-layar');
    syncPresetChips('input-harga');
  }

  function syncPresetChips(inputId) {
    var val = String($(inputId).value);
    var chips = document.querySelectorAll('.chip-btn[data-target="' + inputId + '"]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', chips[i].getAttribute('data-val') === val ? 'true' : 'false');
    }
  }

  function clearFieldError(inputId, errId) {
    $(inputId).classList.remove('is-invalid');
    $(errId).hidden = true;
  }

  function setFieldError(inputId, errId, textId, msg) {
    $(inputId).classList.add('is-invalid');
    $(textId).textContent = msg;
    $(errId).hidden = false;
  }

  function clearAllLaptopErrors() {
    clearFieldError('input-nama', 'err-nama');
    clearFieldError('input-ram', 'err-ram');
    clearFieldError('input-layar', 'err-layar');
    clearFieldError('input-harga', 'err-harga');
  }

  function generateNextKode() {
    var maxNum = 0;
    for (var i = 0; i < state.alternatif.length; i++) {
      var m = /^A(\d+)$/i.exec(state.alternatif[i].kode);
      if (m) {
        var n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    var next = maxNum + 1;
    return 'A' + (next < 10 ? '0' + next : String(next));
  }

  function resetLaptopForm() {
    $('edit-kode').value = '';
    $('input-nama').value = '';
    $('input-processor').selectedIndex = 0;
    $('input-gpu').selectedIndex = 0;
    $('input-ram').value = '16';
    $('input-layar').value = '144';
    $('input-harga').value = '18500000';
    $('form-laptop-heading').textContent = 'Tambah alternatif laptop';
    $('btn-submit-text').textContent = 'Tambah Laptop';
    $('btn-cancel-edit').hidden = true;
    clearAllLaptopErrors();
    updateFormPreviews();
  }

  function startEditLaptop(kode) {
    var item = state.alternatif.find(function (a) { return a.kode === kode; });
    if (!item) return;

    clearAllLaptopErrors();
    $('edit-kode').value = item.kode;
    $('input-nama').value = item.nama;
    $('input-processor').value = item.spesifikasi.processor;
    $('input-gpu').value = item.spesifikasi.gpu;
    $('input-ram').value = item.spesifikasi.ramGb || 16;
    $('input-layar').value = item.spesifikasi.layarHz || 144;
    $('input-harga').value = item.spesifikasi.hargaRp || 18500000;

    $('form-laptop-heading').textContent = 'Ubah alternatif ' + item.kode;
    $('btn-submit-text').textContent = 'Simpan Perubahan';
    $('btn-cancel-edit').hidden = false;
    updateFormPreviews();

    switchView('data');
    $('input-nama').focus();
  }

  function handleLaptopSubmit(e) {
    e.preventDefault();
    clearAllLaptopErrors();

    var editKode = $('edit-kode').value.trim();
    var nama = $('input-nama').value.trim();
    var processor = $('input-processor').value;
    var gpu = $('input-gpu').value;
    var ramGb = Number($('input-ram').value);
    var layarHz = Number($('input-layar').value);
    var hargaRp = Number($('input-harga').value);

    var firstInvalid = null;

    if (!nama) {
      setFieldError('input-nama', 'err-nama', 'err-nama-text', 'Nama laptop wajib diisi.');
      firstInvalid = firstInvalid || $('input-nama');
    } else {
      var duplicate = state.alternatif.find(function (a) {
        return a.nama.trim().toLowerCase() === nama.toLowerCase() && a.kode !== editKode;
      });
      if (duplicate) {
        setFieldError('input-nama', 'err-nama', 'err-nama-text', 'Nama laptop sudah terdaftar pada kode ' + duplicate.kode + '.');
        firstInvalid = firstInvalid || $('input-nama');
      }
    }

    if (!Number.isFinite(ramGb) || ramGb <= 0) {
      setFieldError('input-ram', 'err-ram', 'err-ram-text', 'Kapasitas RAM harus lebih dari 0 GB.');
      firstInvalid = firstInvalid || $('input-ram');
    }

    if (!Number.isFinite(layarHz) || layarHz <= 0) {
      setFieldError('input-layar', 'err-layar', 'err-layar-text', 'Refresh rate layar harus lebih dari 0 Hz.');
      firstInvalid = firstInvalid || $('input-layar');
    }

    if (!Number.isFinite(hargaRp) || hargaRp <= 0) {
      setFieldError('input-harga', 'err-harga', 'err-harga-text', 'Harga laptop harus lebih dari Rp 0.');
      firstInvalid = firstInvalid || $('input-harga');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    var spesifikasi = {
      processor: processor,
      gpu: gpu,
      ramGb: ramGb,
      layarHz: layarHz,
      hargaRp: hargaRp
    };
    var skor = Konversi.konversiSpesifikasi(spesifikasi);

    if (editKode) {
      for (var i = 0; i < state.alternatif.length; i++) {
        if (state.alternatif[i].kode === editKode) {
          state.alternatif[i].nama = nama;
          state.alternatif[i].spesifikasi = spesifikasi;
          state.alternatif[i].skor = skor;
          state.alternatif[i].sumber = 'Diubah Pengguna';
          break;
        }
      }
      resetLaptopForm();
      recalculateAndRender();
      showFeedback('success', 'Perubahan untuk ' + editKode + ' (' + nama + ') berhasil disimpan dan dihitung ulang.');
    } else {
      var kodeBaru = generateNextKode();
      state.alternatif.push({
        kode: kodeBaru,
        nama: nama,
        spesifikasi: spesifikasi,
        skor: skor,
        sumber: 'Input Pengguna'
      });
      resetLaptopForm();
      recalculateAndRender();
      showFeedback('success', 'Laptop ' + kodeBaru + ' (' + nama + ') berhasil ditambahkan dan peringkat diperbarui.');
    }
  }

  function openDeleteModal(kode, triggerEl) {
    var item = state.alternatif.find(function (a) { return a.kode === kode; });
    if (!item) return;

    pendingDeleteKode = kode;
    lastFocusedBeforeModal = triggerEl || document.activeElement;
    $('delete-modal-title').textContent = 'Hapus ' + item.kode + ' (' + item.nama + ')?';
    $('delete-modal-desc').textContent = 'Data laptop ini akan dihapus dari daftar dan perhitungan MOORA akan diperbarui otomatis.';
    $('delete-modal').hidden = false;
    $('btn-delete-cancel').focus();
  }

  function closeDeleteModal() {
    $('delete-modal').hidden = true;
    pendingDeleteKode = null;
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
    }
  }

  function confirmDelete() {
    if (!pendingDeleteKode) return;
    var deletedKode = pendingDeleteKode;
    var item = state.alternatif.find(function (a) { return a.kode === deletedKode; });
    state.alternatif = state.alternatif.filter(function (a) { return a.kode !== deletedKode; });

    if ($('edit-kode').value === deletedKode) {
      resetLaptopForm();
    }

    closeDeleteModal();
    recalculateAndRender();
    showFeedback('info', 'Alternatif ' + deletedKode + (item ? ' (' + item.nama + ')' : '') + ' telah dihapus.');
  }

  function handleWeightsSubmit(e) {
    e.preventDefault();
    var errBox = $('err-weights');
    errBox.hidden = true;

    var newValues = [];
    var total = 0;

    for (var i = 0; i < state.kriteria.length; i++) {
      var k = state.kriteria[i];
      var input = $('weight-' + k.kode);
      input.classList.remove('is-invalid');
      var raw = input.value.trim();
      var val = raw === '' ? NaN : Number(raw);
      if (!Number.isFinite(val) || val < 0 || val > 1) {
        input.classList.add('is-invalid');
        $('err-weights-text').textContent = 'Bobot ' + k.kode + ' (' + k.nama + ') harus bernilai antara 0,00 dan 1,00.';
        errBox.hidden = false;
        input.focus();
        return;
      }
      newValues.push(val);
      total += val;
    }

    if (Math.abs(total - 1) > WEIGHT_TOLERANCE) {
      $('err-weights-text').textContent = 'Total bobot harus tepat 1,00. Total saat ini ' + formatComma(total, 2) + ', silakan sesuaikan terlebih dahulu.';
      errBox.hidden = false;
      $('weight-C01').focus();
      return;
    }

    for (var j = 0; j < state.kriteria.length; j++) {
      state.kriteria[j].bobot = Number((newValues[j] / total).toFixed(4));
    }

    recalculateAndRender();
    showFeedback('success', 'Bobot kriteria (total 1,00) diterapkan dan seluruh peringkat diperbarui.');
  }

  function handleResetWeightsOnly() {
    applyWeightPreset('default');
  }

  function handleResetDefault() {
    Storage.resetToJournalState().then(function (freshState) {
      state = freshState;
      selectedBreakdownKode = null;
      selectedCompareCodes = [];
      resetLaptopForm();
      $('err-weights').hidden = true;
      recalculateAndRender();
      showFeedback('success', 'Data alternatif dan bobot berhasil dikembalikan ke pengaturan awal.');
    });
  }

  function handleExportCsv() {
    if (mooraResult.kosong) {
      showFeedback('error', 'Tidak ada data alternatif untuk diekspor ke CSV.');
      return;
    }
    var csv = Storage.buildCsvContent(state, mooraResult);
    Storage.triggerDownload('hasil-spk-laptop-moora.csv', csv, 'text/csv;charset=utf-8;');
    showFeedback('success', 'Berkas hasil-spk-laptop-moora.csv berhasil diunduh.');
  }

  function openMobileMenu() {
    $('mobile-menu-sheet').hidden = false;
    $('btn-open-mobile-menu').setAttribute('aria-expanded', 'true');
    $('btn-close-mobile-menu').focus();
  }

  function closeMobileMenu() {
    $('mobile-menu-sheet').hidden = true;
    $('btn-open-mobile-menu').setAttribute('aria-expanded', 'false');
    $('btn-open-mobile-menu').focus();
  }

  function bindEvents() {
    var viewButtons = document.querySelectorAll('[data-view]');
    for (var i = 0; i < viewButtons.length; i++) {
      viewButtons[i].addEventListener('click', function () {
        switchView(this.getAttribute('data-view'));
      });
    }

    var desktopTabs = document.querySelectorAll('.nav-group [role="tab"]');
    for (var t = 0; t < desktopTabs.length; t++) {
      (function (tab, idx) {
        tab.addEventListener('keydown', function (e) {
          var targetIdx = null;
          if (e.key === 'ArrowRight') targetIdx = (idx + 1) % desktopTabs.length;
          else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + desktopTabs.length) % desktopTabs.length;
          else if (e.key === 'Home') targetIdx = 0;
          else if (e.key === 'End') targetIdx = desktopTabs.length - 1;
          if (targetIdx !== null) {
            e.preventDefault();
            desktopTabs[targetIdx].focus();
            switchView(desktopTabs[targetIdx].getAttribute('data-view'));
          }
        });
      })(desktopTabs[t], t);
    }

    $('btn-close-feedback').addEventListener('click', hideFeedback);
    $('btn-reset-header').addEventListener('click', handleResetDefault);
    $('btn-empty-reset').addEventListener('click', handleResetDefault);
    $('btn-alt-empty-reset').addEventListener('click', handleResetDefault);
    $('btn-calc-empty-reset').addEventListener('click', handleResetDefault);

    $('btn-empty-add').addEventListener('click', function () {
      switchView('data');
      $('input-nama').focus();
    });

    $('btn-export-csv').addEventListener('click', handleExportCsv);

    $('select-breakdown-laptop').addEventListener('change', function () {
      selectedBreakdownKode = this.value;
      renderBreakdown();
    });

    $('compare-chips').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-compare-kode]');
      if (!btn) return;
      var kode = btn.getAttribute('data-compare-kode');
      var idx = selectedCompareCodes.indexOf(kode);

      if (idx !== -1) {
        selectedCompareCodes.splice(idx, 1);
        $('compare-hint').textContent = 'Pilih 2 sampai 3 laptop untuk membandingkan spesifikasi dan poin kontribusi secara berdampingan.';
      } else if (selectedCompareCodes.length >= 3) {
        $('compare-hint').textContent = 'Maksimal 3 laptop dapat dibandingkan sekaligus. Nonaktifkan salah satu pilihan terlebih dahulu.';
        return;
      } else {
        selectedCompareCodes.push(kode);
        $('compare-hint').textContent = 'Pilih 2 sampai 3 laptop untuk membandingkan spesifikasi dan poin kontribusi secara berdampingan.';
      }
      renderCompare();
    });

    $('btn-compare-top3').addEventListener('click', function () {
      if (mooraResult.kosong) return;
      selectedCompareCodes = mooraResult.peringkat
        .slice(0, Math.min(3, mooraResult.peringkat.length))
        .map(function (p) { return p.kode; });
      $('compare-hint').textContent = 'Menampilkan perbandingan otomatis laptop peringkat teratas.';
      renderCompare();
    });

    $('form-laptop').addEventListener('submit', handleLaptopSubmit);
    $('btn-cancel-edit').addEventListener('click', resetLaptopForm);
    $('input-processor').addEventListener('change', updateFormPreviews);
    $('input-gpu').addEventListener('change', updateFormPreviews);
    $('input-ram').addEventListener('input', updateFormPreviews);
    $('input-layar').addEventListener('input', updateFormPreviews);
    $('input-harga').addEventListener('input', updateFormPreviews);

    var chipBtns = document.querySelectorAll('.chip-btn');
    for (var c = 0; c < chipBtns.length; c++) {
      chipBtns[c].addEventListener('click', function () {
        var targetId = this.getAttribute('data-target');
        var val = this.getAttribute('data-val');
        $(targetId).value = val;
        updateFormPreviews();
      });
    }

    $('tbody-alternatif').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var kode = btn.getAttribute('data-kode');
      if (action === 'edit') startEditLaptop(kode);
      else if (action === 'delete') openDeleteModal(kode, btn);
    });

    $('btn-delete-cancel').addEventListener('click', closeDeleteModal);
    $('btn-delete-confirm').addEventListener('click', confirmDelete);
    $('delete-modal').addEventListener('click', function (e) {
      if (e.target === $('delete-modal')) closeDeleteModal();
    });

    var precBtns = document.querySelectorAll('[data-prec]');
    for (var p = 0; p < precBtns.length; p++) {
      precBtns[p].addEventListener('click', function () {
        calcPrecision = Number(this.getAttribute('data-prec'));
        for (var j = 0; j < precBtns.length; j++) {
          precBtns[j].setAttribute('aria-pressed', precBtns[j] === this ? 'true' : 'false');
        }
        renderCalculationTables();
      });
    }

    $('form-weights').addEventListener('submit', handleWeightsSubmit);
    $('btn-reset-weights').addEventListener('click', handleResetWeightsOnly);

    $('weights-inputs-grid').addEventListener('input', function (e) {
      if (e.target && e.target.matches('[data-weight-kode]')) {
        e.target.classList.remove('is-invalid');
      }
      updateWeightsLiveStatus();
    });

    $('weight-presets').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-preset]');
      if (!btn) return;
      applyWeightPreset(btn.getAttribute('data-preset'));
    });

    $('btn-open-mobile-menu').addEventListener('click', openMobileMenu);
    $('btn-close-mobile-menu').addEventListener('click', closeMobileMenu);
    $('btn-reset-mobile').addEventListener('click', function () {
      closeMobileMenu();
      handleResetDefault();
    });

    var mobileItems = document.querySelectorAll('[data-mobile-view]');
    for (var m = 0; m < mobileItems.length; m++) {
      mobileItems[m].addEventListener('click', function () {
        var view = this.getAttribute('data-mobile-view');
        closeMobileMenu();
        switchView(view);
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('delete-modal').hidden) {
          closeDeleteModal();
        } else if (!$('mobile-menu-sheet').hidden) {
          closeMobileMenu();
        }
      }
    });
  }

  function init() {
    initFormOptions();
    buildRubrikAccordion();
    bindEvents();
    updateHeaderContext(activeView);

    Storage.loadInitialState().then(function (result) {
      $('loading-banner').hidden = true;
      state = result.state;
      recalculateAndRender();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

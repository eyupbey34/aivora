'use strict';

(() => {
  const dialog = document.querySelector('#karar');
  const form = document.querySelector('#karar-form');
  const fields = form.elements;
  const draft = document.querySelector('#prompt');
  const status = document.querySelector('#karar-status');
  const format = new Intl.NumberFormat('tr-TR', {maximumFractionDigits: 1});
  const example = [
    ['Yeni bir şey öğrenmek', 4, 5, 3],
    ['Bütçeme uygunluk', 3, 2, 5],
    ['Sosyalleşmek', 2, 5, 2]
  ];

  function makeScore(value, label) {
    const select = document.createElement('select');
    select.setAttribute('aria-label', label);
    for (let i = 1; i <= 5; i++) select.add(new Option(i, i, i === value, i === value));
    return select;
  }

  const rows = example.map(([name, weight, a, b], index) => {
    const row = document.createElement('div');
    row.className = 'karar-row';
    const label = document.createElement('input');
    label.required = true;
    label.maxLength = 32;
    label.value = label.defaultValue = name;
    label.setAttribute('aria-label', (index + 1) + '. ölçüt');
    const controls = [weight, a, b].map((value, i) =>
      makeScore(value, (index + 1) + '. ölçüt, ' + ['önem derecesi', 'A puanı', 'B puanı'][i])
    );
    row.append(label, ...controls);
    document.querySelector('#karar-rows').append(row);
    return {label, weight: controls[0], a: controls[1], b: controls[2]};
  });

  function readState() {
    const names = [fields.left.value.trim() || 'A seçeneği', fields.right.value.trim() || 'B seçeneği'];
    const criteria = rows.map((row, i) => ({
      label: row.label.value.trim() || (i + 1) + '. ölçüt',
      weight: Number(row.weight.value), a: Number(row.a.value), b: Number(row.b.value)
    }));
    const total = criteria.reduce((sum, c) => sum + c.weight, 0);
    const sums = ['a', 'b'].map(key => criteria.reduce((sum, c) => sum + c.weight * c[key], 0));
    const scores = sums.map(sum => sum * 20 / total);
    const gap = sums[0] - sums[1];
    const winner = gap === 0 ? 'İki seçenek dengede' : names[gap > 0 ? 0 : 1] + ' önde';
    let alternative = null;
    criteria.forEach((c, index) => {
      for (let weight = 1; weight <= 5; weight++) {
        const change = weight - c.weight;
        const newGap = gap + change * (c.a - c.b);
        if (!newGap || Math.sign(newGap) === Math.sign(gap)) continue;
        if (!alternative || Math.abs(change) < alternative.distance) {
          alternative = {index, weight, distance: Math.abs(change), leader: names[newGap > 0 ? 0 : 1]};
        }
      }
    });
    let insight = gap ? 'Tek bir ölçütün önemini değiştirmek diğer seçeneği öne geçirmiyor.' :
      'Her ölçütte iki seçeneğe de aynı puanı verdin. Öncelikleri değiştirdiğinde eşitlik korunur.';
    if (alternative) {
      const c = criteria[alternative.index];
      insight = '“' + c.label + '” için önemi ' + c.weight + ' yerine ' + alternative.weight +
        ' seçersen “' + alternative.leader + '” öne geçer.';
    }
    return {topic: fields.topic.value.trim(), names, criteria, scores, winner, alternative, insight};
  }

  function render() {
    const state = readState();
    document.querySelector('#karar-winner').textContent = state.winner;
    const bars = state.names.map((name, i) => {
      const group = document.createElement('div');
      group.className = 'karar-score';
      const line = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = name;
      const score = document.createElement('b');
      score.textContent = format.format(state.scores[i]) + ' / 100';
      const bar = document.createElement('progress');
      bar.setAttribute('aria-label', name);
      bar.max = 100;
      bar.value = state.scores[i];
      line.append(label, score);
      group.append(line, bar);
      return group;
    });
    document.querySelector('#karar-bars').replaceChildren(...bars);
    document.querySelector('#karar-insight').textContent = state.insight;
    document.querySelector('#karar-try').hidden = !state.alternative;
  }

  document.querySelectorAll('[data-open-karar]').forEach(button => {
    button.addEventListener('click', () => {
      render();
      dialog.showModal();
      dialog.scrollTop = 0;
      document.querySelector('#karar-close').focus();
    });
  });
  document.querySelector('#karar-close').onclick = () => dialog.close();
  document.addEventListener('aivora-account-change', () => {
    dialog.close();
    form.reset();
    status.textContent = '';
    render();
  });
  form.addEventListener('input', () => {
    status.textContent = '';
    render();
  });
  document.querySelector('#karar-try').onclick = () => {
    const scenario = readState().alternative;
    if (!scenario) return;
    rows[scenario.index].weight.value = scenario.weight;
    render();
    status.textContent = 'Önem derecesi güncellendi. ' + readState().winner + '.';
  };

  function valid() {
    for (const input of form.querySelectorAll('input')) {
      if (input.value.trim()) continue;
      input.focus();
      status.textContent = 'Karara, seçeneklere ve her ölçüte bir ad yaz.';
      return false;
    }
    return form.reportValidity();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!valid()) return;
    const s = readState();
    const report = [
      'Karar Provası — ' + s.topic,
      'A: ' + s.names[0] + ' · B: ' + s.names[1],
      ...s.criteria.map(c => c.label + ' (önem ' + c.weight + '/5): A ' + c.a + '/5, B ' + c.b + '/5'),
      'Ağırlıklı puan: A ' + format.format(s.scores[0]) + '/100, B ' + format.format(s.scores[1]) + '/100.',
      s.insight,
      'Bu kararda gözden kaçırmış olabileceğim bir ölçüt ve kararımı sınayacak küçük bir deneme öner.'
    ].join('\n');
    const next = draft.value ? draft.value + '\n\n' + report : report;
    if (draft.maxLength >= 0 && next.length > draft.maxLength) {
      status.textContent = 'Taslakta yeterli yer yok. Önce mevcut mesajı kısalt.';
      return;
    }
    draft.value = next;
    draft.dispatchEvent(new Event('input', {bubbles: true}));
    dialog.close();
    draft.focus();
  });

  function downloadCard(s) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#191c1b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    function line(text, y, size, color, bold = false) {
      ctx.fillStyle = color;
      ctx.font = (bold ? 'bold ' : '') + size + 'px system-ui, sans-serif';
      ctx.fillText(text, 72, y, 936);
    }
    function block(text, y, size, color) {
      ctx.font = 'bold ' + size + 'px system-ui, sans-serif';
      let current = '';
      for (const word of text.split(/\s+/u)) {
        if (current && ctx.measureText(current + ' ' + word).width > 930) {
          line(current, y, size, color, true);
          current = '';
          y += size + 10;
        }
        current = current ? current + ' ' + word : word;
      }
      line(current, y, size, color, true);
      return y + size + 10;
    }
    line('aivora   /   Karar Provası', 100, 35, '#d2edb2', true);
    let y = block(s.topic, 210, 49, '#ffffff') + 55;
    s.names.forEach((name, i) => {
      const color = ['#d2edb2', '#ba9ed7'][i];
      line((i ? 'B   ' : 'A   ') + name, y, 38, '#ffffff', true);
      line(format.format(s.scores[i]) + ' / 100', y + 57, 40, color);
      ctx.fillStyle = '#353a37';
      ctx.fillRect(72, y + 82, 936, 16);
      ctx.fillStyle = color;
      ctx.fillRect(72, y + 82, 936 * s.scores[i] / 100, 16);
      y += 165;
    });
    line('Ölçütler ve önem dereceleri', y + 10, 32, '#ffffff', true);
    s.criteria.forEach((c, i) => line(c.label + '   ·   ' + c.weight + '/5', y + 65 + i * 55, 32, '#d6d9d5'));
    block(s.insight, y + 305, 34, '#d2edb2');
    line('aivora.tr', 1280, 32, '#b6bcb5');
    canvas.toBlob(blob => {
      if (!blob) { status.textContent = 'Kart oluşturulamadı. Tekrar dene.'; return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'aivora-karar-provasi.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }, 'image/png');
  }

  document.querySelector('#karar-card').onclick = () => { if (valid()) downloadCard(readState()); };
})();

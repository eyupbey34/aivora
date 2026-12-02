'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const messages = byId('messages');
  const find = byId('findDialog');
  const study = byId('studyDialog');
  const records = new WeakMap();
  let account = null;
  let editing = null;
  let review = [];
  let position = 0;

  for (const dialog of [find, study]) {
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
  }

  function registerMessage(article, role, text) {
    records.set(article, {role, text});
    if (role !== 'assistant' || !text) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card-from-reply';
    button.textContent = 'Kart oluştur';
    button.onclick = () => {
      if (!account) return;
      let previous = article.previousElementSibling;
      while (previous && records.get(previous)?.role !== 'user') previous = previous.previousElementSibling;
      editCard(null, records.get(previous)?.text || '', text);
      study.showModal();
      byId('cardFront').focus();
    };
    article.querySelector('.message-body').append(button);
  }

  function syncFind() {
    byId('findMessage').hidden = !Array.from(messages.children).some(node => records.has(node));
    if (find.open) searchMessages();
  }
  new MutationObserver(syncFind).observe(messages, {childList: true});

  function searchMessages() {
    const query = byId('findQuery').value.trim().toLocaleLowerCase('tr');
    const results = byId('findResults');
    results.replaceChildren();
    let count = 0;
    if (query) for (const article of messages.children) {
      const record = records.get(article);
      if (!record) continue;
      const start = record.text.toLocaleLowerCase('tr').indexOf(query);
      if (start < 0) continue;
      count++;
      const button = document.createElement('button');
      button.type = 'button';
      const speaker = document.createElement('small');
      speaker.textContent = record.role === 'user' ? 'Sen' : 'Aivora';
      const left = Math.max(0, start - 38), right = Math.min(record.text.length, start + query.length + 65);
      const mark = document.createElement('mark');
      mark.textContent = record.text.slice(start, start + query.length);
      button.append(speaker, (left ? '…' : '') + record.text.slice(left, start), mark,
        record.text.slice(start + query.length, right) + (right < record.text.length ? '…' : ''));
      button.onclick = () => {
        find.close();
        article.tabIndex = -1;
        article.focus({preventScroll: true});
        article.scrollIntoView({block: 'center', behavior: 'instant'});
        article.classList.add('search-hit');
        setTimeout(() => article.classList.remove('search-hit'), 1800);
      };
      results.append(button);
    }
    byId('findCount').textContent = query ? (count ? count + ' mesaj bulundu.' : 'Eşleşen mesaj yok.') : '';
  }
  byId('findQuery').oninput = searchMessages;
  byId('findMessage').onclick = () => {
    byId('findQuery').value = '';
    searchMessages();
    find.showModal();
    byId('findQuery').focus();
  };

  const prefix = () => 'aivora:study:' + account + ':';
  function loadCards() {
    const cards = [];
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix())) continue;
      try {
        const card = JSON.parse(localStorage.getItem(key));
        if (card && typeof card.front === 'string' && typeof card.back === 'string') {
          cards.push({...card, id: key.slice(prefix().length)});
        }
      } catch (error) { if (!(error instanceof SyntaxError)) throw error; }
    }
    return cards.sort((a,b) => a.due - b.due || a.front.localeCompare(b.front, 'tr'));
  }

  function status(text) { byId('studyStatus').textContent = text; }
  function panel(id, title) {
    byId('studyTitle').textContent = title;
    for (const section of ['cardShelf','cardEditor','cardReview']) byId(section).hidden = section !== id;
    status('');
  }
  function shelf(note = '') {
    panel('cardShelf', 'Çalışma kartlarım');
    const list = byId('cardList');
    list.replaceChildren();
    const start = byId('startReview');
    byId('exportCards').disabled = true;
    start.disabled = true;
    start.textContent = 'Tekrara başla';
    try {
      const cards = loadCards();
      byId('exportCards').disabled = !cards.length;
      const now = Date.now();
      const due = cards.filter(card => card.due <= now).length;
      start.disabled = !due;
      if (due) start.textContent += ' (' + due + ')';
      for (const card of cards) {
        const button = document.createElement('button');
        const label = document.createElement('small');
        label.textContent = card.due <= now ? 'Tekrara hazır' : new Date(card.due).toLocaleDateString('tr-TR', {day:'numeric',month:'long'}) + ' tarihinde tekrar';
        button.type = 'button';
        button.append(label, card.front);
        button.onclick = () => editCard(card, card.front, card.back);
        list.append(button);
      }
      status(note || (cards.length ? '' : 'İlk kartını yaz veya bir sohbet yanıtından kart oluştur.'));
    } catch { status('Kartlara erişilemedi. Tarayıcının site depolama iznini kontrol et.'); }
  }
  byId('openStudy').onclick = () => {
    window.aivoraMenu?.setOpen(false);
    if (!account) { byId('account').click(); return; }
    shelf();
    study.showModal();
  };
  function editCard(card, front, back) {
    editing = card;
    panel('cardEditor', card ? 'Kartı düzenle' : 'Yeni çalışma kartı');
    byId('cardFront').value = front;
    byId('cardBack').value = back;
    byId('deleteCard').hidden = !card;
    byId('cardFront').focus();
  }
  byId('exportCards').onclick = () => {
    if (!account) return;
    try {
      const cards = loadCards();
      if (!cards.length) { shelf(); return; }
      const text = cards.map((card, i) => (i + 1) + '. ' + card.front + '\n\n' + card.back).join('\n\n────────\n\n');
      const url = URL.createObjectURL(new Blob([text], {type: 'text/plain;charset=utf-8'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'aivora-calisma-kartlari.txt';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { status('Kart dosyası hazırlanamadı.'); }
  };
  byId('newCard').onclick = () => editCard(null, '', '');
  byId('cancelCard').onclick = () => shelf();
  byId('cardEditor').onsubmit = event => {
    event.preventDefault();
    if (!account) return;
    const front = byId('cardFront').value.trim(), back = byId('cardBack').value.trim();
    if (!front || !back) { status('Soruyu ve yanıtı doldur.'); return; }
    try {
      const id = editing?.id || crypto.randomUUID();
      localStorage.setItem(prefix() + id, JSON.stringify({front, back, due: editing?.due || 0}));
    } catch { status('Kart kaydedilemedi. Tarayıcı depolaması kapalı veya dolu olabilir.'); return; }
    shelf('Kart kaydedildi.');
  };
  byId('deleteCard').onclick = () => {
    if (!account || !editing || !confirm('Bu çalışma kartı silinsin mi?')) return;
    try { localStorage.removeItem(prefix() + editing.id); }
    catch { status('Kart silinemedi.'); return; }
    shelf('Kart silindi.');
  };
  function showReview() {
    if (position >= review.length) { shelf('Bugünkü tekrarını tamamladın.'); return; }
    panel('cardReview', 'Kart tekrarı');
    byId('reviewProgress').textContent = (position + 1) + ' / ' + review.length;
    byId('reviewQuestion').textContent = review[position].front;
    byId('reviewAnswer').textContent = review[position].back;
    byId('reviewAnswer').hidden = true;
    byId('revealCard').hidden = false;
    byId('reviewLater').hidden = byId('reviewTomorrow').hidden = true;
    byId('reviewQuestion').focus();
  }
  byId('startReview').onclick = () => {
    try { review = loadCards().filter(card => card.due <= Date.now()); }
    catch { status('Kartlar okunamadı.'); return; }
    position = 0;
    showReview();
  };
  byId('revealCard').onclick = () => {
    byId('reviewAnswer').hidden = false;
    byId('revealCard').hidden = true;
    byId('reviewLater').hidden = byId('reviewTomorrow').hidden = false;
    byId('reviewTomorrow').focus();
  };
  function advance(days) {
    if (!account || position >= review.length) return;
    try {
      const key = prefix() + review[position].id;
      const card = JSON.parse(localStorage.getItem(key));
      if (card) {
        const due = new Date();
        due.setDate(due.getDate() + days);
        due.setHours(0, 0, 0, 0);
        localStorage.setItem(key, JSON.stringify({...card, due: due.getTime()}));
      }
    } catch { status('Tekrar tarihi kaydedilemedi. Yeniden dene.'); return; }
    position++;
    showReview();
  }
  byId('reviewTomorrow').onclick = () => advance(1);
  byId('reviewLater').onclick = () => advance(3);
  byId('endReview').onclick = () => shelf();
  window.addEventListener('storage', event => {
    if (account && study.open && !byId('cardShelf').hidden && (!event.key || event.key.startsWith(prefix()))) shelf();
  });
  function setAccount(id) {
    account = id || null;
    editing = null;
    review = [];
    if (study.open) study.close();
    if (find.open) find.close();
    byId('cardEditor').reset();
    for (const id of ['cardList','reviewQuestion','reviewAnswer','findResults','findCount','studyStatus']) byId(id).replaceChildren();
    byId('findQuery').value = '';
  }
  window.aivoraStudy = {registerMessage, setAccount};
})();

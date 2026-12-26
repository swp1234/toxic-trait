// The second tap of a double tap must not answer the next question or press what appears under the finger.
(function (options) {
  var last = null;
  document.addEventListener('click', function (e) {
    if (!e.isTrusted || !e.detail) return; // keyboard and scripts
    var quick = last && e.timeStamp - last.time < 400 && Math.abs(e.clientX - last.x) < 30 && Math.abs(e.clientY - last.y) < 30;
    if (quick && (e.target !== last.target || e.target.closest(options))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    last = { time: e.timeStamp, x: e.clientX, y: e.clientY, target: e.target };
  }, true);
})('#scenarioContainer .reply-option, #scenarioContainer .reaction-btn');
/* Toxic Trait Tribunal - Text Message Tribunal Mechanic */
(function() {
  'use strict';

  // ============================================================
  // I18N HELPERS
  // ============================================================
  function getI18n() {
    try {
      if (typeof i18n !== 'undefined') return i18n;
    } catch (e) { /* silent */ }
    return null;
  }

  function t(key) {
    try {
      var inst = getI18n();
      if (inst && typeof inst.t === 'function') {
        var val = inst.t(key);
        return (val && val !== key) ? val : key;
      }
    } catch (e) { /* silent */ }
    return key;
  }

  function fmt(template, values) {
    return template.replace(/\{(\w+)\}/g, function(_, k) {
      return values[k] !== undefined ? values[k] : '{' + k + '}';
    });
  }

  // Verdict rules and scenario data live in js/verdict.js.
  var ARCHETYPES = ToxicVerdict.ARCHETYPES;
  var SCENARIOS = ToxicVerdict.SCENARIOS;
  var TOTAL_ROUNDS = SCENARIOS.length; // 8 chats + 4 posts

  // ============================================================
  // APP STATE
  // ============================================================
  var currentRound = 0;
  var choices = [];   // option index per round; memory only, never sent, stored or put in a URL
  var verdict = null; // what ToxicVerdict.judge made of the choices

  // ============================================================
  // DOM HELPERS
  // ============================================================
  function $(id) { return document.getElementById(id); }

  function hideScreen(id) {
    var el = $(id);
    if (el) el.style.display = 'none';
  }

  function showScreen(id) {
    var el = $(id);
    if (el) {
      el.style.display = 'block';
      el.classList.remove('fade-in');
      void el.offsetWidth;
      el.classList.add('fade-in');
    }
  }

  // ============================================================
  // THEME TOGGLE
  // ============================================================
  function initTheme() {
    var saved = localStorage.getItem('theme');
    var icon = $('themeIcon');
    if (saved === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      if (icon) icon.textContent = '\uD83C\uDF19';
    }
    var btn = $('themeToggle');
    if (btn) {
      btn.addEventListener('click', function() {
        var isLight = document.documentElement.getAttribute('data-theme') === 'light';
        if (isLight) {
          document.documentElement.removeAttribute('data-theme');
          localStorage.setItem('theme', 'dark');
          if (icon) icon.textContent = '\u2600\uFE0F';
        } else {
          document.documentElement.setAttribute('data-theme', 'light');
          localStorage.setItem('theme', 'light');
          if (icon) icon.textContent = '\uD83C\uDF19';
        }
      });
    }
  }

  // ============================================================
  // LANGUAGE SELECTOR
  // ============================================================
  function initLangSelector() {
    var langBtn = $('langBtn');
    var dropdown = $('langDropdown');
    if (!langBtn || !dropdown) return;

    langBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      dropdown.classList.toggle('open');
    });

    var options = document.querySelectorAll('.lang-option');
    options.forEach(function(btn) {
      btn.addEventListener('click', function() {
        var lang = btn.dataset.lang;
        var inst = getI18n();
        if (inst && typeof inst.setLanguage === 'function') {
          inst.setLanguage(lang).then(function() {
            updateLangLabel(btn);
            preserveLanguageLinks();
            renderCuratedResources();
            if (verdict) renderVerdict();
          });
        }
        dropdown.classList.remove('open');
      });
    });

    document.addEventListener('click', function() {
      dropdown.classList.remove('open');
    });
  }

  function updateLangLabel(btn) {
    var label = $('currentLang');
    if (label) {
      var parts = btn.textContent.trim().split(' ');
      label.textContent = parts.slice(1).join(' ') || parts[0];
    }
  }

  // ============================================================
  // START
  // ============================================================
  function initStart() {
    var btn = $('startBtn');
    if (btn) {
      btn.addEventListener('click', function() {
        resetState();
        if (typeof gtag !== 'undefined') {
          gtag('event', 'test_start', {
            event_category: 'toxic_trait_tribunal',
            app_name: 'toxic-trait'
          });
        }
        // The guide and footer step aside until the verdict, so they do not jump with every question.
        document.body.classList.add('playing');
        hideScreen('start-screen');
        showScreen('quiz-screen');
        renderRound(0);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  function resetState() {
    currentRound = 0;
    choices = [];
    verdict = null;
    clearVerdict();
  }

  // ============================================================
  // ROUND RENDERING
  // ============================================================
  function renderRound(idx) {
    currentRound = idx;
    updateMeter();

    var container = $('scenarioContainer');
    if (!container) return;
    container.innerHTML = '';

    var scenario = SCENARIOS[idx];
    updatePhaseLabel(scenario.social ? 'social' : 'messages');
    if (scenario.social) renderSocialScenario(container, scenario, idx);
    else renderTextScenario(container, scenario, idx);
  }

  function updatePhaseLabel(phase) {
    var icon = $('phaseIcon');
    var text = $('phaseText');
    if (phase === 'messages') {
      if (icon) icon.textContent = '\uD83D\uDCAC';
      if (text) text.textContent = t('phase.messages');
    } else {
      if (icon) icon.textContent = '\uD83D\uDCF1';
      if (text) text.textContent = t('phase.social');
    }
  }

  function updateMeter() {
    var bar = $('toxMeterBar');
    var count = $('roundCount');
    if (bar) {
      var pct = (currentRound / TOTAL_ROUNDS) * 100;
      bar.style.width = pct + '%';
    }
    if (count) {
      var template = t('meter.count');
      if (template === 'meter.count') template = '{current} / {total}';
      count.textContent = fmt(template, { current: currentRound + 1, total: TOTAL_ROUNDS });
    }
  }

  // ============================================================
  // TEXT MESSAGE SCENARIO (Phase 1)
  // ============================================================
  function renderTextScenario(container, scenario, roundIdx) {
    var chatDiv = document.createElement('div');
    chatDiv.className = 'chat-container fade-in';

    // Chat header
    var header = document.createElement('div');
    header.className = 'chat-header';
    header.innerHTML = '<div class="chat-avatar">' + scenario.avatar + '</div>' +
      '<div><div class="chat-name">' + t('scenarios.' + scenario.id + '.name') + '</div>' +
      '<div class="chat-status">' + t('chat.online') + '</div></div>';
    chatDiv.appendChild(header);

    // Chat body with message bubbles
    var body = document.createElement('div');
    body.className = 'chat-body';

    // Timestamp
    var ts = document.createElement('div');
    ts.className = 'chat-timestamp';
    ts.textContent = t('chat.today');
    body.appendChild(ts);

    // Their message(s) - can have multiple bubbles
    var msgs = t('scenarios.' + scenario.id + '.messages');
    if (typeof msgs === 'string') msgs = [msgs];
    if (Array.isArray(msgs)) {
      msgs.forEach(function(msg) {
        var bubble = document.createElement('div');
        bubble.className = 'chat-bubble theirs';
        bubble.textContent = msg;
        body.appendChild(bubble);
      });
    } else {
      var bubble = document.createElement('div');
      bubble.className = 'chat-bubble theirs';
      bubble.textContent = t('scenarios.' + scenario.id + '.messages');
      body.appendChild(bubble);
    }

    chatDiv.appendChild(body);

    // Reply options
    var replyDiv = document.createElement('div');
    replyDiv.className = 'reply-options';

    scenario.options.forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.className = 'reply-option';
      btn.textContent = t('scenarios.' + scenario.id + '.options.' + i);
      btn.addEventListener('click', function() {
        handleTextReply(chatDiv, body, replyDiv, btn, opt, roundIdx, i);
      });
      replyDiv.appendChild(btn);
    });

    chatDiv.appendChild(replyDiv);
    container.appendChild(chatDiv);
  }

  function handleTextReply(chatDiv, body, replyDiv, btn, opt, roundIdx, optIdx) {
    if (replyDiv.dataset.done) return; // a second Enter must not count twice
    replyDiv.dataset.done = '1';
    // Disable all reply buttons
    var allBtns = replyDiv.querySelectorAll('.reply-option');
    allBtns.forEach(function(b) { b.classList.add('disabled'); });
    btn.classList.add('selected');

    // Add the user's reply as a bubble
    var myBubble = document.createElement('div');
    myBubble.className = 'chat-bubble mine';
    myBubble.textContent = btn.textContent;
    body.appendChild(myBubble);

    choices[roundIdx] = optIdx;
    var isToxic = Object.keys(opt.dims).length > 0;

    // Show stamp
    setTimeout(function() {
      showStamp(chatDiv, isToxic);
    }, 400);

    // Advance after delay
    setTimeout(function() {
      if (currentRound !== roundIdx) return;
      if (currentRound < TOTAL_ROUNDS - 1) {
        renderRound(currentRound + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        showVerdictScreen();
      }
    }, 1400);
  }

  // ============================================================
  // SOCIAL MEDIA SCENARIO (Phase 2)
  // ============================================================
  function renderSocialScenario(container, scenario, roundIdx) {
    var postDiv = document.createElement('div');
    postDiv.className = 'social-post fade-in';

    // Post header
    var header = document.createElement('div');
    header.className = 'social-post-header';
    header.innerHTML = '<div class="social-avatar">' + scenario.avatar + '</div>' +
      '<div class="social-user-info">' +
      '<div class="social-username">' + t('scenarios.' + scenario.id + '.username') + '</div>' +
      '<div class="social-handle">' + t('scenarios.' + scenario.id + '.handle') + '</div>' +
      '</div>';
    postDiv.appendChild(header);

    // Post image area (optional)
    var hasImage = t('scenarios.' + scenario.id + '.image');
    if (hasImage && hasImage !== 'scenarios.' + scenario.id + '.image') {
      var imgDiv = document.createElement('div');
      imgDiv.className = 'social-post-image';
      imgDiv.textContent = hasImage;
      postDiv.appendChild(imgDiv);
    }

    // Post content
    var content = document.createElement('div');
    content.className = 'social-post-content';
    content.textContent = t('scenarios.' + scenario.id + '.content');
    postDiv.appendChild(content);

    // Engagement stats
    var engagement = document.createElement('div');
    engagement.className = 'social-engagement';
    engagement.textContent = t('scenarios.' + scenario.id + '.engagement');
    postDiv.appendChild(engagement);

    // Reaction bar
    var reactionBar = document.createElement('div');
    reactionBar.className = 'reaction-bar';

    scenario.options.forEach(function(reaction, i) {
      var btn = document.createElement('button');
      btn.className = 'reaction-btn';
      btn.textContent = reaction.emoji;
      btn.setAttribute('aria-label', reaction.emoji);
      btn.addEventListener('click', function() {
        handleReaction(postDiv, reactionBar, btn, reaction, roundIdx, i);
      });
      reactionBar.appendChild(btn);
    });

    postDiv.appendChild(reactionBar);
    container.appendChild(postDiv);
  }

  function handleReaction(postDiv, reactionBar, btn, reaction, roundIdx, optIdx) {
    if (reactionBar.dataset.done) return; // a second Enter must not count twice
    reactionBar.dataset.done = '1';
    // Disable all
    var allBtns = reactionBar.querySelectorAll('.reaction-btn');
    allBtns.forEach(function(b) { b.classList.add('disabled'); });
    btn.classList.add('selected');

    choices[roundIdx] = optIdx;
    var isToxic = Object.keys(reaction.dims).length > 0;

    // Show stamp
    setTimeout(function() {
      showStamp(postDiv, isToxic);
    }, 300);

    // Advance
    setTimeout(function() {
      if (currentRound !== roundIdx) return;
      if (currentRound < TOTAL_ROUNDS - 1) {
        renderRound(currentRound + 1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        showVerdictScreen();
      }
    }, 1200);
  }

  // ============================================================
  // STAMP ANIMATION
  // ============================================================
  function showStamp(containerEl, isToxic) {
    // Remove existing stamp if any
    var existing = containerEl.querySelector('.stamp-overlay');
    if (existing) existing.remove();

    var overlay = document.createElement('div');
    overlay.className = 'stamp-overlay';
    var stamp = document.createElement('div');
    stamp.className = 'stamp ' + (isToxic ? 'toxic' : 'clean');
    stamp.textContent = isToxic ? t('stamp.toxic') : t('stamp.clean');
    overlay.appendChild(stamp);
    containerEl.appendChild(overlay);
  }

  // ============================================================
  // VERDICT / RESULT
  // ============================================================
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setText(id, text) {
    var node = $(id);
    if (node) node.textContent = text;
  }

  function show(id, visible) {
    var node = $(id);
    if (node) node.hidden = !visible;
  }

  // What the hero, the story card and the share text all say.
  function headline() {
    var key = verdict.primary || verdict.kind;
    var emoji = { acquitted: '\uD83D\uDD4A\uFE0F', insufficient: '\uD83D\uDDC2\uFE0F', hung: '\u2696\uFE0F' };
    return {
      stamp: t('verdict.' + verdict.kind),
      emoji: verdict.primary ? ARCHETYPES[verdict.primary].emoji : emoji[verdict.kind],
      title: t('archetypes.' + key + '.title'),
      desc: t('archetypes.' + key + '.desc')
    };
  }

  // The sentence about the two verdicts that came up together.
  function pairText() {
    if (verdict.kind === 'hung') {
      return verdict.mode === 'many' ? t('reading.many') : t('pairs.' + ToxicVerdict.pairKey(verdict.tied[0], verdict.tied[1]));
    }
    if (verdict.kind !== 'guilty') return '';
    return verdict.second ? t('pairs.' + ToxicVerdict.pairKey(verdict.primary, verdict.second)) : t('reading.secondMany');
  }

  function situation(answer) {
    var base = 'scenarios.' + answer.id;
    if (answer.social) return { who: t(base + '.username'), said: t(base + '.content') };
    var messages = t(base + '.messages');
    return { who: t(base + '.name'), said: Array.isArray(messages) ? messages.join('\n') : messages };
  }

  function answerCard(answer, isEvidence) {
    var read = 'evidence.' + answer.id + '.' + answer.option;
    var context = situation(answer);
    var card = el('article', 'exhibit' + (isEvidence ? '' : ' favor'));
    card.dataset.answer = answer.id;
    var said = el('p', 'exhibit-said');
    said.appendChild(el('strong', '', context.who));
    said.appendChild(el('span', '', context.said));
    card.appendChild(said);
    card.appendChild(el('p', 'exhibit-label', t('reading.mine')));
    card.appendChild(el('div', 'exhibit-mine' + (answer.social ? ' is-emoji' : ' chat-bubble mine'),
      answer.social ? SCENARIOS[answer.index].options[answer.option].emoji : t('scenarios.' + answer.id + '.options.' + answer.option)));
    if (isEvidence) card.appendChild(el('p', 'exhibit-label', t('reading.reads')));
    card.appendChild(el('p', 'exhibit-text', t(read + '.read')));
    if (isEvidence) {
      card.appendChild(el('p', 'exhibit-label', t('reading.instead')));
      card.appendChild(el('p', 'exhibit-alt', t(read + '.alt')));
    }
    return card;
  }

  function fill(id, answers, isEvidence) {
    var box = $(id);
    if (!box) return;
    box.textContent = '';
    answers.forEach(function(answer) { box.appendChild(answerCard(answer, isEvidence)); });
  }

  function countRow(label, count, total) {
    var row = el('div', 'tox-dimension');
    var header = el('div', 'tox-dim-header');
    header.appendChild(el('span', 'tox-dim-name', label));
    header.appendChild(el('span', 'tox-dim-value', count + ' / ' + total));
    var track = el('div', 'tox-dim-bar-bg');
    var bar = el('div', 'tox-dim-bar');
    bar.style.width = (count / total * 100) + '%';
    track.appendChild(bar);
    row.appendChild(header);
    row.appendChild(track);
    return row;
  }

  function renderVerdict() {
    var v = verdict;
    var top = headline();
    var typed = v.kind === 'guilty' || v.kind === 'hung';
    setText('resultStamp', top.stamp);
    setText('resultEmoji', top.emoji);
    setText('resultTitle', top.title);
    setText('resultDesc', top.desc);

    setText('countValue', v.charged.length + ' / ' + v.total);
    var meter = $('countFill');
    if (meter) meter.style.width = (v.charged.length / v.total * 100) + '%';

    // Runner-up or tied verdicts
    var names = v.kind === 'hung' ? v.tied : v.second ? [v.second] : [];
    show('pairSection', typed);
    show('pairLabel', names.length > 0);
    show('pairNames', names.length > 0);
    setText('pairLabel', t(v.kind === 'hung' ? 'reading.tied' : 'reading.second'));
    setText('pairNames', names.map(function(n) { return ARCHETYPES[n].emoji + ' ' + t('archetypes.' + n + '.title'); }).join('  '));
    setText('pairText', typed ? pairText() : '');
    var mode = v.mode && v.mode !== 'many' ? t('reading.' + v.mode) : '';
    setText('pairMode', mode);
    show('pairMode', !!mode);

    // Evidence, then the answer that does not fit, then the rest
    show('evidenceSection', v.charged.length > 0);
    fill('evidenceList', v.exhibits, true);
    show('restEvidence', v.rest.length > 0);
    fill('restEvidenceList', v.rest, true);
    show('oddSection', typed && v.mode !== 'many');
    fill('oddList', v.odd ? [v.odd] : [], true);
    show('oddNote', !!v.odd);
    show('oddNone', !v.odd);
    setText('oddNone', t('reading.oddNone'));

    // Who was on the other end
    show('whereSection', typed);
    var rows = $('whereRows');
    if (rows) {
      rows.textContent = '';
      ['love', 'friends', 'others'].forEach(function(g) {
        rows.appendChild(countRow(t('reading.' + g), v.groups[g].hit, v.groups[g].all));
      });
    }
    setText('whereText', v.where ? t('reading.' + v.where) : '');

    // Answers in the person's favour
    fill('cleanList', v.cleanTop, false);
    show('cleanNone', v.clean.length === 0);
    setText('cleanNone', t('reading.cleanNone'));
    show('restClean', v.cleanRest.length > 0);
    fill('restCleanList', v.cleanRest, false);

    setText('orderText', t('orders.' + v.order));

    show('habitSection', v.habits.length > 0);
    var bars = $('habitRows');
    if (bars) {
      bars.textContent = '';
      v.habits.forEach(function(h) { bars.appendChild(countRow(t('dimensions.' + h.dim), h.count, v.charged.length)); });
    }
  }

  function clearVerdict() {
    ['resultStamp', 'resultEmoji', 'resultTitle', 'resultDesc', 'countValue', 'pairNames', 'pairText', 'pairMode', 'oddNone', 'whereText',
      'orderText', 'evidenceList', 'restEvidenceList', 'oddList', 'whereRows', 'cleanList', 'restCleanList', 'habitRows'].forEach(function(id) { setText(id, ''); });
    document.querySelectorAll('#answerReading details').forEach(function(d) { d.open = false; });
  }

  function showVerdictScreen() {
    verdict = ToxicVerdict.judge(choices);
    renderVerdict();
    hideScreen('quiz-screen');
    document.body.classList.remove('playing');
    showScreen('result-screen');
    renderCuratedResources();
    preserveLanguageLinks();

    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Neither the answers nor the verdict go to analytics.
    if (typeof gtag !== 'undefined') {
      gtag('event', 'test_complete', {
        event_category: 'toxic_trait_tribunal',
        app_name: 'toxic-trait'
      });
    }
  }

  // ============================================================
  // SHARE
  // ============================================================
  function getActiveLang() {
    var inst = getI18n();
    return (inst && inst.currentLang) || (new URLSearchParams(window.location.search).get('lang')) || 'ko';
  }

  function getShareUrl() {
    return 'https://dopabrain.com/toxic-trait/?lang=' + encodeURIComponent(getActiveLang()) + '&utm_source=share';
  }

  function renderCuratedResources() {
    var list = $('curated-resources-list');
    if (!list) return;
    var lang = getActiveLang();
    var domains = {
      ko: 'https://www.amazon.com/dp/{asin}?tag=dopabrain-20',
      en: 'https://www.amazon.com/dp/{asin}?tag=dopabrain-20',
      ja: 'https://www.amazon.co.jp/dp/{asin}?tag=dopabrain-20',
      zh: 'https://www.amazon.com/dp/{asin}?tag=dopabrain-20',
      es: 'https://www.amazon.es/dp/{asin}?tag=dopabrain-20',
      pt: 'https://www.amazon.com.br/dp/{asin}?tag=dopabrain-20',
      hi: 'https://www.amazon.in/dp/{asin}?tag=dopabrain-20',
      ru: 'https://www.amazon.com/dp/{asin}?tag=dopabrain-20',
      id: 'https://www.amazon.sg/dp/{asin}?tag=dopabrain-20',
      tr: 'https://www.amazon.com.tr/dp/{asin}?tag=dopabrain-20',
      de: 'https://www.amazon.de/dp/{asin}?tag=dopabrain-20',
      fr: 'https://www.amazon.fr/dp/{asin}?tag=dopabrain-20'
    };
    var tr = function(k, fb) {
      var v = t(k);
      return (v && v !== k) ? v : fb;
    };
    var books = [
      {
        key: 'crucialConversations',
        asin: '1260474186',
        icon: '💬',
        title: tr('curated.crucialConversations.title', 'Crucial Conversations'),
        author: tr('curated.crucialConversations.author', 'Joseph Grenny, Kerry Patterson, et al.'),
        why: tr('curated.crucialConversations.why', 'Practical framework to replace defensiveness, silent treatment, and guilt-tripping with clear dialogue.')
      },
      {
        key: 'attached',
        asin: '1585429139',
        icon: '🔗',
        title: tr('curated.attached.title', 'Attached'),
        author: tr('curated.attached.author', 'Amir Levine & Rachel Heller'),
        why: tr('curated.attached.why', 'Explains why protest behaviors, hypervigilance, and distancing surface in modern texting and love.')
      }
    ];

    list.innerHTML = '';
    books.forEach(function(book) {
      var href = (domains[lang] || domains.en).replace('{asin}', book.asin);
      var item = document.createElement('a');
      item.className = 'curated-item';
      item.href = href;
      item.target = '_blank';
      item.rel = 'noopener noreferrer sponsored';

      var iconSpan = document.createElement('span');
      iconSpan.className = 'curated-icon';
      iconSpan.textContent = book.icon;

      var copyDiv = document.createElement('div');
      copyDiv.className = 'curated-copy';

      var titleDiv = document.createElement('div');
      titleDiv.className = 'curated-item-title';
      titleDiv.textContent = book.title;

      var authorDiv = document.createElement('div');
      authorDiv.className = 'curated-item-author';
      authorDiv.textContent = book.author;

      var whyDiv = document.createElement('div');
      whyDiv.className = 'curated-item-why';
      whyDiv.textContent = book.why;

      copyDiv.appendChild(titleDiv);
      copyDiv.appendChild(authorDiv);
      copyDiv.appendChild(whyDiv);

      var arrowSpan = document.createElement('span');
      arrowSpan.className = 'curated-arrow';
      arrowSpan.textContent = '→';

      item.appendChild(iconSpan);
      item.appendChild(copyDiv);
      item.appendChild(arrowSpan);

      item.addEventListener('click', function() {
        if (typeof gtag !== 'undefined') {
          gtag('event', 'curated_resource_click', {
            app_name: 'toxic-trait',
            resource_key: book.key,
            content_locale: lang,
            cta_surface: 'curated_resources'
          });
          gtag('event', 'content_cta_click', {
            cta_type: 'curated_book',
            destination: href,
            source: 'toxic_trait'
          });
        }
      });
      list.appendChild(item);
    });
  }

  // Splits at spaces, or between characters where a line has none (Chinese, Japanese).
  function wrapLines(ctx, text, maxWidth) {
    var lines = [];
    var line = '';
    text.split(/(\s+)/).forEach(function(part) {
      var pieces = ctx.measureText(part).width > maxWidth || /[\u3040-\u30ff\u4e00-\u9fff]/.test(part) ? Array.from(part) : [part];
      pieces.forEach(function(piece) {
        var noStart = /^[\u3001\u3002\uff0c\uff01\uff1f\uff1a\uff1b\u300d\u300f\u201d\u2019\u30fc\u3063\u3083\u3085\u3087\u30c3\u30e3\u30e5\u30e7)]$/.test(piece);
        if (line.trim() && !noStart && ctx.measureText(line + piece).width > maxWidth) {
          lines.push(line.trim());
          line = '';
        }
        line += piece;
      });
    });
    if (line.trim()) lines.push(line.trim());
    return lines;
  }

  function drawStoryCard() {
    var top = headline();
    var canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    var ctx = canvas.getContext('2d');
    var family = ' -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans KR", "Noto Sans Devanagari", sans-serif';

    var grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#0f0a1e');
    grad.addColorStop(0.55, '#1e1035');
    grad.addColorStop(1, '#2b0d26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.textAlign = 'center';

    var y = 0;
    function block(text, font, color, lineHeight, gap) {
      if (!text) return;
      ctx.font = font + family;
      ctx.fillStyle = color;
      wrapLines(ctx, text, 860).forEach(function(line) {
        y += lineHeight;
        ctx.fillText(line, 540, y);
      });
      y += gap;
    }

    y = 170;
    block(t('app.title'), 'bold 42px', '#c084fc', 54, 210);
    ctx.font = '190px sans-serif';
    ctx.fillText(top.emoji, 540, y + 40);
    y += 110;
    block(top.stamp, 'bold 40px', '#fb7185', 54, 14);
    block(top.title, 'bold 72px', '#ffffff', 88, 40);
    block(top.desc, '600 42px', '#e2e8f0', 62, 70);
    block(t('reading.count') + '  ' + verdict.charged.length + ' / ' + verdict.total, 'bold 42px', '#c084fc', 58, 46);
    block(pairText(), '600 42px', '#e2e8f0', 62, 0);
    canvas.dataset.bottom = String(y);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 30px' + family;
    ctx.fillText('dopabrain.com/toxic-trait', 540, 1790);
    return canvas;
  }

  function generateStoryCard() {
    if (!verdict) return;
    try {
      SaveShare.download(SaveShare.png(drawStoryCard()), 'toxic-trait.png');
    } catch (e) {}

    if (typeof gtag !== 'undefined') {
      gtag('event', 'save_image', {
        event_category: 'toxic_trait_tribunal',
        app_name: 'toxic-trait',
        save_surface: 'result_story_1080x1920'
      });
    }
  }

  function initShare() {
    var saveBtn = $('saveCardBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', generateStoryCard);
    }

    var twitterBtn = $('shareTwitterBtn');
    if (twitterBtn) {
      twitterBtn.addEventListener('click', function() {
        if (!verdict) return;
        var top = headline();
        var text = verdict.primary ? fmt(t('share.text'), { trait: top.title, emoji: top.emoji }) : t('share.' + verdict.kind);

        var url = encodeURIComponent(getShareUrl());
        var tweetText = encodeURIComponent(text);
        window.open('https://twitter.com/intent/tweet?url=' + url + '&text=' + tweetText, '_blank', 'noopener');
        if (typeof gtag !== 'undefined') {
          gtag('event', 'share', {
            event_category: 'toxic_trait_tribunal',
            method: 'twitter',
            content_type: 'tribunal_verdict'
          });
        }
      });
    }

    var copyBtn = $('shareCopyBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function() {
        var url = getShareUrl();
        // A phone opens its own list of apps to send to; elsewhere the address is copied.
        if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: document.title, url: url }).catch(function() {});
        else SaveShare.copy(url).then(function(ok) { if (ok) showCopiedMsg(); });
        if (typeof gtag !== 'undefined') {
          gtag('event', 'share', {
            event_category: 'toxic_trait_tribunal',
            method: 'copy',
            content_type: 'tribunal_verdict'
          });
        }
      });
    }
  }

  function showCopiedMsg() {
    var msg = $('copiedMsg');
    if (msg) {
      msg.classList.add('show');
      setTimeout(function() { msg.classList.remove('show'); }, 2000);
    }
  }

  // ============================================================
  // RETAKE
  // ============================================================
  function initRetake() {
    var btn = $('retakeBtn');
    if (btn) {
      btn.addEventListener('click', function() {
        resetState();
        hideScreen('result-screen');
        showScreen('start-screen');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  // ============================================================
  // APP LOADER
  // ============================================================
  function hideLoader() {
    var loader = $('app-loader');
    if (loader) {
      loader.style.opacity = '0';
      setTimeout(function() { loader.remove(); }, 400);
    }
  }

  // ============================================================
  // INIT
  // ============================================================
  
  // ============================================================
  // PRESERVE LANGUAGE LINKS & TELEMETRY
  // ============================================================
  function preserveLanguageLinks() {
    var inst = getI18n();
    var currentLang = (inst && inst.currentLang) || (new URLSearchParams(window.location.search).get('lang')) || 'ko';
    var links = document.querySelectorAll('.related-card, footer a');
    links.forEach(function(link) {
      var href = link.getAttribute('href');
      if (!href || href.startsWith('http') || href.startsWith('#')) return;
      try {
        var url = new URL(href, window.location.origin);
        url.searchParams.set('lang', currentLang);
        url.searchParams.set('source', 'toxic_trait_result');
        link.setAttribute('href', url.pathname + url.search);
      } catch(e) {}

      if (!link.dataset.trackedCta) {
        link.dataset.trackedCta = 'true';
        link.addEventListener('click', function() {
          if (typeof gtag !== 'undefined') {
            gtag('event', 'content_cta_click', {
              cta_surface: 'toxic_trait_related',
              destination: link.getAttribute('href'),
              source: 'toxic_trait_result',
              lang: currentLang
            });
          }
        });
      }
    });
  }

  function init() {
    initTheme();
    initLangSelector();
    initStart();
    initShare();
    initRetake();
    preserveLanguageLinks();

    var inst = getI18n();
    if (inst && typeof inst.loadTranslations === 'function') {
      var lang = inst.currentLang || 'en';
      document.documentElement.lang = lang;
      inst.loadTranslations(lang).then(function() {
        inst.updateUI();
        preserveLanguageLinks();
        var langLabel = $('currentLang');
        var langNames = {
          ko: '\uD55C\uAD6D\uC5B4', en: 'English', ja: '\u65E5\u672C\u8A9E', zh: '\u4E2D\u6587',
          es: 'Espa\u00F1ol', pt: 'Portugu\u00EAs', de: 'Deutsch', fr: 'Fran\u00E7ais',
          hi: '\u0939\u093F\u0928\u094D\u0926\u0940', ru: '\u0420\u0443\u0441\u0441\u043A\u0438\u0439',
          id: 'Indonesia', tr: 'T\u00FCrk\u00E7e'
        };
        if (langLabel && langNames[lang]) langLabel.textContent = langNames[lang];
        hideLoader();
      }).catch(function() {
        hideLoader();
      });
    } else {
      hideLoader();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

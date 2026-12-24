/* Reads the 12 answers and decides the verdict. No DOM, no randomness, no storage. */
(function(root) {
  'use strict';

  var ARCHETYPES = {
    puppeteer:    { emoji: '\uD83C\uDFAD', dims: ['manipulation', 'deflection'] },
    ghost:        { emoji: '\uD83D\uDC7B', dims: ['avoidance', 'passive_aggression'] },
    victim:       { emoji: '\uD83D\uDE22', dims: ['deflection', 'volatility'] },
    prosecutor:   { emoji: '\u2696\uFE0F', dims: ['passive_aggression', 'projection'] },
    spy:          { emoji: '\uD83D\uDD75\uFE0F', dims: ['surveillance', 'jealousy'] },
    saboteur:     { emoji: '\uD83D\uDCA3', dims: ['avoidance', 'volatility'] },
    mirror:       { emoji: '\uD83E\uDE9E', dims: ['projection', 'manipulation'] },
    thermometer:  { emoji: '\uD83C\uDF21\uFE0F', dims: ['volatility', 'jealousy'] }
  };
  var TYPES = Object.keys(ARCHETYPES);

  // dims {} means the answer is not evidence. group: who was on the other end.
  var SCENARIOS = [
    { id: 'msg1', group: 'friends', avatar: '\uD83D\uDE4D', options: [
      { dims: {} },
      { dims: { manipulation: 2, passive_aggression: 1 } },
      { dims: { avoidance: 2, passive_aggression: 1 } }
    ] },
    { id: 'msg2', group: 'love', avatar: '\uD83D\uDC91', options: [
      { dims: {} },
      { dims: { deflection: 2, volatility: 1 } },
      { dims: { projection: 2, surveillance: 1 } }
    ] },
    { id: 'msg3', group: 'others', avatar: '\uD83D\uDCBC', options: [
      { dims: {} }, // saying plainly that it was your idea
      { dims: { passive_aggression: 2, manipulation: 1 } },
      { dims: { passive_aggression: 2, deflection: 1 } }
    ] },
    { id: 'msg4', group: 'love', avatar: '\uD83D\uDC94', options: [
      { dims: {} }, // not answering an ex is a clear answer
      { dims: { manipulation: 2, volatility: 1 } },
      { dims: { surveillance: 1, projection: 1 } }
    ] },
    { id: 'msg5', group: 'friends', avatar: '\uD83C\uDF89', options: [
      { dims: {} },
      { dims: { jealousy: 2, projection: 1 } },
      { dims: { passive_aggression: 1, jealousy: 1 } }
    ] },
    { id: 'msg6', group: 'love', avatar: '\uD83D\uDCF1', options: [
      { dims: {} },
      { dims: { surveillance: 2, volatility: 1 } },
      { dims: { volatility: 2, surveillance: 1 } }
    ] },
    { id: 'msg7', group: 'friends', avatar: '\uD83D\uDCAC', options: [
      { dims: {} },
      { dims: { manipulation: 2, passive_aggression: 1 } },
      { dims: { deflection: 2, manipulation: 1 } }
    ] },
    { id: 'msg8', group: 'love', avatar: '\uD83D\uDE28', options: [
      { dims: {} },
      { dims: { volatility: 2, avoidance: 1 } },
      { dims: { avoidance: 2, deflection: 1 } }
    ] },
    { id: 'social1', social: true, group: 'love', avatar: '\uD83C\uDFD6\uFE0F', options: [
      { emoji: '\uD83D\uDE0D', dims: {} },
      { emoji: '\uD83D\uDE24', dims: { jealousy: 2, volatility: 1 } },
      { emoji: '\uD83D\uDE44', dims: { passive_aggression: 2 } },
      { emoji: '\uD83D\uDC80', dims: { projection: 1, avoidance: 1 } }
    ] },
    { id: 'social2', social: true, group: 'others', avatar: '\uD83D\uDCAA', options: [
      { emoji: '\uD83D\uDE0D', dims: {} },
      { emoji: '\uD83D\uDE24', dims: { jealousy: 2, volatility: 1 } },
      { emoji: '\uD83D\uDE44', dims: { passive_aggression: 1, projection: 1 } },
      { emoji: '\uD83D\uDC80', dims: { manipulation: 1, deflection: 1 } }
    ] },
    { id: 'social3', social: true, group: 'friends', avatar: '\uD83D\uDE36', options: [
      { emoji: '\uD83D\uDE0D', dims: { manipulation: 1 } },
      { emoji: '\uD83D\uDE24', dims: { volatility: 2, projection: 1 } },
      { emoji: '\uD83D\uDE44', dims: {} },
      { emoji: '\uD83D\uDC80', dims: { passive_aggression: 1, surveillance: 1 } }
    ] },
    { id: 'social4', social: true, group: 'friends', avatar: '\uD83D\uDC6B', options: [
      { emoji: '\uD83D\uDE0D', dims: {} },
      { emoji: '\uD83D\uDE24', dims: { jealousy: 2, surveillance: 1 } },
      { emoji: '\uD83D\uDE44', dims: { passive_aggression: 1, deflection: 1 } },
      { emoji: '\uD83D\uDC80', dims: { avoidance: 1, volatility: 1 } }
    ] }
  ];

  var MIN_EVIDENCE = 3; // fewer admitted answers than this do not get a type
  var CLOSE_GAP = 1;    // a single answer can turn this around
  var CLEAR_GAP = 4;    // more than one answer can move

  function weight(answer, type) {
    return ARCHETYPES[type].dims.reduce(function(sum, d) { return sum + (answer.dims[d] || 0); }, 0);
  }

  function total(answer) {
    return Object.keys(answer.dims).reduce(function(sum, d) { return sum + answer.dims[d]; }, 0);
  }

  function rank(charged) {
    return TYPES.map(function(type) {
      return {
        type: type,
        score: charged.reduce(function(sum, a) { return sum + weight(a, type); }, 0),
        support: charged.filter(function(a) { return weight(a, type) > 0; }).length
      };
    }).sort(function(a, b) { return b.score - a.score || b.support - a.support; });
  }

  function same(a, b) { return a.score === b.score && a.support === b.support; }

  // The runner-up. A tie is broken by the answers the main verdict leaves unexplained; otherwise nobody is named.
  function runnerUp(ranking, primary, charged) {
    var rivals = ranking.slice(1).filter(function(r) { return same(r, ranking[1]); });
    var left = function(r) {
      return charged.filter(function(a) { return !weight(a, primary) && weight(a, r.type) > 0; }).length;
    };
    var best = Math.max.apply(null, rivals.map(left));
    var winners = rivals.filter(function(r) { return left(r) === best; });
    return winners.length === 1 ? winners[0].type : null;
  }

  // Up to three answers behind the verdict; tied verdicts take turns.
  function pickExhibits(charged, types) {
    var picked = [];
    for (var turn = 0; picked.length < 3 && turn < 3 * types.length; turn++) {
      var type = types[turn % types.length];
      var next = charged.filter(function(a) { return picked.indexOf(a) < 0 && weight(a, type) > 0; })
        .sort(function(a, b) { return weight(b, type) - weight(a, type) || total(a) - total(b) || a.index - b.index; })[0];
      if (next) picked.push(next);
    }
    return picked.sort(function(a, b) { return a.index - b.index; });
  }

  function judge(choices) {
    var answers = SCENARIOS.map(function(s, i) {
      return { index: i, id: s.id, group: s.group, social: !!s.social, option: choices[i], dims: s.options[choices[i]].dims };
    });
    var charged = answers.filter(function(a) { return Object.keys(a.dims).length > 0; });
    var clean = answers.filter(function(a) { return charged.indexOf(a) < 0; });
    var result = {
      kind: 'acquitted', total: answers.length, charged: charged, clean: clean,
      primary: null, tied: [], second: null, mode: null, exhibits: [], odd: null, rest: [],
      groups: {}, where: null, habits: [], order: 'acquitted'
    };

    ['love', 'friends', 'others'].forEach(function(g) {
      var inGroup = function(a) { return a.group === g; };
      result.groups[g] = { hit: charged.filter(inGroup).length, all: answers.filter(inGroup).length };
    });

    if (charged.length) {
      var habits = {};
      charged.forEach(function(a) {
        Object.keys(a.dims).forEach(function(d) {
          habits[d] = habits[d] || { dim: d, count: 0, points: 0, first: a.index };
          habits[d].count += 1;
          habits[d].points += a.dims[d];
        });
      });
      result.habits = Object.keys(habits).map(function(d) { return habits[d]; }).sort(function(a, b) {
        return b.count - a.count || b.points - a.points || a.first - b.first;
      });
      result.order = result.habits[0].dim;
    }

    if (charged.length && charged.length < MIN_EVIDENCE) {
      result.kind = 'insufficient';
      result.exhibits = charged;
    } else if (charged.length) {
      var ranking = rank(charged);
      var top = ranking.filter(function(r) { return same(r, ranking[0]); }).map(function(r) { return r.type; });
      if (top.length > 1) {
        result.kind = 'hung';
        result.tied = top;
        result.mode = top.length === 2 ? 'tie' : 'many';
      } else {
        result.kind = 'guilty';
        result.primary = top[0];
        result.second = runnerUp(ranking, top[0], charged);
        var lead = ranking[0].score - ranking[1].score;
        result.mode = lead <= CLOSE_GAP ? 'close' : lead >= CLEAR_GAP ? 'clear' : null;
      }
      result.exhibits = pickExhibits(charged, top);
      result.odd = charged.filter(function(a) {
        return top.every(function(type) { return !weight(a, type); });
      }).sort(function(a, b) { return total(b) - total(a) || a.index - b.index; })[0] || null;
      var gap = result.groups.love.hit - result.groups.friends.hit;
      result.where = gap >= 2 ? 'whereLove' : gap <= -2 ? 'whereFriends' : 'whereEven';
    }
    result.rest = charged.filter(function(a) { return result.exhibits.indexOf(a) < 0 && a !== result.odd; });

    // Favourable answers given to the same kind of person as the evidence come first.
    var focus = ['love', 'friends', 'others'].sort(function(a, b) { return result.groups[b].hit - result.groups[a].hit; });
    var ordered = clean.slice().sort(function(a, b) {
      return focus.indexOf(a.group) - focus.indexOf(b.group) || a.index - b.index;
    });
    if (!charged.length) {
      var firsts = focus.map(function(g) { return clean.filter(function(a) { return a.group === g; })[0]; });
      ordered = firsts.concat(clean.filter(function(a) { return firsts.indexOf(a) < 0; }));
    }
    result.cleanTop = ordered.slice(0, charged.length ? 2 : 3);
    result.cleanRest = ordered.slice(result.cleanTop.length);
    return result;
  }

  function pairKey(a, b) {
    return TYPES.indexOf(a) < TYPES.indexOf(b) ? a + '_' + b : b + '_' + a;
  }

  var api = { ARCHETYPES: ARCHETYPES, TYPES: TYPES, SCENARIOS: SCENARIOS, judge: judge, pairKey: pairKey };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ToxicVerdict = api;
})(typeof window !== 'undefined' ? window : this);

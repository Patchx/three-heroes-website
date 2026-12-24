/* Public-information opponent; browser adaptation of V4 board-aware placement and selective retreat. */
(function (global) {
    'use strict';
    const ENGINE = global.TH, CARD_DATA = ENGINE.C;
    const live = ENGINE.live, get = ENGINE.get, stat = ENGINE.stats, gear = ENGINE.gear, slots = ENGINE.slots, ready = ENGINE.ready;
    const sum = values => values.reduce((total, entry) => total + entry, 0), max = action => Math.max(0, ...action);
    const G = {
        Shield: 3.8, Core: 3.5, Battery: 3.4, Axe: 3.1, Lance: 3.4, Sword: 3.2, Knife: 2.7, Locket: 2.0, Vision: 2.3
    };
    const knownGear = gear_card => gear_card.hidden && gear_card.k === null ? 2.1 : G[gear_card.k] || 2;
    const attackEvent = game_state => [...game_state.stack].reverse().find(e => e.kind === 'attack' && !e.canceled);
    function threat(game_state, player_index) {
        return max(slots(game_state, player_index).map(slot_index => stat(get(game_state, player_index, slot_index))[0]));
    }
    function cardValue(game_state, player_index, card_key) {
        let player = game_state.p[player_index], living_heroes = slots(game_state, player_index).map(slot_index => get(game_state, player_index, slot_index)), opponent = game_state.p[1 - player_index], open = living_heroes.some(entry => !entry.w || entry.w.tap), duplicate = player.hand.filter(entry => entry === card_key).length > 1;
        if (card_key === 'Yue')
            return 5 + 2 * living_heroes.some(entry => entry.lp.length === 1);
        if (CARD_DATA[card_key].type === 'weapon') {
            if (card_key === 'Locket')
                return 1.2 + 3.8 * living_heroes.some(entry => entry.lp.length < 3 && (!entry.w || entry.w.tap)) + 3 * slots(game_state, player_index, entry => entry && !live(entry)).length;
            return (G[card_key] || 2) + 1.3 * open - .4 * duplicate;
        }
        if (CARD_DATA[card_key].type === 'equipment')
            return (G[card_key] || 2) + .5 * living_heroes.some(entry => entry.e.length < 2) - .5 * duplicate;
        if (ENGINE.has(game_state, player_index, card_key))
            return .9 + (!duplicate ? .3 : 0);
        let card_score = {
            Yosele: 3.7, Chiharu: 1.5, Afreet: 4.4, Drake: 3.0, Raine: 1.7, Joggur: 3.0, Aetrus: 4.1, Vassago: 2.8
        }[card_key] || 2;
        if (card_key === 'Chiharu')
            card_score += Math.min(1.7, opponent.grave.filter(entry => CARD_DATA[entry]?.type === 'hero').length * .3);
        if (card_key === 'Raine')
            card_score += Math.min(2, player.grave.filter(entry => CARD_DATA[entry]?.type === 'weapon').length * .5);
        return card_score - .5 * duplicate;
    }
    function hitPotential(game_state, player_index, hero_card, defender) {
        let [attack_value] = stat(hero_card), [, defense_value] = stat(defender);
        return attack_value > defense_value ? 1 : attack_value + 2 > defense_value && (ready(game_state, player_index, 'Drake') !== undefined) ? .45 : 0;
    }
    function reach(game_state, player_index) {
        let attackers = slots(game_state, player_index).map(slot_index => get(game_state, player_index, slot_index)), defenders = ENGINE.targets(game_state, player_index).map(slot_index => get(game_state, 1 - player_index, slot_index));
        return max(defenders.map(target_hero => sum(attackers.filter(hero_card => hero_card.w).map(hero_card => hitPotential(game_state, player_index, hero_card, target_hero))) + max(attackers.map(hero_card => hitPotential(game_state, player_index, hero_card, target_hero)))));
    }
    function slotValue(game_state, player_index, hero_card) {
        let [attack_value, defense_value] = stat(hero_card), lp = hero_card.lp.length, player = game_state.p[player_index], enemy_heroes = slots(game_state, 1 - player_index).map(slot_index => get(game_state, 1 - player_index, slot_index)), own_slots = slots(game_state, player_index).map(slot_index => get(game_state, player_index, slot_index)), minimum_enemy_defense = Math.min(...(ENGINE.targets(game_state, player_index).map(slot_index => stat(get(game_state, 1 - player_index, slot_index))[1])), 99), enemyAtk = threat(game_state, 1 - player_index), slot_score = .48 * attack_value + .46 * defense_value + 1.5 * (attack_value > minimum_enemy_defense) + .65 * (defense_value >= enemyAtk) + .8 * !!hero_card.w * (attack_value > minimum_enemy_defense);
        switch (hero_card.n) {
            case 'Yosele':
                slot_score += .68 * sum(own_slots.filter(entry => entry !== hero_card).map(entry => Math.max(0, defense_value - stat(entry)[1]))) + 1.2 * (lp === 1 && player.deck.length > 0);
                break;
            case 'Chiharu':
                slot_score += .55 + 1.05 * own_slots.filter(entry => entry.lp.length < 3).length + .6 * own_slots.some(entry => entry.lp.length === 1) + .3 * (player.hand.length > 1);
                break;
            case 'Afreet':
                slot_score -= lp === 1 ? (hero_card.w || hero_card.e.length ? 0.7 : 1.8) : lp === 2 ? .35 : .1;
                slot_score += .4 * !!hero_card.w;
                break;
            case 'Joggur':
                slot_score += .8 * Math.min(3, sum(enemy_heroes.map(entry => ENGINE.activeGear(entry).length))) + .6 * !!hero_card.w;
                break;
            case 'Raine':
                slot_score += 1.4 + Math.min(1.8, reach(game_state, player_index) + reach(game_state, 1 - player_index)) * .6;
                break;
            case 'Aetrus':
                slot_score += .5 + .7 * own_slots.filter(entry => enemyAtk > stat(entry)[1] && enemyAtk <= stat(entry)[1] + 2).length;
                break;
            case 'Drake':
                slot_score += .45 + .9 * own_slots.filter(entry => stat(entry)[0] <= minimum_enemy_defense && stat(entry)[0] + 2 > minimum_enemy_defense).length;
                break;
            case 'Vassago':
                slot_score += .45 * Math.min(4, new Set(player.grave.filter(entry => CARD_DATA[entry]?.type === 'hero' && !ENGINE.has(game_state, player_index, entry))).size) + .25 * (player.hand.length > 1);
                break;
        }
        return slot_score;
    }
    function pendingDamage(game_state, player_index, slot_index) {
        let e = attackEvent(game_state);
        if (!e || e.i === player_index || e.t !== slot_index)
            return false;
        let entry_list = get(game_state, e.i, e.j), hero_card = get(game_state, player_index, slot_index);
        return live(entry_list) && live(hero_card) && !entry_list.stopped && !hero_card.protect && e.g === undefined && stat(entry_list)[0] + (e.drake ? 2 : 0) > stat(hero_card)[1] + (e.aetrus ? 2 : 0);
    }
    // Value a temporary attack boost only when it can help deal combat damage.
    function attackBuffValue(game_state, target, target_slot) {
        const attacker = get(game_state, target, target_slot);
        if (!live(attacker) || attacker.stopped || game_state.turn !== target)
            return 0;
        const pending = attackEvent(game_state);
        const valueAgainst = (defender, at, df) => {
            if (!live(defender) || defender.protect || at > df || at + 2 <= df)
                return 0;
            return 5.5 + 5 * (defender.lp.length === 1) + 2 * (attacker.n === 'Afreet' && !attacker.afreetHit);
        };
        if (pending && pending.i === target && pending.j === target_slot && pending.g === undefined) {
            const defender = get(game_state, 1 - target, pending.t);
            return valueAgainst(defender, stat(attacker)[0] + (pending.drake ? 2 : 0), stat(defender)[1] + (pending.aetrus ? 2 : 0));
        }
        if (attacker.tap || game_state.endRequested || game_state.turnNo <= 1)
            return 0;
        return max(ENGINE.targets(game_state, target).map(slot => {
            const defender = get(game_state, 1 - target, slot);
            return valueAgainst(defender, stat(attacker)[0], stat(defender)[1]);
        }));
    }
    function eventThreat(game_state, player_index) {
        let pending_event = game_state.stack.at(-1);
        if (!pending_event || pending_event.i === player_index || pending_event.canceled)
            return 0;
        if (pending_event.kind === 'attack')
            return pendingDamage(game_state, player_index, pending_event.t) ? (get(game_state, player_index, pending_event.t).lp.length === 1 ? 9 : 4) : 0;
        let spell_target = pending_event.target, hero_card = spell_target.j === undefined ? null : get(game_state, spell_target.t, spell_target.j);
        switch (pending_event.k) {
            case 'Afreet': return spell_target.t === player_index && live(hero_card) && !hero_card.protect ? (hero_card.lp.length === 1 ? 12 : 5) : 0;
            case 'Yosele': return spell_target.t !== player_index ? 3.2 : 0;
            case 'Joggur': return spell_target.t !== player_index ? attackBuffValue(game_state, spell_target.t, spell_target.j) : 0;
            case 'Vassago': return spell_target.t === player_index ? attackEvent(game_state) ? 5 : 2 : 0;
            case 'Drake': return spell_target.t === player_index ? 4 : 0;
            case 'Aetrus': {
                let candidate = game_state.stack.find(candidate => candidate.id === spell_target.event);
                return candidate?.i === player_index ? 5 : 0;
            }
            case 'Yue': return 6;
            case 'Chiharu': return game_state.p[player_index].grave.filter(card_key => CARD_DATA[card_key]?.type === 'hero').length * (ENGINE.has(game_state, player_index, 'Vassago') ? .9 : .3);
            case 'Raine': return 2.1;
        }
        return 0;
    }
    function spellScore(game_state, player_index, card_key, spell_target) {
        let hero_card = spell_target.j === undefined ? null : get(game_state, spell_target.t, spell_target.j), mine = spell_target.t === player_index, pending_attack = attackEvent(game_state), player = game_state.p[player_index], opponent = game_state.p[1 - player_index];
        switch (card_key) {
            case 'Afreet':
                if (!live(hero_card) || hero_card.protect)
                    return -10;
                return (mine ? -10 : 1) * (mine ? 1 : 3.2 + 6 * (hero_card.lp.length === 1) + .5 * gear(hero_card).length + 1 * (hero_card.n === 'Yosele' || hero_card.n === 'Chiharu'));
            case 'Yosele':
                if (!mine || !live(hero_card) || hero_card.protect)
                    return -5;
                return pendingDamage(game_state, player_index, spell_target.j) ? (hero_card.lp.length === 1 ? 10 : 4.1) : game_state.stack.at(-1)?.k === 'Afreet' && !game_state.stack.at(-1).canceled && game_state.stack.at(-1).target.t === player_index && game_state.stack.at(-1).target.j === spell_target.j ? 9 : hero_card.lp.length === 1 && game_state.turn === player_index ? 1.3 : -.5;
            case 'Chiharu': return (player.deck.length ? 2.5 : 0) + (spell_target.graveOwner !== player_index ? (CARD_DATA[spell_target.card]?.type === 'hero' ? 1.2 : 0.5) + (spell_target.card === 'Aetrus' ? 1 : 0) : -.8);
            case 'Drake': {
                let gear_card = hero_card?.e.find(gear_card => gear_card.id === spell_target.g);
                return gear_card && !mine ? knownGear(gear_card) + .5 + (gear_card.k === 'Shield' && pending_attack ? 2 : 0) : -3;
            }
            case 'Raine': return cardValue(game_state, player_index, spell_target.take) - .3;
            case 'Aetrus': return eventThreat(game_state, player_index) + .5;
            case 'Joggur':
                if (!mine || !live(hero_card))
                    return -10;
                return attackBuffValue(game_state, player_index, spell_target.j) || -3;
            case 'Vassago':
                if (mine || !live(hero_card))
                    return -4;
                if (pending_attack) {
                    let at = stat(get(game_state, pending_attack.i, pending_attack.j))[0] + (pending_attack.drake ? 2 : 0), df = stat(get(game_state, 1 - pending_attack.i, pending_attack.t))[1] + (pending_attack.aetrus ? 2 : 0);
                    if (pending_attack.i !== player_index && pending_attack.j === spell_target.j && at > df && at - 1 <= df)
                        return get(game_state, player_index, pending_attack.t).lp.length === 1 ? 9 : 4.6;
                    if (pending_attack.i === player_index && pending_attack.t === spell_target.j && at === df)
                        return hero_card.lp.length === 1 ? 9 : 4.6;
                }
                return game_state.turn === player_index && slots(game_state, player_index).some(slot_index => stat(get(game_state, player_index, slot_index))[0] === stat(hero_card)[1]) ? 3.2 : -1;
            case 'Yue': return 8 + 1.2 * (6 - stat(hero_card)[0]) - sum(gear(hero_card).map(knownGear)) * .5 - (hero_card.n === 'Yosele' || hero_card.n === 'Chiharu' ? 2.5 : 0);
        }
        return -2;
    }
    function score(game_state, player_index, action, difficulty) {
        let player = game_state.p[player_index], hero_card = get(game_state, player_index, action.j), pending_attack = attackEvent(game_state), opponent_slots = 1 - player_index, hard = difficulty === 'hard';
        switch (action.type) {
            case 'pass':
            case 'end': return 0;
            case 'life': {
                let card_key = get(game_state, player_index, game_state.choice.j).lp[action.index];
                return card_key ? cardValue(game_state, player_index, card_key) : 2.8;
            }
            case 'visionLife': return !get(game_state, action.t, action.j).known?.[action.index] && action.t === player_index && game_state.p[player_index].hand.length >= 4 ? 1.2 : -1;
            case 'allow': return 0;
            case 'deny': return 5 + (game_state.choice?.i !== player_index ? 1 : -5);
            case 'knife': return 4 + 4 * (get(game_state, game_state.choice.attacker.i, game_state.choice.attacker.j).lp.length === 1);
            case 'discard':
            case 'fillLP': return 10 - cardValue(game_state, player_index, action.k);
            case 'fatigue': return 3 + get(game_state, player_index, action.j).lp.length - 2 * (get(game_state, player_index, action.j).lp.length === 1) - .3 * slotValue(game_state, player_index, get(game_state, player_index, action.j));
            case 'upkeepGear': {
                let gear_card = gear(get(game_state, player_index, game_state.choice.j)).find(entry => entry.id === action.g);
                return 4 - knownGear(gear_card) + 3 * (get(game_state, player_index, game_state.choice.j).lp.length === 1);
            }
            case 'upkeepLP': {
                let hero_card = get(game_state, player_index, game_state.choice.j);
                return hero_card.lp.length === 1 ? -6 : hero_card.lp.length === 2 ? 1 : 3;
            }
            case 'revive': return 10 + .7 * gear(hero_card).length + 1.5 * (hero_card.n === 'Yosele' || hero_card.n === 'Chiharu') - 1 * (hero_card.n === 'Afreet' && game_state.endRequested && !game_state.upkeepPaid);
            case 'fill': return 9 + action.n * 1.5 - .6 * cardValue(game_state, player_index, action.k);
            case 'drop': return -2;
            case 'swap': {
                let temp = { ...hero_card, n: action.k }, cost = cardValue(game_state, player_index, action.cost), delta = slotValue(game_state, player_index, temp) - slotValue(game_state, player_index, hero_card);
                if (hero_card.n === 'Afreet' && hero_card.lp.length === 1 && !gear(hero_card).length)
                    delta += 2.2;
                return delta - .7 * cost - 1.2 + (hard ? .3 : 0);
            }
            case 'equip': {
                let old = stat(hero_card), temp = ENGINE.copy(hero_card);
                let gear_card = {
                    id: -1, k: action.k, tap: false, hidden: false
                };
                if (CARD_DATA[action.k].type === 'weapon')
                    temp.w = gear_card;
                else
                    temp.e.push(gear_card);
                let next = stat(temp), mind = Math.min(...ENGINE.targets(game_state, player_index).map(slot_index => stat(get(game_state, opponent_slots, slot_index))[1]), 99);
                let val = 1.4 * (next[0] - old[0]) + 1.05 * (next[1] - old[1]) + 2 * (old[0] <= mind && next[0] > mind) + .9 * (old[1] < threat(game_state, opponent_slots) && next[1] >= threat(game_state, opponent_slots));
                if (CARD_DATA[action.k].type === 'weapon')
                    val += (!hero_card.w ? 2.8 : -1) + 1.2 * (hero_card.n === 'Joggur');
                if (action.k === 'Locket')
                    val += hero_card.lp.length < 3 && player.deck.length ? 4.4 + 1.8 * (hero_card.n === 'Afreet') + 1 * (hero_card.lp.length === 1) : -8;
                if (action.k === 'Shield')
                    val += hero_card.n === 'Yosele' ? 1.8 : 0;
                if (action.k === 'Battery')
                    val += 1.3;
                if (action.k === 'Core')
                    val += 1.8;
                if (action.k === 'Vision')
                    val += ['Air', 'Celestial', 'Shadow'].includes(CARD_DATA[hero_card.n].element) ? 2.2 : -1.5;
                val -= .8;
                if (action.hidden)
                    val += action.k === 'Shield' ? .55 : -.3;
                return val;
            }
            case 'attack': {
                let defender = get(game_state, opponent_slots, action.t), [at] = stat(hero_card), [, df] = stat(defender), dr = ready(game_state, player_index, 'Drake'), ae = ready(game_state, opponent_slots, 'Aetrus'), possible = at + (dr !== undefined && (action.weapon || dr !== action.j) ? 2 : 0) + (player.hand.includes('Vassago') && !ENGINE.has(game_state, player_index, 'Vassago') ? 1 : 0);
                let score = 0;
                if (action.g !== undefined) {
                    let gear_card = ENGINE.activeGear(defender).find(gear_card => gear_card.id === action.g);
                    score = knownGear(gear_card) + .7 * (gear_card?.k === 'Shield') + .35 * !!action.weapon;
                }
                else if (defender.protect)
                    score = 1.25 + (action.weapon ? 1.1 : -1);
                else if (at > df) {
                    score = 4.5 + 5.1 * (defender.lp.length === 1) + .55 * gear(defender).length + 1 * (defender.n === 'Yosele' || defender.n === 'Chiharu');
                    if (ae !== undefined && at <= df + 2)
                        score -= hard ? 2 : 1;
                    if (defender.e.some(gear_card => gear_card.hidden) && at <= df + 2)
                        score -= 1.2;
                }
                else if (possible > df) {
                    score = 1.8 + 4 * (defender.lp.length === 1) - 1.5 * (ae !== undefined && possible <= df + 2);
                }
                else
                    return -5;
                if (hero_card.n === 'Afreet' && !hero_card.afreetHit && action.g === undefined && !defender.protect)
                    score += 2.8 + (hero_card.lp.length === 1 ? 1.4 : 0);
                score += action.weapon ? 3.6 : 0;
                score -= !action.weapon && ['Yosele', 'Chiharu', 'Raine', 'Aetrus', 'Vassago', 'Drake'].includes(hero_card.n) ? 1.9 : 0;
                score -= !action.weapon && slots(game_state, player_index).some(slot_index => {
                    let entry = get(game_state, player_index, slot_index);
                    return !entry.tap && !entry.stopped && entry.w && !entry.w.tap;
                }) ? 2 : 0;
                return score;
            }
            case 'heal': {
                let defender = get(game_state, player_index, action.t), urgent = pendingDamage(game_state, player_index, action.t), lp = defender.lp.length, cost = action.cost ? cardValue(game_state, player_index, action.cost) : 0;
                let value = 3 + 2.5 * (lp === 1) + .55 * gear(defender).length + .6 * (defender.n === 'Yosele') + .6 * (defender.n === 'Afreet' && lp === 1) + 4 * (urgent && lp === 1) - .8 * (threat(game_state, opponent_slots) <= stat(defender)[1] && lp === 2);
                if (game_state.turn !== player_index && !urgent)
                    value -= 1.4;
                if (game_state.turn === player_index && hero_card.w && !hero_card.w.tap)
                    value -= 1.5;
                if (hero_card.n === 'Chiharu')
                    value -= .9 * cost + 1.4 + (player.hand.length === 1 ? .8 : 0);
                if (player.deck.length < 4)
                    value -= 1.5;
                return value;
            }
            case 'boost': {
                let e = game_state.stack.find(entry => entry.id === action.event), defender = get(game_state, opponent_slots, e.t), entry = get(game_state, player_index, e.j), at = stat(entry)[0], df = stat(defender)[1] + (e.aetrus ? 2 : 0);
                return e.g !== undefined || defender.protect ? -4 : at <= df && at + 2 > df ? 8 + 4 * (defender.lp.length === 1) + 2 * (entry.n === 'Afreet' && !entry.afreetHit) : at > df && at <= df + 2 && ready(game_state, opponent_slots, 'Aetrus') !== undefined ? 2.4 : -3;
            }
            case 'guard': {
                let e = game_state.stack.find(entry => entry.id === action.event), defender = get(game_state, player_index, e.t), entry = get(game_state, opponent_slots, e.j), at = stat(entry)[0] + (e.drake ? 2 : 0), df = stat(defender)[1];
                return e.g !== undefined || defender.protect ? -3 : at > df && at <= df + 2 ? 9 + 5 * (defender.lp.length === 1) : -4;
            }
            case 'reveal': {
                let gear_card = hero_card.e.find(entry => entry.id === action.g), temp = ENGINE.copy(hero_card);
                temp.e.find(entry => entry.id === action.g).hidden = false;
                let defense = stat(temp)[1] - stat(hero_card)[1], at = stat(temp)[0] - stat(hero_card)[0];
                if (pending_attack && pending_attack.i !== player_index && pending_attack.t === action.j && defense && pendingDamage(game_state, player_index, action.j) && stat(get(game_state, opponent_slots, pending_attack.j))[0] + (pending_attack.drake ? 2 : 0) <= stat(temp)[1] + (pending_attack.aetrus ? 2 : 0))
                    return 12;
                if (pending_attack && pending_attack.i === player_index && pending_attack.j === action.j && at && stat(hero_card)[0] + (pending_attack.drake ? 2 : 0) <= stat(get(game_state, opponent_slots, pending_attack.t))[1] + (pending_attack.aetrus ? 2 : 0) && stat(temp)[0] + (pending_attack.drake ? 2 : 0) > stat(get(game_state, opponent_slots, pending_attack.t))[1] + (pending_attack.aetrus ? 2 : 0))
                    return 10;
                return game_state.turn === player_index && action.k !== 'Shield' ? 1.6 + .4 * at : action.k === 'Battery' && pending_attack && pending_attack.i !== player_index ? 3.1 : -1;
            }
            case 'core': {
                if (action.t === player_index)
                    return -5;
                let gear_card = gear(get(game_state, action.t, action.z)).find(gear_card => gear_card.id === action.q);
                return knownGear(gear_card) - 2.4 + (gear_card.k === 'Shield' ? 1.6 : 0) + (pending_attack && pending_attack.i !== player_index && pending_attack.j === action.z ? 2 : 0) - (.9 * (CARD_DATA[hero_card.n].element === 'Fire' || CARD_DATA[hero_card.n].element === 'Earth'));
            }
            case 'battery': {
                let defender = get(game_state, opponent_slots, action.z);
                if (game_state.turn === player_index)
                    return -3;
                return pending_attack && pending_attack.i === opponent_slots && pending_attack.j === action.z && (pendingDamage(game_state, player_index, pending_attack.t) || pending_attack.g !== undefined) ? 7 + 5 * (get(game_state, player_index, pending_attack.t).lp.length === 1) : !pending_attack && defender.w && !defender.w.tap && stat(defender)[0] > Math.min(...slots(game_state, player_index).map(slot_index => stat(get(game_state, player_index, slot_index))[1]), 99) ? 1.6 : -2;
            }
            case 'spell':
            case 'copy': {
                let v = spellScore(game_state, player_index, action.k, action.target);
                if (action.type === 'copy')
                    v -= action.g ? 1.2 : .6 * cardValue(game_state, player_index, action.cost) + 1.2;
                else
                    v -= .9;
                if (action.k === 'Afreet' && action.target.t !== player_index && get(game_state, opponent_slots, action.target.j).lp.length === 1)
                    v += 2.2;
                return v;
            }
            default: return -10;
        }
    }
    function choose(view, legal, difficulty = 'hard', random = Math.random) {
        if (!legal.length)
            return null;
        let player_index = view.priority;
        if (legal.length === 1)
            return legal[0];
        if (difficulty === 'easy') {
            let simple = legal.filter(action => ['revive', 'equip', 'attack', 'heal', 'boost', 'guard', 'end', 'pass', 'upkeepGear', 'upkeepLP', 'life', 'deny', 'allow', 'discard', 'fill', 'fillLP', 'fatigue', 'knife', 'spell'].includes(action.type));
            if (simple.length)
                legal = simple;
        }
        let jitter = difficulty === 'hard' ? .12 : difficulty === 'normal' ? .9 : 3.1;
        let best = null, bestV = -Infinity;
        for (let entry_list of legal) {
            let v = score(view, player_index, entry_list, difficulty) + random() * jitter;
            if (v > bestV) {
                bestV = v;
                best = entry_list;
            }
        }
        return best;
    }
    global.TH_AI = { choose, score, cardValue };
})(globalThis);

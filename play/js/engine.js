/* Three Heroes — independent browser rules engine. All moves validated against legal actions. */
(function (global) {
    'use strict';
    const CARD_DATA = global.TH_CARDS, card_ids = Object.keys(CARD_DATA), normals = card_ids.filter(card_key => CARD_DATA[card_key].type === 'hero' && card_key !== 'Yue');
    const isHero = card_key => CARD_DATA[card_key]?.type === 'hero', isWeapon = card_key => CARD_DATA[card_key]?.type === 'weapon';
    const uniq = items => [...new Set(items)], remove = (cards, card_key) => {
        let card_position = cards.indexOf(card_key);
        if (card_position < 0)
            throw Error('Missing card ' + card_key);
        cards.splice(card_position, 1);
    };
    const copy = entry => JSON.parse(JSON.stringify(entry));
    function rand(game_state) {
        game_state.seed = (Math.imul(game_state.seed, 1664525) + 1013904223) >>> 0;
        return game_state.seed / 4294967296;
    }
    function shuffle(game_state, cards) {
        for (let shuffle_index = cards.length - 1; shuffle_index > 0; shuffle_index--) {
            let swap_index = Math.floor(rand(game_state) * (shuffle_index + 1));
            [cards[shuffle_index], cards[swap_index]] = [cards[swap_index], cards[shuffle_index]];
        }
        return cards;
    }
    const defaultDeck = () => Object.fromEntries(card_ids.map(card_key => [card_key, card_key === 'Yue' ? 1 : isHero(card_key) ? 2 : 3]));
    function deckError(counts, line) {
        let deck_total = 0;
        for (let card_key of card_ids) {
            let copies = counts[card_key] || 0;
            if (!Number.isInteger(copies) || copies < 0 || copies > (card_key === 'Yue' ? 1 : 3))
                return 'Invalid copy count: ' + card_key;
            deck_total += copies;
        }
        if (deck_total < 40 || deck_total > 45)
            return 'Deck must contain 40–45 cards (currently ' + deck_total + ').';
        if (line.length !== 3 || uniq(line).length !== 3 || line.some(card_key => !normals.includes(card_key) || !counts[card_key]))
            return 'Choose three different non-Mythic heroes present in the deck.';
        return '';
    }
    const hero = (card_name, lp) => ({
        n: card_name,
        lp, w: null, e: [], tap: false, protect: false, buff: 0, nerf: 0, stopped: false, afreetHit: false
    });
    const live = hero_card => !!hero_card && hero_card.lp.length > 0, hs = (game_state, player_index) => game_state.p[player_index].h, slots = (game_state, player_index, pred = live) => hs(game_state, player_index).map((hero_card, slot_index) => pred(hero_card) ? slot_index : -1).filter(slot_index => slot_index >= 0), get = (game_state, player_index, slot_index) => hs(game_state, player_index)[slot_index];
    const has = (game_state, player_index, card_key) => hs(game_state, player_index).some(hero_card => hero_card && hero_card.n === card_key), ready = (game_state, player_index, card_key) => slots(game_state, player_index, hero_card => live(hero_card) && !hero_card.tap && hero_card.n === card_key)[0];
    const gear = hero_card => hero_card ? [...(hero_card.w ? [hero_card.w] : []), ...hero_card.e] : [];
    const activeGear = hero_card => gear(hero_card).filter(gear_card => !gear_card.hidden);
    const targets = (game_state, player_index) => {
        let entry_list = slots(game_state, 1 - player_index), y = entry_list.find(slot_index => get(game_state, 1 - player_index, slot_index).n === 'Yosele');
        return y === undefined ? entry_list : [y];
    };
    function stats(hero_card) {
        if (!hero_card)
            return [0, 0];
        let { atk: attack_value, def: defense_value, element: element } = CARD_DATA[hero_card.n];
        for (let gear_card of activeGear(hero_card)) {
            switch (gear_card.k) {
                case 'Sword':
                    attack_value++;
                    defense_value++;
                    break;
                case 'Axe':
                    attack_value += 2;
                    break;
                case 'Lance':
                    attack_value++;
                    if (['Air', 'Water', 'Ice'].includes(element)) {
                        attack_value++;
                        defense_value++;
                    }
                    break;
                case 'Knife':
                    attack_value++;
                    break;
                case 'Shield':
                    defense_value += 2;
                    break;
                case 'Battery':
                    if (['Celestial', 'Shadow', 'Lightning'].includes(element)) {
                        attack_value++;
                        defense_value++;
                    }
                    break;
                case 'Core':
                    if (['Fire', 'Earth'].includes(element))
                        attack_value += 2;
                    break;
            }
        }
        return [Math.max(0, attack_value + hero_card.buff - hero_card.nerf), Math.max(0, defense_value - hero_card.nerf)];
    }
    function log(game_state, t) {
        game_state.log.push({ turn: game_state.turnNo, text: t });
        if (game_state.log.length > 1000)
            game_state.log.shift();
    }
    const who = player_index => player_index === 0 ? 'You' : 'AI';
    function makeGame({ lines = [['Yosele', 'Chiharu', 'Afreet'], ['Raine', 'Joggur', 'Aetrus']], decks = [defaultDeck(), defaultDeck()], first = 0, seed = Date.now() } = {}) {
        let game_state = {
            version: 1, seed: seed >>> 0, uid: 0, turn: first, turnNo: 0, phase: 'main', priority: first, passes: 0, stack: [], choice: null, endRequested: false, swapped: false, winner: null, log: [], p: [], initial: decks.map(defense => card_ids.reduce((card_name, card_key) => card_name + (defense[card_key] || 0), 0))
        };
        for (let player_index = 0; player_index < 2; player_index++) {
            let error = deckError(decks[player_index], lines[player_index]);
            if (error)
                throw Error(error);
            let deck = card_ids.flatMap(card_key => Array(decks[player_index][card_key] || 0).fill(card_key));
            for (let card_key of lines[player_index])
                remove(deck, card_key);
            shuffle(game_state, deck);
            game_state.p.push({
                deck, hand: [], grave: [], ban: [], h: lines[player_index].map(card_key => hero(card_key, [deck.pop(), deck.pop(), deck.pop()]))
            });
        }
        startTurn(game_state);
        return game_state;
    }
    function destroy(game_state, player_index, slot_index, id, recycle = false) {
        let hero_card = get(game_state, player_index, slot_index);
        if (!hero_card)
            return false;
        let gear_card = gear(hero_card).find(gear_card => gear_card.id === id);
        if (!gear_card)
            return false;
        if (hero_card.w === gear_card)
            hero_card.w = null;
        else
            hero_card.e.splice(hero_card.e.indexOf(gear_card), 1);
        let player = game_state.p[player_index];
        if (recycle) {
            player.deck.push(gear_card.k);
            shuffle(game_state, player.deck);
        }
        else
            player.grave.push(gear_card.k);
        log(game_state, `${who(player_index)}: ${CARD_DATA[gear_card.k].name} ${recycle ? 'shuffled into deck' : 'discarded'}.`);
        return true;
    }
    function heal(game_state, player_index, slot_index) {
        let hero_card = get(game_state, player_index, slot_index), player = game_state.p[player_index];
        if (hero_card && hero_card.lp.length < 3 && player.deck.length) {
            if (hero_card.known) {
                while (hero_card.known.length < hero_card.lp.length)
                    hero_card.known.push(false);
                hero_card.known.push(false);
            }
            hero_card.lp.push(player.deck.pop());
            log(game_state, `${who(player_index)}: ${hero_card.n} restored to ${hero_card.lp.length} LP.`);
            return true;
        }
        return false;
    }
    function winCheck(game_state) {
        let entry_list = slots(game_state, 0).length, opponent = slots(game_state, 1).length;
        if (!entry_list || !opponent) {
            game_state.winner = !entry_list && !opponent ? 'draw' : entry_list ? 0 : 1;
            game_state.phase = 'over';
            game_state.priority = -1;
            log(game_state, game_state.winner === 'draw' ? 'Draw.' : `${who(game_state.winner)} win${game_state.winner === 1 ? 's' : ''}!`);
            return true;
        }
        return false;
    }
    function open(game_state, player_index) {
        game_state.phase = 'window';
        game_state.priority = player_index;
        game_state.passes = 0;
    }
    function push(game_state, e) {
        e.id = ++game_state.uid;
        game_state.stack.push(e);
        open(game_state, 1 - e.i);
    }
    function resume(game_state) {
        if (game_state.phase === 'over')
            return;
        game_state.choice = null;
        if (game_state.stack.length) {
            open(game_state, game_state.turn);
            return;
        }
        if (game_state.endRequested) {
            finishTurn(game_state);
            return;
        }
        game_state.phase = 'main';
        game_state.priority = game_state.turn;
    }
    function startTurn(game_state) {
        game_state.turnNo++;
        game_state.fatigue_remaining = 2;
        game_state.upkeepPaid = false;
        game_state.swapped = false;
        game_state.endRequested = false;
        game_state.stack = [];
        game_state.choice = null;
        for (let player of game_state.p)
            for (let hero_card of player.h)
                if (hero_card) {
                    hero_card.buff = 0;
                    hero_card.nerf = 0;
                    hero_card.stopped = false;
                    hero_card.afreetHit = false;
                }
        for (let hero_card of hs(game_state, game_state.turn))
            if (hero_card) {
                hero_card.tap = false;
                for (let gear_card of gear(hero_card))
                    gear_card.tap = false;
            }
        log(game_state, `${who(game_state.turn)} — turn ${game_state.turnNo}.`);
        let player = game_state.p[game_state.turn];
        if (player.deck.length) {
            const draw_count = Math.min(2, player.deck.length);
            for (let card_index = 0; card_index < draw_count; card_index++) {
                player.hand.push(player.deck.pop());
            }
            log(game_state, `${who(game_state.turn)} draws ${draw_count} ${draw_count === 1 ? 'card' : 'cards'}.`);
            game_state.fatigue_remaining = 2 - draw_count;
            if (game_state.fatigue_remaining) {
                game_state.choice = { kind: 'fatigue', i: game_state.turn };
                game_state.phase = 'choice';
                game_state.priority = game_state.turn;
            }
            else
                upkeep(game_state);
        }
        else {
            let js = slots(game_state, game_state.turn);
            if (!js.length) {
                winCheck(game_state);
                return;
            }
            game_state.choice = { kind: 'fatigue', i: game_state.turn };
            game_state.phase = 'choice';
            game_state.priority = game_state.turn;
        }
    }
    function upkeep(game_state) {
        if (game_state.phase === 'over')
            return;
        game_state.choice = null;
        open(game_state, 1 - game_state.turn);
    }
    function finishTurn(game_state) {
        if (game_state.phase === 'over')
            return;
        let player = game_state.p[game_state.turn], player_index = game_state.turn, slot_index = slots(game_state, player_index, hero_card => live(hero_card) && hero_card.n === 'Afreet' && !hero_card.afreetHit)[0];
        if (!game_state.upkeepPaid) {
            game_state.upkeepPaid = true;
            if (slot_index !== undefined) {
                game_state.choice = { kind: 'upkeep', i: player_index, j: slot_index };
                game_state.phase = 'choice';
                game_state.priority = player_index;
                return;
            }
        }
        if (player.hand.length > 5) {
            game_state.choice = { kind: 'handLimit', i: game_state.turn };
            game_state.phase = 'choice';
            game_state.priority = game_state.turn;
            return;
        }
        game_state.turn = 1 - game_state.turn;
        startTurn(game_state);
    }
    function lose(game_state, player_index, slot_index, why, attacker = null, after = 'resume', prevent = true) {
        let hero_card = get(game_state, player_index, slot_index);
        if (!live(hero_card)) {
            after === 'upkeep' ? upkeep(game_state) : resume(game_state);
            return;
        }
        if (prevent && hero_card.protect) {
            hero_card.protect = false;
            log(game_state, `${hero_card.n} prevented the damage.`);
            after === 'upkeep' ? upkeep(game_state) : resume(game_state);
            return;
        }
        game_state.choice = {
            kind: 'life',
            i: player_index,
            j: slot_index,
            why, attacker, after
        };
        game_state.phase = 'choice';
        game_state.priority = player_index;
    }
    function completeLoss(game_state, c, deny = false) {
        game_state.choice = null;
        let player = game_state.p[c.i];
        (deny ? player.grave : player.hand).push(c.card);
        if (deny) {
            log(game_state, 'Raine denies the life-card draw.');
        }
        else {
            log(game_state, `${who(c.i)} receives a life card.`);
        }
        if (c.koYue) {
            let hero_card = get(game_state, c.i, c.j);
            for (let gear_card of gear(hero_card).slice())
                destroy(game_state, c.i, c.j, gear_card.id);
            player.deck.push('Yue');
            shuffle(game_state, player.deck);
            player.h[c.j] = null;
            log(game_state, 'Yue returns to the deck.');
        }
        if (winCheck(game_state))
            return;
        if (c.attacker && player.hand.includes('Knife') && live(get(game_state, c.attacker.i, c.attacker.j))) {
            game_state.choice = { ...c, kind: 'knife' };
            game_state.phase = 'choice';
            game_state.priority = c.i;
            return;
        }
        if (c.why === 'empty deck') {
            game_state.fatigue_remaining--;
            if (game_state.fatigue_remaining > 0) {
                game_state.choice = {
                    kind: 'fatigue',
                    i: c.i
                };
                game_state.phase = 'choice';
                game_state.priority = c.i;
                return;
            }
        }
        c.after === 'upkeep' ? upkeep(game_state) : open(game_state, 1 - c.i);
    }
    function chooseLife(game_state, action) {
        let c = game_state.choice, hero_card = get(game_state, c.i, c.j);
        let card = hero_card.lp.splice(action.index, 1)[0];
        if (hero_card.known)
            hero_card.known.splice(action.index, 1);
        if (c.why === 'attack' && c.attacker) {
            let source = get(game_state, c.attacker.i, c.attacker.j);
            if (source?.n === 'Afreet')
                source.afreetHit = true;
        }
        if (!hero_card.lp.length)
            hero_card.protect = false;
        log(game_state, `${who(c.i)}: ${hero_card.n} loses 1 LP (${hero_card.lp.length} remain) — ${c.why}.`);
        let result = ready(game_state, 1 - c.i, 'Raine');
        let card_index = { ...c, card, koYue: hero_card.n === 'Yue' && !hero_card.lp.length };
        if (result !== undefined) {
            game_state.choice = { ...card_index, kind: 'raine', r: result };
            game_state.priority = 1 - c.i;
        }
        else
            completeLoss(game_state, card_index);
    }
    function spellTargets(game_state, player_index, card_key) {
        let player = game_state.p[player_index], opponent = game_state.p[1 - player_index], own_slots = slots(game_state, player_index), opponent_slots = slots(game_state, 1 - player_index), available_actions = [];
        let add = (slot_index, t, extra = {}) => available_actions.push({ j: slot_index, t, ...extra });
        switch (card_key) {
            case 'Yosele':
                for (let slot_index of own_slots)
                    if (!get(game_state, player_index, slot_index).protect)
                        add(slot_index, player_index);
                for (let slot_index of opponent_slots)
                    if (!get(game_state, 1 - player_index, slot_index).protect)
                        add(slot_index, 1 - player_index);
                break;
            case 'Afreet':
                for (let target_player_index of [player_index, 1 - player_index])
                    for (let slot_index of slots(game_state, target_player_index))
                        if (stats(get(game_state, target_player_index, slot_index))[1] <= 3)
                            add(slot_index, target_player_index);
                break;
            case 'Vassago':
                for (let slot_index of own_slots)
                    add(slot_index, player_index);
                for (let slot_index of opponent_slots)
                    add(slot_index, 1 - player_index);
                break;
            case 'Joggur':
                for (let target_player_index of [player_index, 1 - player_index])
                    for (let slot_index of slots(game_state, target_player_index)) {
                        for (let cost of uniq(player.hand.filter(isWeapon)))
                            add(slot_index, target_player_index, { weaponCost: cost });
                        for (let weapon_slot_index of slots(game_state, player_index, banish_card => !!banish_card && !!banish_card.w))
                            add(slot_index, target_player_index, { weaponSlot: weapon_slot_index, weaponId: get(game_state, player_index, weapon_slot_index).w.id });
                    }
                break;
            case 'Chiharu':
                for (let target_player_index of [player_index, 1 - player_index])
                    for (let card of uniq(game_state.p[target_player_index].grave))
                        available_actions.push({ graveOwner: target_player_index, card });
                break;
            case 'Drake':
                for (let target_player_index of [player_index, 1 - player_index])
                    for (let slot_index of slots(game_state, target_player_index, hero_card => !!hero_card))
                        for (let gear_card of get(game_state, target_player_index, slot_index).e)
                            available_actions.push({ j: slot_index, t: target_player_index, g: gear_card.id });
                break;
            case 'Raine':
                for (let banish_card of uniq(player.grave.filter(isWeapon)))
                    for (let recover_card of uniq(player.grave.filter(isWeapon)))
                        if (banish_card !== recover_card || player.grave.filter(c => c === banish_card).length >= 2)
                            available_actions.push({ ban: banish_card, take: recover_card });
                break;
            case 'Aetrus': {
                let pending_spell = game_state.stack.at(-1);
                if (pending_spell?.kind === 'spell' && !pending_spell.canceled)
                    available_actions.push({ event: pending_spell.id });
                break;
            }
            case 'Yue':
                if (game_state.turn === player_index && !has(game_state, player_index, 'Yue') && !game_state.endRequested && game_state.phase === 'main')
                    for (let slot_index of own_slots)
                        if (get(game_state, player_index, slot_index).lp.length === 1)
                            add(slot_index, player_index);
                break;
        }
        return available_actions;
    }
    function spellLabel(card_key, spell_target) {
        if (card_key === 'Raine')
            return `recover ${spell_target.take}, remove ${spell_target.ban}`;
        if (card_key === 'Aetrus')
            return 'negate pending spell';
        if (card_key === 'Chiharu')
            return `banish ${spell_target.card} from ${who(spell_target.graveOwner)} graveyard and draw`;
        if (card_key === 'Joggur')
            return spell_target.weaponCost ? `discard ${spell_target.weaponCost}` : `destroy weapon in your slot ${spell_target.weaponSlot + 1}`;
        return '';
    }
    function actions(game_state) {
        if (game_state.phase === 'over')
            return [];
        let player_index = game_state.priority, player = game_state.p[player_index], available_actions = [], add = (type, label, data = {}) => available_actions.push({ type, label, ...data });
        if (game_state.phase === 'choice') {
            let pending_choice = game_state.choice, hero_card = get(game_state, pending_choice.i, pending_choice.j);
            switch (pending_choice.kind) {
                case 'fatigue':
                    for (let slot_index of slots(game_state, pending_choice.i))
                        add('fatigue', `Draw LP from ${get(game_state, pending_choice.i, slot_index).n}`, { j: slot_index });
                    break;
                case 'upkeep':
                    for (let gear_card of gear(hero_card))
                        add('upkeepGear', `Destroy ${CARD_DATA[gear_card.k].name} for Afreet`, { g: gear_card.id });
                    add('upkeepLP', 'Afreet loses 1 LP');
                    break;
                case 'life':
                    for (let card_index = 0; card_index < hero_card.lp.length; card_index++)
                        add('life', `Take life card ${card_index + 1}${hero_card.known?.[card_index] ? ' (' + CARD_DATA[hero_card.lp[card_index]].name + ')' : ''}`, { index: card_index, j: pending_choice.j });
                    break;
                case 'raine':
                    add('deny', 'Tap Raine to deny life card', { j: pending_choice.r });
                    add('allow', 'Allow life card');
                    break;
                case 'knife':
                    add('knife', 'Discard Throwing Knife to retaliate', { k: 'Knife' });
                    add('allow', 'Do not retaliate');
                    break;
                case 'handLimit':
                    for (let card_key of uniq(player.hand))
                        add('discard', `Discard ${CARD_DATA[card_key].name}`, { k: card_key });
                    break;
            }
            return available_actions;
        }
        let main = game_state.phase === 'main', attack = [...game_state.stack].reverse().find(e => e.kind === 'attack' && !e.canceled), own_slots = slots(game_state, player_index), opponent_slots = slots(game_state, 1 - player_index), labelTarget = t => t.j === undefined ? '' : ` → ${who(t.t)} ${get(game_state, t.t, t.j)?.n || 'slot'}`;
        if (main) {
            add('end', 'End turn');
            if (game_state.turnNo > 1)
                for (let slot_index of own_slots) {
                    let hero_card = get(game_state, player_index, slot_index);
                    if (hero_card.tap || hero_card.stopped)
                        continue;
                    for (let spell_target of targets(game_state, player_index)) {
                        let defender = get(game_state, 1 - player_index, spell_target);
                        for (let weapon of [true, false]) {
                            if (weapon && (!hero_card.w || hero_card.w.tap))
                                continue;
                            add('attack', `${hero_card.n} ${weapon ? 'weapon attacks' : 'attacks'} ${defender.n}`, { j: slot_index, t: spell_target, weapon });
                            if (hero_card.n === 'Joggur')
                                for (let gear_card of activeGear(defender))
                                    add('attack', `Joggur ${weapon ? 'weapon' : 'basic'} destroys ${CARD_DATA[gear_card.k].name} on ${defender.n}`, {
                                        j: slot_index,
                                        t: spell_target,
                                        weapon, g: gear_card.id
                                    });
                        }
                    }
                }
            for (let card_key of uniq(player.hand)) {
                if (isWeapon(card_key)) {
                    for (let slot_index of slots(game_state, player_index, hero_card => !!hero_card)) {
                        let hero_card = get(game_state, player_index, slot_index);
                        if (!live(hero_card) || hero_card.w && !hero_card.w.tap)
                            continue;
                        add('equip', `Equip ${CARD_DATA[card_key].name} → ${hero_card.n}`, { k: card_key, j: slot_index });
                    }
                }
                else if (CARD_DATA[card_key].type === 'equipment') {
                    for (let slot_index of own_slots) {
                        let hero_card = get(game_state, player_index, slot_index);
                        if (hero_card.e.length >= 2 || card_key === 'Shield' && hero_card.e.some(gear_card => gear_card.k === card_key))
                            continue;
                        for (let hidden of [false, true])
                            add('equip', `Equip ${CARD_DATA[card_key].name} ${hidden ? 'face down' : 'face up'} → ${hero_card.n}`, { k: card_key, j: slot_index, hidden });
                    }
                }
                else if (card_key !== 'Yue' && !has(game_state, player_index, card_key)) {
                    if (!game_state.swapped && player.hand.length >= 2)
                        for (let slot_index of own_slots) {
                            let hero_card = get(game_state, player_index, slot_index);
                            if (hero_card.tap || hero_card.n === 'Yue')
                                continue;
                            let rest = player.hand.slice();
                            remove(rest, card_key);
                            for (let cost of uniq(rest))
                                add('swap', `Retreat ${hero_card.n} → ${card_key} (discard ${cost})`, { k: card_key, j: slot_index, cost });
                        }
                    for (let slot_index = 0; slot_index < 3; slot_index++)
                        if (!get(game_state, player_index, slot_index) && player.hand.length >= 2) {
                            let rest = player.hand.slice();
                            remove(rest, card_key); // specific life cards chosen via follow-up, not random
                            for (let card_index = 1; card_index <= Math.min(3, rest.length); card_index++)
                                add('fill', `Summon ${card_key} in slot ${slot_index + 1} with ${card_index} LP`, { k: card_key, j: slot_index, n: card_index });
                        }
                }
            }
            for (let slot_index of slots(game_state, player_index, hero_card => !!hero_card)) {
                let hero_card = get(game_state, player_index, slot_index);
                if (hero_card.w?.tap)
                    add('drop', `Discard tapped ${CARD_DATA[hero_card.w.k].name} on ${hero_card.n}`, { j: slot_index, g: hero_card.w.id });
            }
        }
        else
            add('pass', 'Pass response');
        // Locket revival is a hand effect, available on either turn.
        if (player.hand.includes('Vision'))
            for (let spell_target of [player_index, 1 - player_index])
                for (let slot_index of slots(game_state, spell_target))
                    for (let index = 0; index < get(game_state, spell_target, slot_index).lp.length; index++)
                        add('visionLife', `Discard Apoth’s Vision: reveal ${who(spell_target)} ${get(game_state, spell_target, slot_index).n} life card ${index + 1}`, {
                            k: 'Vision',
                            t: spell_target,
                            j: slot_index,
                            index
                        });
        if (player.hand.includes('Locket') && player.deck.length)
            for (let slot_index of slots(game_state, player_index, hero_card => !!hero_card && !live(hero_card)))
                add('revive', `Discard Heart-Shaped Locket to revive ${get(game_state, player_index, slot_index).n}`, { k: 'Locket', j: slot_index });
        // Spells are available on both turns. Costs are paid at declaration.
        for (let card_key of uniq(player.hand.filter(isHero))) {
            if (has(game_state, player_index, card_key))
                continue;
            for (let spell_target of spellTargets(game_state, player_index, card_key))
                add('spell', `${card_key} spell${labelTarget(spell_target)} ${spellLabel(card_key, spell_target)}${card_key === 'Drake' ? ' · ' + (get(game_state, spell_target.t, spell_target.j).e.find(gear_card => gear_card.id === spell_target.g)?.hidden ? 'face-down equipment' : CARD_DATA[get(game_state, spell_target.t, spell_target.j).e.find(gear_card => gear_card.id === spell_target.g)?.k]?.name || 'equipment') : ''}`.trim(), { k: card_key, target: spell_target });
        }
        for (let slot_index of own_slots) {
            let hero_card = get(game_state, player_index, slot_index);
            if (!hero_card.tap) {
                if (hero_card.n === 'Yosele' && player_index === game_state.turn && hero_card.lp.length === 1 && player.deck.length && !game_state.endRequested)
                    add('heal', `Yosele heals himself`, { j: slot_index, t: slot_index });
                if (hero_card.n === 'Chiharu' && player.deck.length && player.hand.length)
                    for (let spell_target of own_slots.filter(spell_target => get(game_state, player_index, spell_target).lp.length < 3))
                        for (let cost of uniq(player.hand))
                            add('heal', `Chiharu heals ${get(game_state, player_index, spell_target).n} (discard ${cost})`, { j: slot_index, t: spell_target, cost });
                if (attack && hero_card.n === 'Drake' && attack.i === player_index && !attack.drake && (attack.weapon || attack.j !== slot_index))
                    add('boost', `Tap Drake: +2 ATK to ${get(game_state, player_index, attack.j)?.n}`, { j: slot_index, event: attack.id });
                if (attack && hero_card.n === 'Aetrus' && attack.i !== player_index && !attack.aetrus)
                    add('guard', `Tap Aetrus: +2 DEF to ${get(game_state, player_index, attack.t)?.n}`, { j: slot_index, event: attack.id });
                for (let card_key of uniq(player.grave.filter(card_key => normals.includes(card_key) && !has(game_state, player_index, card_key))))
                    for (let spell_target of spellTargets(game_state, player_index, card_key)) {
                        if (hero_card.n === 'Vassago' && player.hand.length)
                            for (let cost of uniq(player.hand))
                                if (cost !== spell_target.weaponCost || player.hand.filter(entry => entry === cost).length > 1)
                                    add('copy', `Vassago copies ${card_key}${labelTarget(spell_target)} ${spellLabel(card_key, spell_target)} (discard ${cost})`, {
                                        j: slot_index,
                                        k: card_key,
                                        cost, target: spell_target
                                    });
                        for (let gear_card of hero_card.e)
                            if (!gear_card.hidden && gear_card.k === 'Vision' && ['Air', 'Celestial', 'Shadow'].includes(CARD_DATA[hero_card.n].element))
                                add('copy', `Apoth’s Vision copies ${card_key}${labelTarget(spell_target)} ${spellLabel(card_key, spell_target)}`, {
                                    j: slot_index,
                                    k: card_key,
                                    g: gear_card.id, target: spell_target
                                });
                    }
            }
            for (let gear_card of hero_card.e) {
                if (gear_card.hidden) {
                    add('reveal', `Reveal ${CARD_DATA[gear_card.k].name} on ${hero_card.n}`, { j: slot_index, g: gear_card.id, k: gear_card.k });
                    continue;
                }
                if (gear_card.k === 'Core' && !gear_card.tap)
                    for (let spell_target of [player_index, 1 - player_index])
                        for (let defender of slots(game_state, spell_target, entry => !!entry))
                            if (spell_target !== player_index || defender !== slot_index)
                                for (let candidate of gear(get(game_state, spell_target, defender)))
                                    add('core', `Molten Core destroys ${candidate.hidden ? 'face-down equipment' : CARD_DATA[candidate.k].name} on ${get(game_state, spell_target, defender).n}`, {
                                        j: slot_index,
                                        g: gear_card.id,
                                        t: spell_target,
                                        z: defender,
                                        q: candidate.id
                                    });
                if (gear_card.k === 'Battery' && !hero_card.tap)
                    for (let defender of opponent_slots.filter(defender => !get(game_state, 1 - player_index, defender).stopped))
                        add('battery', `Arcane Battery stops ${get(game_state, 1 - player_index, defender).n}`, { j: slot_index, g: gear_card.id, z: defender });
            }
        }
        return available_actions;
    }
    function resolve(game_state, pending_event) {
        if (pending_event.kind === 'attack') {
            let target_hero = get(game_state, pending_event.i, pending_event.j), defender = get(game_state, 1 - pending_event.i, pending_event.t);
            if (!live(target_hero) || !live(defender) || target_hero.stopped || pending_event.canceled) {
                log(game_state, 'Attack canceled.');
                resume(game_state);
                return;
            }
            if (pending_event.g !== undefined) {
                let gear_card = activeGear(defender).find(grave_owner => grave_owner.id === pending_event.g);
                if (gear_card)
                    destroy(game_state, 1 - pending_event.i, pending_event.t, gear_card.id);
                else
                    log(game_state, 'Joggur’s target is no longer available.');
                resume(game_state);
                return;
            }
            let attack_value = stats(target_hero)[0] + (pending_event.drake ? 2 : 0), defense_value = stats(defender)[1] + (pending_event.aetrus ? 2 : 0);
            log(game_state, `${target_hero.n} attacks ${defender.n}: ${attack_value} ATK vs ${defense_value} DEF.`);
            if (attack_value > defense_value)
                lose(game_state, 1 - pending_event.i, pending_event.t, 'attack', { i: pending_event.i, j: pending_event.j });
            else {
                log(game_state, 'Attack blocked — no LP lost.');
                resume(game_state);
            }
            return;
        }
        if (pending_event.kind === 'spell') {
            let player = game_state.p[pending_event.i], spell_target = pending_event.target, target_hero = spell_target.j === undefined ? null : get(game_state, spell_target.t, spell_target.j), success = !pending_event.canceled;
            let moved = false;
            if (success) {
                switch (pending_event.k) {
                    case 'Yosele':
                        if (live(target_hero)) {
                            target_hero.protect = true;
                            log(game_state, `${target_hero.n} is protected from the next damaging attack or card effect.`);
                        }
                        break;
                    case 'Afreet': break;
                    case 'Chiharu': {
                        let grave_owner = game_state.p[spell_target.graveOwner];
                        if (grave_owner.grave.includes(spell_target.card)) {
                            remove(grave_owner.grave, spell_target.card);
                            grave_owner.ban.push(spell_target.card);
                            log(game_state, `${spell_target.card} banished from ${who(spell_target.graveOwner)} graveyard.`);
                            if (player.deck.length) {
                                player.hand.push(player.deck.pop());
                                log(game_state, `${who(pending_event.i)} draws a card.`);
                            }
                        }
                        break;
                    }
                    case 'Drake':
                        if (target_hero && target_hero.e.some(gear_card => gear_card.id === spell_target.g))
                            destroy(game_state, spell_target.t, spell_target.j, spell_target.g, true);
                        break;
                    case 'Raine':
                        if (player.grave.includes(spell_target.ban) && player.grave.filter(card_key => card_key === spell_target.take).length >= (spell_target.ban === spell_target.take ? 2 : 1)) {
                            remove(player.grave, spell_target.ban);
                            player.ban.push(spell_target.ban);
                            remove(player.grave, spell_target.take);
                            player.hand.push(spell_target.take);
                        }
                        break;
                    case 'Joggur':
                        if (live(target_hero)) {
                            if (spell_target.weaponCost && player.hand.includes(spell_target.weaponCost)) {
                                remove(player.hand, spell_target.weaponCost);
                                player.grave.push(spell_target.weaponCost);
                                pending_event.paid = true;
                            }
                            else if (spell_target.weaponId !== undefined && get(game_state, pending_event.i, spell_target.weaponSlot)?.w?.id === spell_target.weaponId)
                                pending_event.paid = destroy(game_state, pending_event.i, spell_target.weaponSlot, spell_target.weaponId);
                        }
                        break;
                    case 'Vassago':
                        if (live(target_hero))
                            target_hero.nerf++;
                        break;
                    case 'Aetrus': {
                        let candidate = game_state.stack.find(candidate => candidate.id === spell_target.event);
                        if (candidate)
                            candidate.canceled = true;
                        break;
                    }
                    case 'Yue':
                        if (live(target_hero) && target_hero.lp.length === 1 && !has(game_state, pending_event.i, 'Yue')) {
                            for (let gear_card of gear(target_hero).slice())
                                destroy(game_state, pending_event.i, spell_target.j, gear_card.id);
                            target_hero.known ??= Array(target_hero.lp.length).fill(false);
                            target_hero.known.push(true);
                            target_hero.lp.push(target_hero.n);
                            target_hero.n = 'Yue';
                            target_hero.tap = false;
                            target_hero.buff = 0;
                            target_hero.nerf = 0;
                            target_hero.protect = false;
                            target_hero.stopped = false;
                            moved = true;
                            log(game_state, 'Yue enters with 2 LP.');
                        }
                        break;
                }
            }
            if (!moved)
                (pending_event.source === 'grave' ? player.ban : player.grave).push(pending_event.k);
            log(game_state, `${pending_event.k} spell ${success ? 'resolves' : 'negated'}.`);
            if (success && live(target_hero) && ((pending_event.k === 'Afreet' && stats(target_hero)[1] <= 3) || (pending_event.k === 'Joggur' && pending_event.paid))) {
                lose(game_state, spell_target.t, spell_target.j, pending_event.k + ' spell');
                return;
            }
            resume(game_state);
            return;
        }
    }
    function step(game_state, action, validate = true) {
        if (validate && !actions(game_state).some(entry => JSON.stringify(entry) === JSON.stringify(action)))
            throw Error('Illegal action: ' + action.type);
        let player_index = game_state.priority, player = game_state.p[player_index], hero_card = get(game_state, player_index, action.j), pending_choice = game_state.choice;
        switch (action.type) {
            case 'visionLife': {
                let defender = get(game_state, action.t, action.j);
                remove(player.hand, 'Vision');
                player.grave.push('Vision');
                defender.known ??= Array(defender.lp.length).fill(false);
                defender.known[action.index] = true;
                log(game_state, `${who(action.t)} ${defender.n} life card ${action.index + 1} revealed: ${CARD_DATA[defender.lp[action.index]].name}.`);
                break;
            }
            case 'fatigue':
                lose(game_state, player_index, action.j, 'empty deck', null, 'upkeep', false);
                return game_state;
            case 'upkeepGear':
                destroy(game_state, player_index, pending_choice.j, action.g);
                game_state.choice = null;
                finishTurn(game_state);
                return game_state;
            case 'upkeepLP':
                lose(game_state, player_index, pending_choice.j, 'Afreet upkeep', null, 'resume', true);
                return game_state;
            case 'life':
                chooseLife(game_state, action);
                return game_state;
            case 'deny':
                get(game_state, player_index, pending_choice.r).tap = true;
                completeLoss(game_state, pending_choice, true);
                return game_state;
            case 'allow':
                if (pending_choice.kind === 'raine')
                    completeLoss(game_state, pending_choice);
                else
                    pending_choice.after === 'upkeep' ? upkeep(game_state) : open(game_state, 1 - pending_choice.i);
                return game_state;
            case 'knife':
                remove(player.hand, 'Knife');
                player.grave.push('Knife');
                log(game_state, 'Throwing Knife retaliates.');
                lose(game_state, pending_choice.attacker.i, pending_choice.attacker.j, 'Throwing Knife');
                return game_state;
            case 'discard':
                remove(player.hand, action.k);
                player.grave.push(action.k);
                log(game_state, `${who(player_index)} discards ${action.k}.`);
                finishTurn(game_state);
                return game_state;
            case 'pass':
                if (++game_state.passes < 2) {
                    game_state.priority = 1 - player_index;
                    return game_state;
                }
                if (game_state.stack.length)
                    resolve(game_state, game_state.stack.pop());
                else
                    resume(game_state);
                return game_state;
            case 'end':
                game_state.endRequested = true;
                open(game_state, 1 - player_index);
                return game_state;
            case 'attack':
                if (action.weapon)
                    hero_card.w.tap = true;
                else {
                    hero_card.tap = true;
                    game_state.endRequested = true;
                }
                log(game_state, `${who(player_index)} declares ${action.label}.`);
                push(game_state, {
                    kind: 'attack',
                    i: player_index,
                    j: action.j, t: action.t, g: action.g, weapon: action.weapon, weaponId: action.weapon ? hero_card.w.id : null
                });
                open(game_state, player_index);
                return game_state;
            case 'revive':
                remove(player.hand, 'Locket');
                player.grave.push('Locket');
                heal(game_state, player_index, action.j);
                log(game_state, `${who(player_index)} discards Heart-Shaped Locket to revive ${hero_card.n}.`);
                break;
            case 'equip': {
                remove(player.hand, action.k);
                let gear_card = {
                    id: ++game_state.uid, k: action.k, tap: false, hidden: !!action.hidden
                };
                if (isWeapon(action.k)) {
                    if (hero_card.w)
                        destroy(game_state, player_index, action.j, hero_card.w.id);
                    hero_card.w = gear_card;
                    if (action.k === 'Locket')
                        heal(game_state, player_index, action.j);
                }
                else
                    hero_card.e.push(gear_card);
                log(game_state, `${who(player_index)} equips ${gear_card.hidden ? 'face-down equipment' : CARD_DATA[action.k].name} on ${hero_card.n}.`);
                break;
            }
            case 'drop':
                destroy(game_state, player_index, action.j, action.g);
                break;
            case 'swap':
                remove(player.hand, action.k);
                remove(player.hand, action.cost);
                player.grave.push(action.cost);
                player.hand.push(hero_card.n);
                log(game_state, `${who(player_index)} retreats ${hero_card.n} into ${action.k}.`);
                hero_card.n = action.k;
                hero_card.afreetHit = false;
                hero_card.protect = false;
                game_state.swapped = true;
                break;
            case 'fill': {
                remove(player.hand, action.k);
                game_state.choice = {
                    kind: 'fill',
                    i: player_index,
                    j: action.j, n: action.n, k: action.k, lp: []
                };
                game_state.phase = 'choice';
                game_state.priority = player_index;
                return game_state;
            }
            case 'fillLP': {
                remove(player.hand, action.k);
                pending_choice.lp.push(action.k);
                if (pending_choice.lp.length === pending_choice.n) {
                    player.h[pending_choice.j] = hero(pending_choice.k, pending_choice.lp);
                    log(game_state, `${who(player_index)} summons ${pending_choice.k} with ${pending_choice.n} LP.`);
                    game_state.choice = null;
                    open(game_state, 1 - player_index);
                }
                return game_state;
            }
            case 'spell':
                remove(player.hand, action.k);
                log(game_state, `${who(player_index)} casts ${action.k}.`);
                push(game_state, {
                    kind: 'spell',
                    i: player_index,
                    k: action.k, target: action.target, source: 'hand'
                });
                return game_state;
            case 'copy': {
                hero_card.tap = true;
                if (action.g)
                    destroy(game_state, player_index, action.j, action.g);
                else {
                    remove(player.hand, action.cost);
                    player.grave.push(action.cost);
                }
                remove(player.grave, action.k);
                log(game_state, `${who(player_index)} copies ${action.k} spell.`);
                push(game_state, {
                    kind: 'spell',
                    i: player_index,
                    k: action.k, target: action.target, source: 'grave'
                });
                return game_state;
            }
            case 'heal':
                if (action.cost) {
                    remove(player.hand, action.cost);
                    player.grave.push(action.cost);
                }
                hero_card.tap = true;
                heal(game_state, player_index, action.t);
                break;
            case 'boost':
            case 'guard': {
                hero_card.tap = true;
                let e = game_state.stack.find(e => e.id === action.event);
                e[action.type === 'boost' ? 'drake' : 'aetrus'] = true;
                log(game_state, `${hero_card.n} grants ${action.type === 'boost' ? '+2 ATK' : '+2 DEF'}.`);
                break;
            }
            case 'reveal':
                hero_card.e.find(gear_card => gear_card.id === action.g).hidden = false;
                log(game_state, `${who(player_index)} reveals ${action.k}.`);
                break;
            case 'core':
                destroy(game_state, player_index, action.j, action.g);
                destroy(game_state, action.t, action.z, action.q);
                break;
            case 'battery':
                hero_card.tap = true;
                destroy(game_state, player_index, action.j, action.g);
                get(game_state, 1 - player_index, action.z).stopped = true;
                log(game_state, `${get(game_state, 1 - player_index, action.z).n} cannot attack this turn.`);
                break;
            default: throw Error('Unhandled action ' + action.type);
        }
        open(game_state, 1 - player_index);
        return game_state;
    }
    // Empty-slot life card selection, kept explicit rather than randomly allocating hand cards.
    const baseActions = actions;
    actions = function (game_state) {
        if (game_state.phase === 'choice' && game_state.choice.kind === 'fill')
            return uniq(game_state.p[game_state.priority].hand).map(card_key => ({ type: 'fillLP', label: `Use ${CARD_DATA[card_key].name} as life card (${game_state.choice.lp.length + 1}/${game_state.choice.n})`, k: card_key }));
        return baseActions(game_state);
    };
    function audit(game_state) {
        for (let player_index = 0; player_index < 2; player_index++) {
            let player = game_state.p[player_index], pending = game_state.stack.filter(e => e.kind === 'spell' && e.i === player_index).map(e => e.k), choice = game_state.choice, extra = [];
            if (choice?.i === player_index) {
                if (choice.kind === 'raine')
                    extra.push(choice.card);
                if (choice.kind === 'fill')
                    extra.push(choice.k, ...choice.lp);
            }
            let all = [...player.deck, ...player.hand, ...player.grave, ...player.ban, ...pending, ...extra];
            for (let hero_card of player.h)
                if (hero_card) {
                    all.push(hero_card.n, ...hero_card.lp, ...gear(hero_card).map(gear_card => gear_card.k));
                    if (hero_card.lp.length > 3 || hero_card.e.length > 2 || hero_card.e.filter(gear_card => gear_card.k === 'Shield').length > 1)
                        throw Error('Slot limit');
                }
            if (all.length !== game_state.initial[player_index])
                throw Error(`Card conservation P${player_index}: ${all.length} != ${game_state.initial[player_index]} (${game_state.phase}/${choice?.kind})`);
            if (uniq(player.h.filter(Boolean).map(hero_card => hero_card.n)).length !== player.h.filter(Boolean).length)
                throw Error('Duplicate heroes');
        }
        return true;
    }
    // The AI receives a redacted view, never the opponent's hand, deck or unrevealed gear identities.
    function view(game_state, player_index) {
        let value = copy(game_state);
        for (let t of [0, 1]) {
            value.p[t].deck = value.p[t].deck.map(() => null);
            for (let hero_card of value.p[t].h)
                if (hero_card) {
                    hero_card.lp = hero_card.lp.map((card_key, card_name) => hero_card.known?.[card_name] ? card_key : null);
                    if (t !== player_index)
                        for (let gear_card of hero_card.e)
                            if (gear_card.hidden)
                                gear_card.k = null;
                }
            if (t !== player_index)
                value.p[t].hand = value.p[t].hand.map(() => null);
        }
        if (value.choice?.card)
            value.choice.card = null;
        return value;
    }
    global.TH = {
        C: CARD_DATA,
        ids: card_ids,
        normals, defaultDeck, deckError, makeGame, actions, step, stats, live, slots, get, gear, activeGear, targets, ready, has, audit, view, copy
    };
})(globalThis);

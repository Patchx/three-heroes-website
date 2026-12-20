(function () {
    'use strict';
    const ENGINE = globalThis.TH, CARD_DATA = ENGINE.C, AI = globalThis.TH_AI, $ = id => document.getElementById(id);
    const esc = entry => String(entry ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    const storage = { get(card_key, defense) {
            try {
                return JSON.parse(localStorage.getItem('three-heroes-' + card_key)) ?? defense;
            }
            catch {
                return defense;
            }
        }, set(card_key, v) {
            try {
                localStorage.setItem('three-heroes-' + card_key, JSON.stringify(v));
            }
            catch {
            }
        } };
    let counts = storage.get('deck', ENGINE.defaultDeck()), line = storage.get('line', ['Yosele', 'Chiharu', 'Afreet']), game_state = null, selected = null, filter = null, timer = null, speed = 0, actionSearch = '', actionType = 'all', difficulty = 'hard';
    const presets = { control: ['Yosele', 'Chiharu', 'Afreet'], disruption: ['Raine', 'Joggur', 'Aetrus'], tempo: ['Drake', 'Afreet', 'Raine'] };
    if (!Array.isArray(line))
        line = ['Yosele', 'Chiharu', 'Afreet'];
    line = line.filter(card_key => ENGINE.normals.includes(card_key)).slice(0, 3);
    if (!counts || typeof counts !== 'object')
        counts = ENGINE.defaultDeck();
    for (let card_key of ENGINE.ids)
        if (!Number.isInteger(counts[card_key]) || counts[card_key] < 0 || counts[card_key] > (card_key === 'Yue' ? 1 : 3))
            counts[card_key] = ENGINE.defaultDeck()[card_key];
    const btn = (text, fn, cls = '') => {
        let button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.className = cls;
        button.onclick = fn;
        return button;
    };
    function setupRender() {
        let deck_total = ENGINE.ids.reduce((card_name, card_key) => card_name + (counts[card_key] || 0), 0);
        $('deckTotal').textContent = `${deck_total} cards`;
        $('lineCount').textContent = `${line.length} / 3 selected`;
        let deck_error = ENGINE.deckError(counts, line);
        $('setupError').textContent = deck_error;
        $('start').disabled = !!deck_error;
        $('lineup').replaceChildren();
        for (let card_key of ENGINE.normals) {
            let card_data = CARD_DATA[card_key], lineup_button = btn('', () => {
                if (line.includes(card_key))
                    line = line.filter(entry => entry !== card_key);
                else if (line.length < 3)
                    line.push(card_key);
                else {
                    line.shift();
                    line.push(card_key);
                }
                setupRender();
            }, 'pick' + (line.includes(card_key) ? ' selected' : ''));
            lineup_button.setAttribute('aria-pressed', line.includes(card_key));
            lineup_button.title = card_data.name;
            lineup_button.innerHTML = `<img src="${card_data.image}" alt=""><span class="mark">${line.includes(card_key) ? '✓' : '+'}</span><div class="pick-info"><strong>${esc(card_key)}</strong><span class="stat-mini">${card_data.atk} / ${card_data.def}</span></div>`;
            $('lineup').append(lineup_button);
        }
        $('deckCards').replaceChildren();
        for (let card_key of ENGINE.ids) {
            let card_data = CARD_DATA[card_key], deck_item = document.createElement('div');
            deck_item.className = 'deck-item';
            deck_item.innerHTML = `<img src="${card_data.image}" alt=""><div class="name"><strong>${esc(card_data.name)}</strong><span class="small muted">${esc(card_data.type)}${card_data.element ? ' · ' + esc(card_data.element) : ''}</span></div><div class="counter"></div>`;
            let counter = deck_item.querySelector('.counter'), minus = btn('−', () => {
                counts[card_key]--;
                setupRender();
            }), plus = btn('+', () => {
                counts[card_key]++;
                setupRender();
            }), count_output = document.createElement('output');
            minus.disabled = !counts[card_key];
            plus.disabled = counts[card_key] >= (card_key === 'Yue' ? 1 : 3);
            count_output.textContent = counts[card_key];
            counter.append(minus, count_output, plus);
            $('deckCards').append(deck_item);
        }
        storage.set('deck', counts);
        storage.set('line', line);
    }
    function randomLine() {
        let random_lineup = ENGINE.normals.slice();
        for (let shuffle_index = random_lineup.length - 1; shuffle_index > 0; shuffle_index--) {
            let swap_index = Math.floor(Math.random() * (shuffle_index + 1));
            [random_lineup[shuffle_index], random_lineup[swap_index]] = [random_lineup[swap_index], random_lineup[shuffle_index]];
        }
        return random_lineup.slice(0, 3);
    }
    function start() {
        let deck_error = ENGINE.deckError(counts, line);
        if (deck_error) {
            $('setupError').textContent = deck_error;
            return;
        }
        clearTimeout(timer);
        let opponent_option = $('opponent').value, opponent_slots = opponent_option === 'mirror' ? line.slice() : presets[opponent_option] || randomLine();
        difficulty = $('difficulty').value;
        let first = $('first').value === 'random' ? Math.random() < .5 ? 0 : 1 : Number($('first').value);
        game_state = ENGINE.makeGame({
            lines: [line.slice(), opponent_slots], decks: [{ ...counts }, ENGINE.defaultDeck()], first, seed: Math.floor(Math.random() * 4294967296)
        });
        selected = filter = null;
        actionSearch = '';
        actionType = 'all';
        $('actionSearch').value = '';
        $('setup').hidden = true;
        $('game').hidden = false;
        render();
        schedule();
        window.scrollTo(0, 0);
    }
    function label(card_key) {
        return CARD_DATA[card_key]?.name || 'Face-down equipment';
    }
    function inspect(card_key) {
        selected = card_key;
        if (!card_key || !CARD_DATA[card_key]) {
            $('inspector').innerHTML = '<p class="muted small">Select any visible hero, weapon, equipment or card in your hand.</p>';
            return;
        }
        let card_data = CARD_DATA[card_key];
        $('inspector').innerHTML = `<div class="inspect-body"><img src="${card_data.image}" alt="${esc(card_data.name)}"><div><div class="card-title">${esc(card_data.name)}</div><p class="muted">${esc(card_data.type)}${card_data.element ? ' · ' + esc(card_data.element) : ''}${card_data.atk !== undefined ? ' · ' + card_data.atk + ' ATK / ' + card_data.def + ' DEF' : ''}</p>${card_data.spell ? `<p><strong>Spell:</strong> ${esc(card_data.spell)}</p><p><strong>On-field:</strong> ${esc(card_data.field)}</p>` : `<p>${esc(card_data.effect)}</p>`}</div></div>`;
    }
    function setFilter(f, card_key) {
        filter = filter && JSON.stringify(filter) === JSON.stringify(f) ? null : f;
        actionType = 'all';
        actionSearch = '';
        $('actionSearch').value = '';
        inspect(card_key);
        render();
    }
    function gearButton(gear_card, player_index, slot_index) {
        let hidden = gear_card.hidden && player_index !== 0, gear_button = btn('', () => {
            if (hidden) {
                inspect(null);
                return;
            }
            setFilter({
                kind: 'gear',
                i: player_index,
                j: slot_index,
                id: gear_card.id, k: gear_card.k
            }, gear_card.k);
        }, 'gear' + (gear_card.tap ? ' tapped' : '') + (gear_card.hidden ? ' hidden-gear' : ''));
        gear_button.innerHTML = `<span><span class="icon">${hidden ? 'Ⅲ' : CARD_DATA[gear_card.k].type === 'weapon' ? '⚔' : '◇'}</span> ${esc(hidden ? 'Face-down equipment' : CARD_DATA[gear_card.k].name)}</span><span>${gear_card.tap ? '↷' : gear_card.hidden ? '▧' : ''}</span>`;
        gear_button.title = hidden ? 'Hidden from you' : gear_card.tap ? 'Tapped' : gear_card.hidden ? 'Face down' : 'Face up';
        return gear_button;
    }
    function renderBoard(player_index) {
        let board_element = $(player_index === 0 ? 'playerBoard' : 'enemyBoard');
        board_element.replaceChildren();
        for (let slot_index = 0; slot_index < 3; slot_index++) {
            let hero_card = ENGINE.get(game_state, player_index, slot_index), slot_element = document.createElement('div');
            slot_element.className = 'slot';
            if (filter?.kind === 'hero' && filter.i === player_index && filter.j === slot_index)
                slot_element.classList.add('selected');
            if (!hero_card) {
                slot_element.classList.add('empty');
                slot_element.append(btn('Empty hero slot', () => setFilter({ kind: 'hero', i: player_index, j: slot_index }, null), 'quiet'));
                board_element.append(slot_element);
                continue;
            }
            if (!ENGINE.live(hero_card))
                slot_element.classList.add('ko');
            let card_data = CARD_DATA[hero_card.n], [atk, df] = ENGINE.stats(hero_card), tags = [!ENGINE.live(hero_card) ? ['KO', 'bad'] : hero_card.tap ? ['TAPPED', 'bad'] : ['READY', ''], ...(hero_card.protect ? [['PROTECTED', '']] : []), ...(hero_card.stopped ? [['ATTACK LOCK', 'bad']] : [])];
            let portrait_button = btn('', () => setFilter({ kind: 'hero', i: player_index, j: slot_index }, hero_card.n), 'portrait');
            portrait_button.innerHTML = `<img src="${card_data.image}" alt="${esc(card_data.name)}"><span class="tags">${tags.map(([t, cl]) => `<span class="tag ${cl}">${t}</span>`).join('')}</span><span class="nameplate"><strong>${esc(hero_card.n)}</strong><span class="element">${esc(card_data.element)}</span></span>`;
            portrait_button.title = label(hero_card.n);
            slot_element.append(portrait_button);
            let stats_element = document.createElement('div');
            stats_element.className = 'statbar';
            stats_element.innerHTML = `<div class="stats"><span class="atk" title="Attack">⚔ ${atk}</span><span class="def" title="Defense">⬟ ${df}</span></div><div class="life" aria-label="${hero_card.lp.length} life points">${[0, 1, 2].map(entry => `<span class="heart ${entry < hero_card.lp.length ? '' : 'off'}">${entry < hero_card.lp.length ? (hero_card.known?.[entry] ? esc(hero_card.lp[entry]) : 'Ⅲ') : '·'}</span>`).join('')}</div>`;
            slot_element.append(stats_element);
            let gear_container = document.createElement('div');
            gear_container.className = 'gearbox';
            if (hero_card.w)
                gear_container.append(gearButton(hero_card.w, player_index, slot_index));
            else
                gear_container.innerHTML = '<div class="gear-empty">No weapon</div>';
            for (let gear_card of hero_card.e)
                gear_container.append(gearButton(gear_card, player_index, slot_index));
            if (!hero_card.e.length) {
                let empty_equipment_label = document.createElement('div');
                empty_equipment_label.className = 'gear-empty';
                empty_equipment_label.textContent = 'No equipment';
                gear_container.append(empty_equipment_label);
            }
            slot_element.append(gear_container);
            board_element.append(slot_element);
        }
    }
    function resources(player_index) {
        let player = game_state.p[player_index], resources_element = $(player_index === 0 ? 'playerResources' : 'enemyResources');
        resources_element.replaceChildren();
        let resource_summary = document.createElement('span');
        resource_summary.textContent = `Deck ${player.deck.length} · Hand ${player.hand.length}`;
        resources_element.append(resource_summary, btn(`Grave ${player.grave.length}`, () => zone(player_index, 'grave')), btn(`Removed ${player.ban.length}`, () => zone(player_index, 'ban')));
    }
    function zone(player_index, zone_key) {
        let player = game_state.p[player_index], names = player[zone_key];
        let title = (player_index === 0 ? 'Your' : 'AI') + ' ' + (zone_key === 'grave' ? 'graveyard' : 'removed cards');
        openModal(title, `<div class="modal-cards">${names.map((card_key, slot_index) => `<button data-card="${esc(card_key)}">${esc(CARD_DATA[card_key].name)}</button>`).join('')}</div>${names.length ? '' : '<p>This zone is empty.</p>'}`);
        $('modalBody').querySelectorAll('[data-card]').forEach(card_button => card_button.onclick = () => {
            inspect(card_button.dataset.card);
            $('modal').close();
        });
    }
    function renderHand() {
        let hand_element = $('hand'), player = game_state.p[0];
        hand_element.replaceChildren();
        $('handCount').textContent = `(${player.hand.length})`;
        $('enemyHand').innerHTML = player === game_state.p[1] ? '' : game_state.p[1].hand.map(() => '<span class="tiny-back">Ⅲ</span>').join('');
        if (!player.hand.length) {
            hand_element.innerHTML = '<div class="empty-note">Your hand is empty.</div>';
            return;
        }
        for (let card_key of player.hand) {
            let card_data = CARD_DATA[card_key], hand_button = btn('', () => setFilter({ kind: 'hand', k: card_key }, card_key), 'hand-card' + (filter?.kind === 'hand' && filter.k === card_key ? ' selected' : ''));
            hand_button.title = card_data.name;
            hand_button.innerHTML = `<img src="${card_data.image}" alt=""><span class="hand-label">${esc(card_data.type === 'hero' ? card_key : card_data.name)}<span class="kind">${esc(card_data.type)}${card_data.atk !== undefined ? ' · ' + card_data.atk + '/' + card_data.def : ''}</span></span>`;
            hand_element.append(hand_button);
        }
    }
    const types = {
        visionLife: 'Reveal life card', revive: 'Revive', attack: 'Attack', equip: 'Equip', swap: 'Retreat', heal: 'Healing', spell: 'Spell', copy: 'Spell recursion', reveal: 'Reveal equipment', boost: 'Drake ability', guard: 'Aetrus ability', core: 'Molten Core', battery: 'Arcane Battery', fill: 'Summon', fillLP: 'Choose life cards', drop: 'Discard weapon', life: 'Life point choice', upkeepGear: 'Afreet upkeep', upkeepLP: 'Afreet upkeep', deny: 'Raine response', allow: 'Response', knife: 'Retaliation', discard: 'Discard', fatigue: 'Deck exhausted', pass: 'Pass', end: 'End turn'
    };
    function matchFilter(action, f) {
        if (!f)
            return true;
        if (f.kind === 'hand')
            return action.k === f.k || action.cost === f.k;
        if (f.kind === 'hero') {
            if (action.type === 'visionLife') return action.t === f.i && action.j === f.j;
            if (f.i === 0)
                return action.j === f.j || action.type === 'heal' && action.t === f.j || action.target?.t === 0 && action.target?.j === f.j;
            return action.type === 'attack' && action.t === f.j || action.type === 'core' && action.t === 1 && action.z === f.j || action.type === 'battery' && action.z === f.j || action.target?.t === 1 && action.target?.j === f.j;
        }
        if (f.kind === 'gear')
            return action.g === f.id || action.q === f.id || action.target?.g === f.id || action.type === 'attack' && f.i === 0 && action.j === f.j && action.weapon;
        return true;
    }
    function apply(action) {
        if (!game_state || game_state.phase === 'over')
            return;
        clearTimeout(timer);
        try {
            ENGINE.step(game_state, action);
            ENGINE.audit(game_state);
        }
        catch (event) {
            console.error(event);
            openModal('Engine error', `<p>${esc(event.message)}. Please start a new match and report the log.</p>`);
            return;
        }
        if (game_state.phase === 'choice' || game_state.phase === 'window') {
            filter = null;
            actionType = 'all';
            actionSearch = '';
            $('actionSearch').value = '';
        }
        else if (filter?.kind === 'hand' && !game_state.p[0].hand.includes(filter.k))
            filter = null;
        render();
        schedule();
    }
    function renderActions() {
        let legal = game_state.priority === 0 ? ENGINE.actions(game_state) : [], isChoice = game_state.phase === 'choice', special = legal.filter(action => ['pass', 'end'].includes(action.type)), pool = legal.filter(action => !special.includes(action)), available = [...new Set(pool.map(action => action.type))];
        $('actionType').innerHTML = '<option value="all">All action types</option>' + available.map(t => `<option value="${t}">${esc(types[t] || t)}</option>`).join('');
        if (!available.includes(actionType))
            actionType = 'all';
        $('actionType').value = actionType;
        let filtered = pool.filter(action => (isChoice || matchFilter(action, filter)) && (actionType === 'all' || action.type === actionType) && (!actionSearch || action.label.toLowerCase().includes(actionSearch.toLowerCase())));
        $('actionCount').textContent = game_state.priority === 0 ? `${pool.length} options` : '';
        $('actionTools').hidden = game_state.priority !== 0 || isChoice;
        $('clearFilter').hidden = !filter && !actionSearch && actionType === 'all';
        let list = $('actions');
        list.replaceChildren();
        $('passBar').replaceChildren();
        if (game_state.phase === 'over') {
            list.innerHTML = `<div class="empty-note winner">${game_state.winner === 0 ? 'Victory!' : game_state.winner === 1 ? 'Defeat.' : 'Draw.'} Start another match to try a different strategy.</div>`;
            $('passBar').append(btn('New match', showSetup, 'primary'));
            return;
        }
        if (game_state.priority !== 0) {
            $('prompt').textContent = 'The AI is considering its legal options.';
            list.innerHTML = '<div class="empty-note">Waiting for opponent…</div>';
            return;
        }
        let pending_choice = game_state.choice, top = game_state.stack.at(-1);
        $('prompt').textContent = isChoice ? ({
            fatigue: 'Your deck cannot supply all required draws. Choose a hero to lose a life card.', upkeep: 'Pay Afreet’s upkeep cost.', life: 'Choose one face-down life card. Previously revealed cards are named.', raine: 'You may deny this life-card draw by tapping Raine.', knife: 'You may discard a Throwing Knife in response.', handLimit: 'Discard until your hand contains five cards.', fill: 'Choose cards from your hand to become life points.'
        }[pending_choice.kind] || 'Choose how to resolve the effect.') : game_state.phase === 'window' ? 'Respond to the pending action or pass. Both players passing resolves it.' : 'Select a card or hero to narrow the options. A basic attack ends your turn.';
        if (!filtered.length)
            list.innerHTML = `<div class="empty-note">${filter || actionSearch || actionType !== 'all' ? 'No matching actions. Clear the filter to see all legal moves.' : 'No additional actions available.'}</div>`;
        else {
            let suggestion = AI.choose(ENGINE.view(game_state, 0), legal, difficulty, () => 0);
            for (let legal_action of filtered) {
                let action_button = btn('', () => apply(legal_action), legal_action === suggestion ? 'recommended' : '');
                action_button.innerHTML = `<span class="action-label">${esc(types[legal_action.type] || legal_action.type)}</span>${esc(legal_action.label)}`;
                list.append(action_button);
            }
        }
        for (let legal_action of special)
            $('passBar').append(btn(legal_action.label, () => apply(legal_action), legal_action.type === 'pass' ? 'primary' : 'quiet'));
    }
    function renderLog() {
        let log_element = $('log');
        log_element.innerHTML = game_state.log.slice(-100).reverse().map(log_entry => `<div class="log-entry ${/wins?!|loses 1 LP|Yue enters/.test(log_entry.text) ? 'important' : ''}"><span class="turn">T${log_entry.turn}</span>${esc(log_entry.text)}</div>`).join('');
    }
    function render() {
        if (!game_state)
            return;
        renderBoard(1);
        renderBoard(0);
        resources(0);
        resources(1);
        renderHand();
        $('turnText').textContent = `TURN ${game_state.turnNo} · ${game_state.turn === 0 ? 'YOUR TURN' : 'AI TURN'}`;
        $('status').textContent = game_state.phase === 'over' ? game_state.winner === 0 ? 'You win!' : game_state.winner === 1 ? 'AI wins' : 'Draw' : game_state.priority === 0 ? game_state.phase === 'choice' ? 'Your decision' : game_state.phase === 'window' ? 'Your response' : 'Your move' : 'AI thinking…';
        let t = game_state.stack.at(-1);
        $('pending').textContent = t ? (t.kind === 'attack' ? `${ENGINE.get(game_state, t.i, t.j)?.n || 'Hero'} → ${ENGINE.get(game_state, 1 - t.i, t.t)?.n || 'target'}` : `${t.k} spell pending`) : game_state.phase === 'choice' ? 'Resolving an effect' : game_state.phase === 'window' ? 'Response window' : 'Battlefield';
        renderActions();
        renderLog();
    }
    function schedule() {
        clearTimeout(timer);
        if (!game_state || game_state.phase === 'over')
            return;
        let legal = ENGINE.actions(game_state);
        if (game_state.priority === 1) {
            timer = setTimeout(() => {
                if (!game_state || game_state.priority !== 1 || game_state.phase === 'over')
                    return;
                let entry_list = AI.choose(ENGINE.view(game_state, 1), ENGINE.actions(game_state), difficulty);
                if (entry_list)
                    apply(entry_list);
            }, speed ? 440 : 75);
        }
        else if ($('autoPass').checked && legal.length === 1 && legal[0].type === 'pass') {
            timer = setTimeout(() => {
                if (game_state?.priority === 0 && ENGINE.actions(game_state).length === 1 && ENGINE.actions(game_state)[0].type === 'pass')
                    apply(ENGINE.actions(game_state)[0]);
            }, speed ? 220 : 45);
        }
    }
    function showSetup() {
        if (game_state && game_state.phase !== 'over' && !confirm('Leave the current match and start a new one?'))
            return;
        clearTimeout(timer);
        game_state = null;
        filter = null;
        selected = null;
        $('game').hidden = true;
        $('setup').hidden = false;
        setupRender();
        window.scrollTo(0, 0);
    }
    function openModal(title, body) {
        $('modalTitle').textContent = title;
        $('modalBody').innerHTML = body;
        if (!$('modal').open)
            $('modal').showModal();
    }
    const rules = `<h3>Objective</h3><p>Choose 3 non-Mythic heroes. Each starts with 3 face-down life cards. You lose when no living heroes remain. You start with an empty hand and draw two cards per turn. A deck contains 40–45 cards, at most 3 of each card and 1 Yue.</p><h3>Actions and combat</h3><p>Equip one weapon and up to two equipment per hero. Weapon attacks tap the weapon and do not end the turn. Basic attacks tap the hero and end the turn after resolution. A tapped hero cannot declare attacks. The first player cannot attack on the first turn. Damage greater than defense removes one LP, drawn into its controller’s hand; equal or lower attack deals no damage. Damage does not accumulate.</p><h3>Responses</h3><p>Spells and eligible on-field abilities can be used on either turn. A response window opens after actions; pass twice to resolve the pending spell or attack. Aetrus can negate the pending spell. An untapped Drake can boost a declared attack, but cannot boost his own basic attack after tapping to attack. An untapped Aetrus can guard himself or another defending ally. Yosele’s spell prevents the next damage that would remove a life card. Reveal face-down equipment when useful; its bonuses apply once revealed. A life-point loss can trigger Raine and Throwing Knife. The engine offers legal choices in the action panel.</p><h3>Latest healing balance</h3><p>Chiharu (3/1) taps and discards a card to heal a living hero at 1 or 2 LP on either turn. Yosele (1/3) can heal himself at 1 LP only during his controller’s turn. Healing moves the top deck card into the target’s life cards.</p><h3>Retreat and replacement</h3><p>Once each turn, discard a card to swap an untapped, living non-Mythic hero with a different hero in your hand. All life cards, weapon and equipment stay in the slot; the outgoing hero returns to your hand. Yue summons onto a 1-LP hero by his spell, destroying gear and converting the replaced hero into a life card. When Yue is knocked out, he shuffles into the deck and leaves an empty slot. Fill an empty slot with a hero and 1–3 cards from hand as LP.</p><h3>End of turn</h3><p>Discard down to five cards. For each missing start-of-turn deck draw, draw a life card instead. Afreet pays upkeep only if he did not deal combat damage this turn. Heart-Shaped Locket heals a living hero on equip or can be discarded from hand to revive a knocked-out hero. At the start of your turn your heroes and gear untap.</p><h3>Prototype timing conventions</h3><p>Spells and attacks use a last-in-first-out response stack. Most equipment and field abilities resolve immediately; full nested effect negation (especially Drake against an activated equipment effect) is not yet implemented. Targeted effects recheck the slot or equipment at resolution. Graveyard copying follows the same-name restriction and excludes Yue. Passive buffs from hidden equipment apply only after reveal. A player may deny their opponent’s life card with Raine, not their own. This is a playtest build, not a final tournament ruling engine.</p>`;
    $('rulesButton').onclick = () => openModal('How to play', rules);
    $('setupButton').onclick = showSetup;
    $('modalClose').onclick = () => $('modal').close();
    $('deckToggle').onclick = () => {
        $('deckBuilder').hidden = !$('deckBuilder').hidden;
        $('deckToggle').textContent = $('deckBuilder').hidden ? 'Customize deck' : 'Hide deck builder';
    };
    $('resetDeck').onclick = () => {
        counts = ENGINE.defaultDeck();
        setupRender();
    };
    $('start').onclick = start;
    $('actionSearch').oninput = event => {
        actionSearch = event.target.value;
        renderActions();
    };
    $('actionType').onchange = event => {
        actionType = event.target.value;
        renderActions();
    };
    $('clearFilter').onclick = () => {
        filter = null;
        actionType = 'all';
        actionSearch = '';
        $('actionSearch').value = '';
        render();
    };
    $('closeInspect').onclick = () => inspect(null);
    $('speed').onclick = () => {
        speed = 1 - speed;
        $('speed').textContent = 'AI speed: ' + (speed ? 'slow' : 'fast');
        schedule();
    };
    $('autoPass').onchange = schedule;
    $('exportLog').onclick = () => {
        if (!game_state)
            return;
        let text = game_state.log.map(l => `Turn ${l.turn}: ${l.text}`).join('\n');
        let entry_list = document.createElement('a');
        entry_list.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
        entry_list.download = 'three-heroes-match.txt';
        entry_list.click();
        setTimeout(() => URL.revokeObjectURL(entry_list.href), 1000);
    };
    setupRender();
})();

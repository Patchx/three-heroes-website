// Progressive enhancement: the complete catalog is visible without JavaScript.
const search_area = document.querySelector('.search-area');
const card_search = document.querySelector('#card-search');
const search_count = document.querySelector('#search-count');
const sections = [...document.querySelectorAll('.catalog-section')];
const cards = [...document.querySelectorAll('.catalog-card')];
function normalizeText(value) {
    return value.toLowerCase().normalize('NFKD').replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
const searchable_cards = cards.map(card => ({ card, text: normalizeText(card.textContent + ' ' + card.closest('.catalog-section').querySelector('h2').textContent) }));
function filterCards() {
    const terms = normalizeText(card_search.value).split(' ').filter(Boolean);
    let visible_count = 0;
    for (const { card, text } of searchable_cards) {
        const matches = terms.every(term => text.includes(term));
        card.hidden = !matches;
        if (matches)
            visible_count++;
    }
    for (const section of sections) {
        section.querySelector('.section-empty').hidden = !!section.querySelector('.catalog-card:not([hidden])');
    }
    search_count.textContent = terms.length ? `${visible_count} of ${cards.length} cards` : `${cards.length} cards`;
}
search_area.hidden = false;
card_search.addEventListener('input', filterCards);

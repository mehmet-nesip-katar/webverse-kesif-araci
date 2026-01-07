// ==================== CONFIGURATION ====================
const GEMINI_API_KEY = 'AIzaSyBXHd_J1e9abxbKrpz6U2VQa0P09Pj07DU';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';

// ==================== STATE ====================
let allWebsites = [];
let filteredWebsites = [];
let favorites = JSON.parse(localStorage.getItem('favorites')) || [];
let currentFilter = 'all';
let pendingFavorite = null;

// ==================== DOM ELEMENTS ====================
const elements = {
    searchInput: document.getElementById('searchInput'),
    aiSearchBtn: document.getElementById('aiSearchBtn'),
    randomBtn: document.getElementById('randomBtn'),
    favoritesBtn: document.getElementById('favoritesBtn'),
    websitesGrid: document.getElementById('websitesGrid'),
    loadingSpinner: document.getElementById('loadingSpinner'),
    noResults: document.getElementById('noResults'),
    favCount: document.getElementById('favCount'),
    allCount: document.getElementById('allCount'),
    favTabCount: document.getElementById('favTabCount'),
    aiResults: document.getElementById('aiResults'),
    aiResultsContent: document.getElementById('aiResultsContent'),
    closeAiResults: document.getElementById('closeAiResults'),
    favoritesModal: document.getElementById('favoritesModal'),
    closeFavModal: document.getElementById('closeFavModal'),
    favoritesContent: document.getElementById('favoritesContent'),
    favSearchInput: document.getElementById('favSearchInput'),
    addFavModal: document.getElementById('addFavModal'),
    toast: document.getElementById('toast')
};

// ==================== INITIALIZATION ====================
async function init() {
    try {
        const response = await fetch('websites.json');
        allWebsites = await response.json();
        filteredWebsites = [...allWebsites];

        updateCounts();
        renderWebsites();
        hideLoading();
        setupEventListeners();

        showToast('✨ ' + allWebsites.length + ' site yüklendi!');
    } catch (error) {
        console.error('Error loading websites:', error);
        hideLoading();
        showToast('❌ Siteler yüklenirken hata oluştu');
    }
}

function setupEventListeners() {
    // Search
    elements.searchInput.addEventListener('input', debounce(handleSearch, 300));
    elements.aiSearchBtn.addEventListener('click', handleAISearch);

    // Controls
    elements.randomBtn.addEventListener('click', handleRandom);
    elements.favoritesBtn.addEventListener('click', openFavoritesModal);

    // AI Results
    elements.closeAiResults.addEventListener('click', closeAIResults);

    // Favorites Modal
    elements.closeFavModal.addEventListener('click', closeFavoritesModal);
    elements.favoritesModal.querySelector('.modal-overlay').addEventListener('click', closeFavoritesModal);
    elements.favSearchInput.addEventListener('input', debounce(handleFavSearch, 300));

    // Add Favorite Modal
    elements.addFavModal.querySelector('.modal-overlay').addEventListener('click', closeAddFavModal);

    // Filter tabs
    document.querySelectorAll('.filter-btn').forEach(tab => {
        tab.addEventListener('click', () => handleFilterChange(tab.dataset.filter));
    });

    // Enter key for AI search
    elements.searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && e.shiftKey) {
            handleAISearch();
        }
    });
}

// ==================== SEARCH & FILTER ====================
function handleSearch() {
    const query = elements.searchInput.value.toLowerCase().trim();

    if (!query) {
        filteredWebsites = currentFilter === 'favorites'
            ? getFavoritedWebsites()
            : [...allWebsites];
        renderWebsites();
        return;
    }

    const baseWebsites = currentFilter === 'favorites'
        ? getFavoritedWebsites()
        : [...allWebsites];

    filteredWebsites = baseWebsites.filter(site => {
        const searchText = `${site.name} ${site.description} ${site.url}`.toLowerCase();
        return searchText.includes(query);
    });

    renderWebsites();
}

async function handleAISearch() {
    const query = elements.searchInput.value.trim();

    if (!query) {
        showToast('⚠️ Lütfen bir arama terimi girin');
        return;
    }

    elements.aiSearchBtn.disabled = true;
    elements.aiSearchBtn.innerHTML = '<div class="spinner" style="width:16px;height:16px;border-width:2px;"></div> Düşünüyor...';

    try {
        // Create a detailed list of websites for AI to analyze
        const websiteList = allWebsites.slice(0, 200).map(s =>
            `- ${s.name}: ${s.description.substring(0, 120)}... (${s.url})`
        ).join('\n');

        const prompt = `Kullanıcı "${query}" hakkında web siteleri arıyor.

Elimizde toplam ${allWebsites.length} website var. İşte örnek bazı siteler:

${websiteList}

**GÖREVIN:**
1. Bu siteler arasından "${query}" sorgusuyla EN İLGİLİ olanları (isim, açıklama veya URL'den) tespit et
2. 5-10 tane uygun site seç
3. Her site için:
   - Site adını yaz
   - NEDEN bu sorguyla ilgili olduğunu KISA (1-2 cümle) açıkla
   - Nasıl kullanılabileceğini belirt

**FORMAT:**
Markdown liste formatında yaz. Örnek:

**📚 Site1**
Açıklama: ...

**🎨 Site2
Açıklama: ...

ÖNEMLİ: Sadece elimizde OLAN siteleri öner. Genel kategoriler değil, GERÇEK site önerileri yap.
Yanıt TÜRKÇE olsun ve kullanıcıya yardımcı olsun.`;

        const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    temperature: 0.7,
                    maxOutputTokens: 2048,
                }
            })
        });

        const data = await response.json();

        if (data.candidates && data.candidates[0]) {
            const aiResponse = data.candidates[0].content.parts[0].text;

            // Store AI response but don't display yet
            window.lastAIResponse = aiResponse;

            // Extract site names from AI response and filter cards
            const recommendedSites = extractSiteNamesFromAI(aiResponse);
            filterBySiteNames(recommendedSites);

            // Show button to view AI analysis
            showAIAnalysisButton();
        } else {
            throw new Error('No response from AI');
        }

    } catch (error) {
        console.error('AI Search error:', error);
        showToast('❌ AI araması başarısız oldu. Normal arama kullanılıyor...');
        handleSearch();
    } finally {
        elements.aiSearchBtn.disabled = false;
        elements.aiSearchBtn.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M8 1L10 6H15L11 9L13 15L8 11L3 15L5 9L1 6H6L8 1Z" fill="currentColor"/>
            </svg>
            AI Ara
        `;
    }
}

function displayAIResults(text) {
    // Convert markdown-like text to HTML
    let html = text
        .replace(/#{3} (.*)/g, '<h3>$1</h3>')
        .replace(/#{2} (.*)/g, '<h2>$1</h2>')
        .replace(/#{1} (.*)/g, '<h2>$1</h2>')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/^\d+\. (.*)/gm, '<li>$1</li>')
        .replace(/^- (.*)/gm, '<li>$1</li>')
        .replace(/\n\n/g, '</p><p>')
        .replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

    html = '<p>' + html + '</p>';

    elements.aiResultsContent.innerHTML = html;
    elements.aiResults.classList.remove('hidden');

    // Scroll to AI results
    elements.aiResults.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function closeAIResults() {
    elements.aiResults.classList.add('hidden');
}

function showAIAnalysisButton() {
    const button = document.createElement('div');
    button.className = 'ai-analysis-btn';
    button.innerHTML = `
        <button onclick="showAIAnalysis()" class="view-analysis-btn">
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
                <path d="M8 1L10 6H15L11 9L13 15L8 11L3 15L5 9L1 6H6L8 1Z" fill="currentColor"/>
            </svg>
            AI Analizini Gör (${getAISiteCount()} öneri)
        </button>
    `;

    // Remove old button if exists
    const oldBtn = document.querySelector('.ai-analysis-btn');
    if (oldBtn) oldBtn.remove();

    // Insert after search bar
    const searchSection = document.querySelector('.search-section .container');
    searchSection.insertBefore(button, searchSection.querySelector('.filters'));
}

function showAIAnalysis() {
    if (window.lastAIResponse) {
        displayAIResults(window.lastAIResponse);
    }
}

function getAISiteCount() {
    if (!window.lastAIResponse) return 0;
    const matches = window.lastAIResponse.match(/\*\*[^*]+\*\*/g);
    return matches ? matches.length : 0;
}

function extractSiteNamesFromAI(aiResponse) {
    // Extract site names from AI response (they're in **bold**)
    const siteMatches = aiResponse.match(/\*\*[^*]+\*\*/g);
    if (!siteMatches) return [];

    return siteMatches.map(match => {
        // Remove ** and emojis
        let name = match.replace(/\*\*/g, '').trim();
        name = name.replace(/[\u{1F300}-\u{1F9FF}]/gu, '').trim();
        return name.toLowerCase();
    });
}

function filterBySiteNames(siteNames) {
    if (siteNames.length === 0) {
        handleSearch();
        return;
    }

    // Filter websites that match AI recommendations
    filteredWebsites = allWebsites.filter(site => {
        const siteName = site.name.toLowerCase();
        const siteUrl = site.url.toLowerCase();

        return siteNames.some(name =>
            siteName.includes(name) ||
            name.includes(siteName) ||
            siteUrl.includes(name)
        );
    });

    renderWebsites();
    showToast(`🎯 ${filteredWebsites.length} AI önerisi gösteriliyor`);
}

function resetToHome() {
    // Clear search
    elements.searchInput.value = '';

    // Close AI results
    closeAIResults();

    // Remove AI analysis button if exists
    const aiBtn = document.querySelector('.ai-analysis-btn');
    if (aiBtn) aiBtn.remove();

    // Reset to "all" filter
    currentFilter = 'all';
    document.querySelectorAll('.filter-btn').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.filter === 'all');
    });

    // Show all websites
    filteredWebsites = [...allWebsites];
    renderWebsites();

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });

    showToast('🏠 Anasayfaya dönüldü');
}

function handleFilterChange(filter) {
    currentFilter = filter;

    // Update active tab
    document.querySelectorAll('.filter-btn').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.filter === filter);
    });

    // Filter websites
    if (filter === 'favorites') {
        filteredWebsites = getFavoritedWebsites();
    } else {
        filteredWebsites = [...allWebsites];
    }

    // Re-apply search if exists
    if (elements.searchInput.value.trim()) {
        handleSearch();
    } else {
        renderWebsites();
    }
}

function handleRandom() {
    if (allWebsites.length === 0) return;

    // Animate button
    elements.randomBtn.style.transform = 'rotate(360deg)';
    setTimeout(() => {
        elements.randomBtn.style.transform = '';
    }, 300);

    // Get random sites
    const randomSites = [];
    const usedIndices = new Set();
    const count = Math.min(6, allWebsites.length);

    while (randomSites.length < count) {
        const index = Math.floor(Math.random() * allWebsites.length);
        if (!usedIndices.has(index)) {
            usedIndices.add(index);
            randomSites.push(allWebsites[index]);
        }
    }

    filteredWebsites = randomSites;
    renderWebsites();

    showToast('🎲 ' + count + ' rastgele site gösteriliyor');

    // Scroll to grid
    elements.websitesGrid.scrollIntoView({ behavior: 'smooth' });
}

// ==================== RENDER ====================
function renderWebsites() {
    elements.websitesGrid.innerHTML = '';

    if (filteredWebsites.length === 0) {
        elements.noResults.classList.remove('hidden');
        return;
    }

    elements.noResults.classList.add('hidden');

    // Remove duplicate domains for display (keep first occurrence)
    const seenDomains = new Set();
    const uniqueForDisplay = filteredWebsites.filter(site => {
        const domain = getDomain(site.url);
        if (seenDomains.has(domain)) {
            return false;
        }
        seenDomains.add(domain);
        return true;
    });

    uniqueForDisplay.forEach(site => {
        const card = createWebsiteCard(site);
        elements.websitesGrid.appendChild(card);
    });
}

function createWebsiteCard(site) {
    const card = document.createElement('div');
    card.className = 'site-card';

    const isFavorite = favorites.some(fav => fav.url === site.url);
    const favIcon = isFavorite
        ? '<path d="M10 3.5L11.5 8.5H16.5L12.5 11.5L14 16.5L10 13.5L6 16.5L7.5 11.5L3.5 8.5H8.5L10 3.5Z" fill="currentColor"/>'
        : '<path d="M10 3.5L11.5 8.5H16.5L12.5 11.5L14 16.5L10 13.5L6 16.5L7.5 11.5L3.5 8.5H8.5L10 3.5Z" stroke="currentColor" stroke-width="1.5"/>';

    // Generate simple Turkish summary
    const summary = generateSummary(site);

    // Create Reddit link if author exists
    const redditLink = site.author && site.author !== '[deleted]'
        ? `https://www.reddit.com/user/${site.author}`
        : null;

    card.innerHTML = `
        <div class="card-header">
            <div>
                <h3 class="card-title">${escapeHtml(site.name)}</h3>
                <a href="${escapeHtml(site.url)}" target="_blank" rel="noopener" class="card-url">
                    ${getDomain(site.url)} ↗
                </a>
            </div>
        </div>
        ${summary ? `<div class="card-summary">${escapeHtml(summary)}</div>` : ''}
        <p class="card-description">${escapeHtml(site.description.substring(0, 150))}${site.description.length > 150 ? '...' : ''}</p>
        <div class="card-footer">
            <div class="card-meta">
                ${redditLink ? `<a href="${redditLink}" target="_blank" rel="noopener">Reddit →</a>` : '<span>Reddit</span>'}
            </div>
            <div class="card-actions">
                <button class="icon-btn favorite-btn ${isFavorite ? 'active' : ''}" 
                        onclick="toggleFavorite('${escapeHtml(site.url)}')"
                        title="Favorilere ekle">
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                        ${favIcon}
                    </svg>
                </button>
                <button class="icon-btn" onclick="copyLink('${escapeHtml(site.url)}')" title="Linki kopyala">
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                        <rect x="3" y="3" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.5"/>
                        <path d="M7 7V5C7 3.89543 7.89543 3 9 3H15C16.1046 3 17 3.89543 17 5V11C17 12.1046 16.1046 13 15 13H13" stroke="currentColor" stroke-width="1.5"/>
                    </svg>
                </button>
                <button class="icon-btn" onclick="window.open('${escapeHtml(site.url)}', '_blank')" title="Siteye git">
                    <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                        <path d="M5 10L15 10M15 10L10 5M15 10L10 15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
            </div>
        </div>
    `;

    return card;
}

// Generate Turkish summary based on description
function generateSummary(site) {
    const desc = site.description.toLowerCase();
    const name = site.name.toLowerCase();

    // Simple keyword-based Turkish descriptions
    const keywords = {
        'design|color|illustration|font|figma|photoshop': '🎨 Tasarım ve yaratıcılık araçları',
        'code|programming|developer|github|tutorial': '💻 Programlama ve geliştirme kaynakları',
        'book|read|library|text|ebook': '📚 Okuma ve kitap kaynakları',
        'video|movie|stream|watch|film': '🎬 Video ve film platformu',
        'music|radio|sound|audio|listen': '🎵 Müzik ve ses platformu',
        'game|play|gaming': '🎮 Oyun kaynağı',
        'learn|education|course|study|university': '🎓 Eğitim ve öğrenme platformu',
        'weather|forecast|climate': '🌤 Hava durumu servisi',
        'map|location|navigation|travel': '🗺 Harita ve navigasyon aracı',
        'translate|language|dictionary': '🌍 Çeviri ve dil öğrenme',
        'email|mail|temporary': '📧 Email ve iletişim aracı',
        'search|find|discover': '🔍 Arama ve keşif aracı',
        'password|security|privacy': '🔐 Güvenlik ve gizlilik aracı',
        'news|article|information': '📰 Haber ve bilgi kaynağı',
        'shop|buy|price|amazon': '🛍 Alışveriş ve fiyat takip',
        'photo|image|picture': '📷 Fotoğraf ve görsel araçları',
        'free|download|open source': '✨ Ücretsiz açık kaynak',
        'tool|utility|calculate': '🔧 Pratik araç ve hesaplayıcı'
    };

    for (const [pattern, summary] of Object.entries(keywords)) {
        const regex = new RegExp(pattern, 'i');
        if (regex.test(desc) || regex.test(name)) {
            return summary;
        }
    }

    // Default fallback
    return '🌐 Kullanışlı web aracı';
}


// ==================== FAVORITES ====================
function toggleFavorite(url) {
    const site = allWebsites.find(s => s.url === url);
    if (!site) return;

    const existingIndex = favorites.findIndex(fav => fav.url === url);

    if (existingIndex >= 0) {
        // Remove from favorites
        favorites.splice(existingIndex, 1);
        saveFavorites();
        updateCounts();
        renderWebsites();
        showToast('💔 Favorilerden kaldırıldı');
    } else {
        // Add to favorites - open modal for tags
        pendingFavorite = site;
        openAddFavModal();
    }
}

function openAddFavModal() {
    if (!pendingFavorite) return;

    document.getElementById('favSiteName').value = pendingFavorite.name;
    document.getElementById('favTags').value = '';
    document.getElementById('favNotes').value = '';

    elements.addFavModal.classList.remove('hidden');
}

function closeAddFavModal() {
    elements.addFavModal.classList.add('hidden');
    pendingFavorite = null;
}

function saveFavorite() {
    if (!pendingFavorite) return;

    const tags = document.getElementById('favTags').value
        .split(',')
        .map(tag => tag.trim())
        .filter(tag => tag);

    const notes = document.getElementById('favNotes').value.trim();

    favorites.push({
        ...pendingFavorite,
        tags,
        notes,
        addedAt: Date.now()
    });

    saveFavorites();
    updateCounts();
    renderWebsites();
    closeAddFavModal();

    showToast('⭐ Favorilere eklendi!');
}

function removeFavorite(url) {
    const index = favorites.findIndex(fav => fav.url === url);
    if (index >= 0) {
        favorites.splice(index, 1);
        saveFavorites();
        updateCounts();
        renderFavorites();
        renderWebsites();
        showToast('💔 Favorilerden kaldırıldı');
    }
}

function saveFavorites() {
    localStorage.setItem('favorites', JSON.stringify(favorites));
}

function getFavoritedWebsites() {
    return allWebsites.filter(site =>
        favorites.some(fav => fav.url === site.url)
    );
}

function openFavoritesModal() {
    elements.favoritesModal.classList.remove('hidden');
    renderFavorites();
}

function closeFavoritesModal() {
    elements.favoritesModal.classList.add('hidden');
}

function renderFavorites(filtered = null) {
    const toRender = filtered || favorites;

    if (toRender.length === 0) {
        elements.favoritesContent.innerHTML = `
            <div class="no-results">
                <p>Henüz favori yok</p>
            </div>
        `;
        return;
    }

    elements.favoritesContent.innerHTML = toRender
        .sort((a, b) => b.addedAt - a.addedAt)
        .map(fav => `
            <div class="fav-item">
                <div class="fav-title">${escapeHtml(fav.name)}</div>
                <a href="${escapeHtml(fav.url)}" target="_blank" class="card-url">
                    ${getDomain(fav.url)} ↗
                </a>
                ${fav.tags && fav.tags.length > 0 ? `
                    <div class="fav-tags">
                        ${fav.tags.map(tag => `<span class="tag">#${escapeHtml(tag)}</span>`).join('')}
                    </div>
                ` : ''}
                ${fav.notes ? `
                    <div class="fav-notes">💭 ${escapeHtml(fav.notes)}</div>
                ` : ''}
                <div class="fav-actions">
                    <button class="icon-btn" onclick="copyLink('${escapeHtml(fav.url)}')" title="Linki kopyala">
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                            <rect x="3" y="3" width="10" height="10" rx="1" stroke="currentColor" stroke-width="1.5"/>
                            <path d="M7 7V5C7 3.89543 7.89543 3 9 3H15C16.1046 3 17 3.89543 17 5V11C17 12.1046 16.1046 13 15 13H13" stroke="currentColor" stroke-width="1.5"/>
                        </svg>
                    </button>
                    <button class="icon-btn" onclick="window.open('${escapeHtml(fav.url)}', '_blank')" title="Siteye git">
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                            <path d="M5 10L15 10M15 10L10 5M15 10L10 15" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                    <button class="icon-btn" style="color: var(--danger);" onclick="removeFavorite('${escapeHtml(fav.url)}')" title="Favorilerden kaldır">
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                            <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                        </svg>
                    </button>
                </div>
            </div>
        `).join('');
}

function handleFavSearch() {
    const query = elements.favSearchInput.value.toLowerCase().trim();

    if (!query) {
        renderFavorites();
        return;
    }

    const filtered = favorites.filter(fav => {
        const searchText = `${fav.name} ${fav.description} ${fav.url} ${fav.notes} ${fav.tags.join(' ')}`.toLowerCase();
        return searchText.includes(query);
    });

    renderFavorites(filtered);
}

// ==================== UTILITIES ====================
function updateCounts() {
    elements.favCount.textContent = favorites.length;
    elements.favTabCount.textContent = favorites.length;
    elements.allCount.textContent = allWebsites.length;
}

function hideLoading() {
    elements.loadingSpinner.classList.add('hidden');
}

function showToast(message, duration = 3000) {
    elements.toast.textContent = message;
    elements.toast.classList.remove('hidden');

    setTimeout(() => {
        elements.toast.classList.add('hidden');
    }, duration);
}

function copyLink(url) {
    navigator.clipboard.writeText(url).then(() => {
        showToast('📋 Link kopyalandı!');
    }).catch(err => {
        console.error('Copy failed:', err);
        showToast('❌ Kopyalama başarısız');
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getDomain(url) {
    try {
        const urlObj = new URL(url);
        return urlObj.hostname.replace('www.', '');
    } catch {
        return url;
    }
}

function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// ==================== START APP ====================
init();

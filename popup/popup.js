/**
 * notemaker Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
    const treeView = document.getElementById('treeView');
    const loading = document.getElementById('loading');
    const emptyState = document.getElementById('emptyState');
    const searchInput = document.getElementById('searchInput');

    // Stats elements
    const subjectCount = document.getElementById('subjectCount');
    const topicCount = document.getElementById('topicCount');
    const noteCount = document.getElementById('noteCount');

    // Button handlers
    document.getElementById('openNotebook').onclick = openNotebook;
    document.getElementById('openFullBtn').onclick = openNotebook;
    document.getElementById('refreshBtn').onclick = loadData;

    // Search handler
    let searchTimeout;
    searchInput.oninput = () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => filterTree(searchInput.value), 300);
    };

    async function loadData() {
        loading.style.display = 'block';
        treeView.innerHTML = '';
        emptyState.style.display = 'none';

        try {
            // Load data from chrome.storage.local
            const subjects = await notemakerDB.subjects.getAll();
            const topics = await notemakerDB.topics.getAll();
            const highlights = await notemakerDB.highlights.getAll();

            console.log('[notemaker Popup] Loaded data:', {
                subjects: subjects.length,
                topics: topics.length,
                highlights: highlights.length,
                highlightsData: highlights.map(h => ({ id: h.id, subjectId: h.subjectId, text: h.selectedText?.substring(0, 30) }))
            });

            // Update stats
            subjectCount.textContent = subjects.length;
            topicCount.textContent = topics.length;
            noteCount.textContent = highlights.length;

            loading.style.display = 'none';

            if (subjects.length === 0) {
                emptyState.style.display = 'block';
                return;
            }

            // Build tree
            for (const subject of subjects) {
                const subjectTopics = topics.filter(t => t.subjectId == subject.id);
                const subjectNotes = highlights.filter(h => h.subjectId == subject.id);
                console.log('[notemaker Popup] Subject:', subject.name, 'ID:', subject.id, 'Notes:', subjectNotes.length);

                const subjectEl = document.createElement('div');
                subjectEl.className = 'tree-subject';
                subjectEl.dataset.subjectId = subject.id;

                subjectEl.innerHTML = `
          <div class="tree-subject-header">
            <div class="subject-color" style="background:${subject.color || '#4a9eff'}"></div>
            <span class="subject-name">${escapeHtml(subject.name)}</span>
            <span class="subject-count">${subjectNotes.length}</span>
            <span class="tree-expand">▶</span>
          </div>
          <div class="tree-topics"></div>
        `;

                const topicsContainer = subjectEl.querySelector('.tree-topics');

                for (const topic of subjectTopics) {
                    const topicNotes = highlights.filter(h => h.topicId == topic.id);

                    const topicEl = document.createElement('div');
                    topicEl.className = 'tree-topic';
                    topicEl.dataset.topicId = topic.id;
                    topicEl.innerHTML = `
            <span class="topic-name">${escapeHtml(topic.name)} (${topicNotes.length})</span>
            <div class="tree-notes"></div>
          `;

                    const notesContainer = topicEl.querySelector('.tree-notes');

                    for (const note of topicNotes.slice(0, 5)) { // Show max 5 in popup
                        const noteEl = document.createElement('div');
                        noteEl.className = 'tree-note';
                        noteEl.dataset.noteId = note.id;
                        noteEl.innerHTML = `
              <span class="note-text">${escapeHtml(note.selectedText.substring(0, 60))}${note.selectedText.length > 60 ? '...' : ''}</span>
              <div class="note-meta">
                <span>${formatDate(note.timestamp)}</span>
                ${note.tags.length ? `<span>🏷️ ${note.tags.length}</span>` : ''}
              </div>
            `;

                        noteEl.onclick = (e) => {
                            e.stopPropagation();
                            if (note.url) {
                                chrome.tabs.create({ url: note.url });
                            }
                        };

                        notesContainer.appendChild(noteEl);
                    }

                    if (topicNotes.length > 5) {
                        const moreEl = document.createElement('div');
                        moreEl.className = 'tree-note';
                        moreEl.style.textAlign = 'center';
                        moreEl.style.color = '#4a9eff';
                        moreEl.textContent = `+ ${topicNotes.length - 5} more...`;
                        moreEl.onclick = openNotebook;
                        notesContainer.appendChild(moreEl);
                    }

                    topicEl.onclick = (e) => {
                        if (e.target.classList.contains('tree-note')) return;
                        topicEl.classList.toggle('expanded');
                    };

                    topicsContainer.appendChild(topicEl);
                }

                // Toggle subject expand
                subjectEl.querySelector('.tree-subject-header').onclick = () => {
                    subjectEl.classList.toggle('expanded');
                };

                treeView.appendChild(subjectEl);
            }

        } catch (error) {
            console.error('Error loading data:', error);
            loading.textContent = 'Error loading data';
        }
    }

    function filterTree(query) {
        const subjects = treeView.querySelectorAll('.tree-subject');
        const lowerQuery = query.toLowerCase();

        subjects.forEach(subject => {
            const topics = subject.querySelectorAll('.tree-topic');
            let subjectVisible = false;

            topics.forEach(topic => {
                const notes = topic.querySelectorAll('.tree-note');
                let topicVisible = false;

                notes.forEach(note => {
                    const text = note.textContent.toLowerCase();
                    const visible = !query || text.includes(lowerQuery);
                    note.style.display = visible ? 'block' : 'none';
                    if (visible) topicVisible = true;
                });

                const topicName = topic.querySelector('.topic-name').textContent.toLowerCase();
                if (!query || topicName.includes(lowerQuery)) topicVisible = true;

                topic.style.display = topicVisible ? 'block' : 'none';
                if (topicVisible) subjectVisible = true;
            });

            const subjectName = subject.querySelector('.subject-name').textContent.toLowerCase();
            if (!query || subjectName.includes(lowerQuery)) subjectVisible = true;

            subject.style.display = subjectVisible ? 'block' : 'none';

            // Auto-expand when searching
            if (query && subjectVisible) {
                subject.classList.add('expanded');
                topics.forEach(t => { if (t.style.display !== 'none') t.classList.add('expanded'); });
            }
        });
    }

    function openNotebook() {
        chrome.runtime.openOptionsPage();
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatDate(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;

        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
        if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;

        return date.toLocaleDateString();
    }

    // Initial load
    loadData();
});

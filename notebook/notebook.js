/**
 * notemaker Notebook (Options Page) Script
 */

document.addEventListener('DOMContentLoaded', () => {
    // State
    let selectedSubjectId = null;
    let selectedTopicId = null;
    let selectedSubjectColor = '#4a9eff';

    // Elements
    const subjectsList = document.getElementById('subjectsList');
    const topicsList = document.getElementById('topicsList');
    const topicsPanel = document.getElementById('topicsPanel');
    const topicsPanelTitle = document.getElementById('topicsPanelTitle');
    const addTopicBtn = document.getElementById('addTopicBtn');
    const mainTitle = document.getElementById('mainTitle');
    const notesList = document.getElementById('notesList');
    const notesEmpty = document.getElementById('notesEmpty');
    const videoSection = document.getElementById('videoSection');
    const videoGrid = document.getElementById('videoGrid');
    const globalSearch = document.getElementById('globalSearch');

    // Modal Elements
    const subjectModal = document.getElementById('subjectModal');
    const topicModal = document.getElementById('topicModal');
    const importModal = document.getElementById('importModal');

    // Initialize
    loadSubjects();
    setupEventListeners();

    function setupEventListeners() {
        // Add Subject
        document.getElementById('addSubjectBtn').onclick = () => showModal('subjectModal');
        document.getElementById('saveSubjectBtn').onclick = saveSubject;

        // Add Topic
        document.getElementById('addTopicBtn').onclick = () => showModal('topicModal');
        document.getElementById('saveTopicBtn').onclick = saveTopic;

        // Color options
        document.querySelectorAll('#subjectColorOptions .color-option').forEach(opt => {
            opt.onclick = () => {
                document.querySelectorAll('#subjectColorOptions .color-option').forEach(o => o.classList.remove('selected'));
                opt.classList.add('selected');
                selectedSubjectColor = opt.dataset.color;
            };
        });

        // Modal close buttons
        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.onclick = () => hideModal(btn.dataset.close);
        });

        // Click outside modal to close
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.onclick = (e) => {
                if (e.target === overlay) overlay.classList.remove('active');
            };
        });

        // Export
        document.getElementById('exportBtn').onclick = exportData;

        // Import
        document.getElementById('importBtn').onclick = () => document.getElementById('importFile').click();
        document.getElementById('importFile').onchange = handleImportFile;
        document.getElementById('importReplace').onclick = () => importData(false);
        document.getElementById('importMerge').onclick = () => importData(true);

        // Global Search
        let searchTimeout;
        globalSearch.oninput = () => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => globalSearch.value ? performSearch(globalSearch.value) : loadSubjects(), 300);
        };
    }

    // ===================
    // SUBJECTS
    // ===================

    async function loadSubjects() {
        console.log('[notemaker Notebook] Loading subjects...');
        try {
            const subjects = await notemakerDB.subjects.getAll();
            console.log('[notemaker Notebook] Found subjects:', subjects.length, subjects);
            subjectsList.innerHTML = '';

            if (subjects.length === 0) {
                subjectsList.innerHTML = '<div class="empty-panel"><p>No subjects yet</p></div>';
                return;
            }

            for (const subject of subjects) {
                const highlights = await notemakerDB.highlights.getBySubject(subject.id);
                console.log('[notemaker Notebook] Subject:', subject.name, 'ID:', subject.id, 'Highlights:', highlights.length);

                const card = document.createElement('div');
                card.className = 'subject-card' + (subject.id === selectedSubjectId ? ' active' : '');
                card.dataset.id = subject.id;

                card.innerHTML = `
        <div class="subject-color-dot" style="background:${subject.color || '#4a9eff'}"></div>
        <div class="subject-info">
          <div class="subject-name">${escapeHtml(subject.name)}</div>
          <div class="subject-meta">${highlights.length} notes</div>
        </div>
        <div class="subject-actions">
          <button class="subject-action-btn delete-subject" data-id="${subject.id}">🗑️</button>
        </div>
      `;

                card.onclick = (e) => {
                    if (e.target.classList.contains('delete-subject')) {
                        deleteSubject(subject.id);
                        return;
                    }
                    selectSubject(subject);
                };

                subjectsList.appendChild(card);
            }
        } catch (error) {
            console.error('[notemaker Notebook] Error loading subjects:', error);
            subjectsList.innerHTML = '<div class="empty-panel"><p>Error loading subjects</p></div>';
        }
    }

    function selectSubject(subject) {
        selectedSubjectId = subject.id;
        selectedTopicId = null;

        // Update UI
        document.querySelectorAll('.subject-card').forEach(c => c.classList.remove('active'));
        document.querySelector(`.subject-card[data-id="${subject.id}"]`)?.classList.add('active');

        topicsPanelTitle.textContent = subject.name;
        addTopicBtn.style.display = 'block';

        loadTopics(subject.id);
        clearNotes();
    }

    async function saveSubject() {
        const name = document.getElementById('newSubjectName').value.trim();
        if (!name) { alert('Please enter a subject name'); return; }

        await notemakerDB.subjects.create(name, selectedSubjectColor);
        hideModal('subjectModal');
        document.getElementById('newSubjectName').value = '';
        loadSubjects();
    }

    async function deleteSubject(id) {
        if (!confirm('Delete this subject and all its topics and notes?')) return;
        await notemakerDB.subjects.delete(id);
        if (selectedSubjectId === id) {
            selectedSubjectId = null;
            selectedTopicId = null;
            clearTopics();
            clearNotes();
        }
        loadSubjects();
    }

    // ===================
    // TOPICS
    // ===================

    async function loadTopics(subjectId) {
        const topics = await notemakerDB.topics.getBySubject(subjectId);
        topicsList.innerHTML = '';

        if (topics.length === 0) {
            topicsList.innerHTML = '<div class="empty-panel"><p>No topics yet</p></div>';
            return;
        }

        for (const topic of topics) {
            const highlights = await notemakerDB.highlights.getByTopic(topic.id);

            const card = document.createElement('div');
            card.className = 'topic-card' + (topic.id === selectedTopicId ? ' active' : '');
            card.dataset.id = topic.id;

            card.innerHTML = `
        <div class="topic-name">${escapeHtml(topic.name)}</div>
        <div class="topic-meta">${highlights.length} notes</div>
      `;

            card.onclick = () => selectTopic(topic);
            topicsList.appendChild(card);
        }
    }

    function selectTopic(topic) {
        selectedTopicId = topic.id;

        document.querySelectorAll('.topic-card').forEach(c => c.classList.remove('active'));
        document.querySelector(`.topic-card[data-id="${topic.id}"]`)?.classList.add('active');

        mainTitle.textContent = topic.name;
        loadNotes(topic.id);
    }

    async function saveTopic() {
        if (!selectedSubjectId) { alert('Please select a subject first'); return; }
        const name = document.getElementById('newTopicName').value.trim();
        if (!name) { alert('Please enter a topic name'); return; }

        await notemakerDB.topics.create(selectedSubjectId, name);
        hideModal('topicModal');
        document.getElementById('newTopicName').value = '';
        loadTopics(selectedSubjectId);
    }

    function clearTopics() {
        topicsPanelTitle.textContent = 'Select a Subject';
        addTopicBtn.style.display = 'none';
        topicsList.innerHTML = '<div class="empty-panel"><p>Select a subject to view topics</p></div>';
    }

    // ===================
    // NOTES
    // ===================

    async function loadNotes(topicId) {
        const highlights = await notemakerDB.highlights.getByTopic(topicId);

        notesEmpty.style.display = 'none';
        notesList.style.display = 'flex';
        notesList.innerHTML = '';

        if (highlights.length === 0) {
            notesEmpty.style.display = 'flex';
            notesList.style.display = 'none';
            videoSection.style.display = 'none';
            return;
        }

        // Collect all YouTube links
        const allVideos = [];

        for (const h of highlights) {
            const card = document.createElement('div');
            card.className = 'note-card';

            const highlightStyle = `background-color:${h.styles.bgColor};color:${h.styles.textColor};font-weight:${h.styles.bold ? 'bold' : 'normal'};font-style:${h.styles.italic ? 'italic' : 'normal'}`;

            const hasComment = h.comment && h.comment.trim().length > 0;
            const isLongText = h.selectedText && h.selectedText.length > 150;

            card.innerHTML = `
        <div class="note-highlight" style="${highlightStyle}">${escapeHtml(h.selectedText)}</div>
        ${hasComment ? `<div class="note-comment">"${escapeHtml(h.comment)}"</div>` : ''}
        ${(hasComment || isLongText) ? '<div class="expand-indicator">▼ Click to expand</div>' : ''}
        ${h.tags.length ? `<div class="note-tags">${h.tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
        ${h.youtubeLinks.length ? `<div class="note-videos">${h.youtubeLinks.map(l => `<a href="${l}" target="_blank" class="tag">📺 Video</a>`).join('')}</div>` : ''}
        <div class="note-footer">
          <a href="${h.url}" target="_blank" class="note-source">
            <span>🔗</span>
            <span>${escapeHtml(h.pageTitle?.substring(0, 40) || 'View Source')}${h.pageTitle?.length > 40 ? '...' : ''}</span>
          </a>
          <span class="note-date">${formatDate(h.timestamp)}</span>
          <div class="note-actions">
            <button class="note-action-btn delete" data-id="${h.id}" title="Delete">🗑️</button>
          </div>
        </div>
      `;

            // Click to expand/collapse (but not on links or buttons)
            card.onclick = (e) => {
                if (e.target.tagName === 'A' || e.target.tagName === 'BUTTON' || e.target.closest('a') || e.target.closest('button')) {
                    return;
                }
                card.classList.toggle('expanded');
            };

            card.querySelector('.delete').onclick = (e) => {
                e.stopPropagation();
                deleteNote(h.id);
            };
            notesList.appendChild(card);

            // Collect videos
            if (h.youtubeLinks) {
                allVideos.push(...h.youtubeLinks);
            }
        }

        // Show video section if there are videos
        if (allVideos.length > 0) {
            renderVideoSection([...new Set(allVideos)]);
        } else {
            videoSection.style.display = 'none';
        }
    }

    async function deleteNote(id) {
        if (!confirm('Delete this note?')) return;
        await notemakerDB.highlights.delete(id);
        if (selectedTopicId) loadNotes(selectedTopicId);
    }

    function clearNotes() {
        mainTitle.textContent = 'Notes';
        notesEmpty.style.display = 'flex';
        notesList.style.display = 'none';
        videoSection.style.display = 'none';
    }

    // ===================
    // VIDEOS
    // ===================

    function renderVideoSection(videos) {
        videoSection.style.display = 'block';
        videoGrid.innerHTML = '';

        videos.forEach(url => {
            const videoId = extractYouTubeId(url);
            if (!videoId) return;

            const card = document.createElement('a');
            card.className = 'video-card';
            card.href = url;
            card.target = '_blank';

            card.innerHTML = `
        <div class="video-thumbnail">
          <img src="https://img.youtube.com/vi/${videoId}/mqdefault.jpg" alt="Video thumbnail">
          <div class="video-play-btn">▶</div>
        </div>
        <div class="video-info">
          <div class="video-title">YouTube Video</div>
        </div>
      `;

            videoGrid.appendChild(card);
        });
    }

    function extractYouTubeId(url) {
        const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/);
        return match ? match[1] : null;
    }

    // ===================
    // SEARCH
    // ===================

    async function performSearch(query) {
        const results = await notemakerDB.highlights.search(query);

        notesEmpty.style.display = 'none';
        notesList.style.display = 'flex';
        notesList.innerHTML = '';
        mainTitle.textContent = `Search Results (${results.length})`;

        if (results.length === 0) {
            notesList.innerHTML = '<div class="empty-panel"><p>No results found</p></div>';
            return;
        }

        for (const h of results) {
            const subject = await notemakerDB.subjects.getById(h.subjectId);
            const topic = await notemakerDB.topics.getById(h.topicId);

            const card = document.createElement('div');
            card.className = 'note-card';

            const highlightStyle = `background-color:${h.styles.bgColor};color:${h.styles.textColor}`;
            const hasComment = h.comment && h.comment.trim().length > 0;
            const isLongText = h.selectedText && h.selectedText.length > 150;

            card.innerHTML = `
        <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">${subject?.name || '?'} → ${topic?.name || '?'}</div>
        <div class="note-highlight" style="${highlightStyle}">${escapeHtml(h.selectedText)}</div>
        ${hasComment ? `<div class="note-comment">"${escapeHtml(h.comment)}"</div>` : ''}
        ${(hasComment || isLongText) ? '<div class="expand-indicator">▼ Click to expand</div>' : ''}
        <div class="note-footer">
          <a href="${h.url}" target="_blank" class="note-source">🔗 ${escapeHtml(h.pageTitle?.substring(0, 30) || 'Source')}</a>
          <span class="note-date">${formatDate(h.timestamp)}</span>
        </div>
      `;

            // Click to expand/collapse
            card.onclick = (e) => {
                if (e.target.tagName === 'A' || e.target.closest('a')) return;
                card.classList.toggle('expanded');
            };

            notesList.appendChild(card);
        }
    }

    // ===================
    // EXPORT / IMPORT
    // ===================

    let pendingImportData = null;

    async function exportData() {
        try {
            const data = await notemakerDB.exportData();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = `notemaker-backup-${new Date().toISOString().split('T')[0]}.json`;
            a.click();

            URL.revokeObjectURL(url);
            showToast('Data exported successfully!');
        } catch (error) {
            alert('Export failed: ' + error.message);
        }
    }

    function handleImportFile(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                pendingImportData = JSON.parse(event.target.result);
                showModal('importModal');
            } catch (error) {
                alert('Invalid JSON file');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    }

    async function importData(merge) {
        if (!pendingImportData) return;

        try {
            await notemakerDB.importData(pendingImportData, merge);
            hideModal('importModal');
            pendingImportData = null;
            loadSubjects();
            showToast('Data imported successfully!');
        } catch (error) {
            alert('Import failed: ' + error.message);
        }
    }

    // ===================
    // UTILITIES
    // ===================

    function showModal(id) {
        document.getElementById(id).classList.add('active');
    }

    function hideModal(id) {
        document.getElementById(id).classList.remove('active');
    }

    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function formatDate(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function showToast(message) {
        const toast = document.createElement('div');
        toast.style.cssText = 'position:fixed;bottom:24px;right:24px;background:linear-gradient(135deg,#4a9eff,#7c3aed);color:#fff;padding:12px 24px;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,0.3);z-index:9999;animation:modalSlideIn 0.3s';
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }
});

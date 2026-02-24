/**
 * notemaker Database Configuration
 * Uses chrome.storage.local (Simpler, Native, Robust)
 * Replaces IndexedDB/Dexie
 */

console.log('[notemaker DB] Loading storage module (chrome.storage.local)...');

// Helper to generate IDs (Number format for compatibility)
function generateId() {
    var id = Date.now();
    if (id <= (generateId.lastId || 0)) {
        id = (generateId.lastId || 0) + 1;
    }
    generateId.lastId = id;
    return id;
}
generateId.lastId = 0;

// Helper to get data
function getTable(table) {
    return new Promise(function (resolve, reject) {
        chrome.storage.local.get([table], function (result) {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve(result[table] || []);
        });
    });
}

// Helper to set data
function setTable(table, data) {
    return new Promise(function (resolve, reject) {
        var obj = {};
        obj[table] = data;
        chrome.storage.local.set(obj, function () {
            if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
            else resolve();
        });
    });
}

// Subject model helpers
var SubjectModel = {
    getAll: function () {
        return getTable('subjects').then(function (items) {
            return items.sort(function (a, b) { return a.name.localeCompare(b.name); });
        });
    },

    getById: function (id) {
        return getTable('subjects').then(function (items) {
            return items.find(function (i) { return i.id == id; });
        });
    },

    create: function (name, color) {
        return getTable('subjects').then(function (items) {
            var newItem = {
                id: generateId(),
                name: name.trim(),
                color: color || '#4a9eff',
                createdAt: Date.now()
            };
            items.push(newItem);
            return setTable('subjects', items).then(function () { return newItem; });
        });
    },

    delete: function (id) {
        return Promise.all([
            getTable('subjects').then(function (items) { return setTable('subjects', items.filter(function (i) { return i.id != id; })); }),
            getTable('topics').then(function (items) { return setTable('topics', items.filter(function (i) { return i.subjectId != id; })); }),
            getTable('highlights').then(function (items) { return setTable('highlights', items.filter(function (i) { return i.subjectId != id; })); })
        ]);
    }
};

// Topic model helpers
var TopicModel = {
    getAll: function () {
        return getTable('topics');
    },

    getBySubject: function (subjectId) {
        return getTable('topics').then(function (items) {
            return items.filter(function (i) { return i.subjectId == subjectId; });
        });
    },

    getById: function (id) {
        return getTable('topics').then(function (items) {
            return items.find(function (i) { return i.id == id; });
        });
    },

    create: function (subjectId, name) {
        return getTable('topics').then(function (items) {
            var newItem = {
                id: generateId(),
                subjectId: subjectId,
                name: name.trim(),
                createdAt: Date.now()
            };
            items.push(newItem);
            return setTable('topics', items).then(function () { return newItem; });
        });
    },

    delete: function (id) {
        return Promise.all([
            getTable('topics').then(function (items) { return setTable('topics', items.filter(function (i) { return i.id != id; })); }),
            getTable('highlights').then(function (items) { return setTable('highlights', items.filter(function (i) { return i.topicId != id; })); })
        ]);
    }
};

// Highlight model helpers
var HighlightModel = {
    getAll: function () {
        return getTable('highlights').then(function (items) {
            return items.sort(function (a, b) { return b.timestamp - a.timestamp; });
        });
    },

    getByUrl: function (url) {
        // Normalize URL for comparison
        function normalize(u) {
            if (!u) return '';
            return u.split('#')[0].replace(/\/$/, '');
        }
        var targetUrl = normalize(url);

        return getTable('highlights').then(function (items) {
            return items.filter(function (h) {
                return normalize(h.url) === targetUrl;
            });
        });
    },

    getById: function (id) {
        return getTable('highlights').then(function (items) {
            return items.find(function (i) { return i.id == id; });
        });
    },

    getByTopic: function (topicId) {
        return getTable('highlights').then(function (items) {
            return items.filter(function (i) { return i.topicId == topicId; });
        });
    },

    getBySubject: function (subjectId) {
        return getTable('highlights').then(function (items) {
            return items.filter(function (i) { return i.subjectId == subjectId; });
        });
    },

    create: function (data) {
        return getTable('highlights').then(function (items) {
            var highlight = {
                id: generateId(),
                subjectId: data.subjectId,
                topicId: data.topicId,
                tags: data.tags || [],
                url: data.url.split('#')[0],
                pageTitle: data.pageTitle || 'Untitled',
                selectedText: data.selectedText,
                styles: {
                    bgColor: (data.styles && data.styles.bgColor) || '#ffff99',
                    textColor: (data.styles && data.styles.textColor) || '#000000',
                    bold: (data.styles && data.styles.bold) || false,
                    italic: (data.styles && data.styles.italic) || false
                },
                comment: data.comment || '',
                youtubeLinks: data.youtubeLinks || [],
                timestamp: Date.now()
            };
            items.push(highlight);
            return setTable('highlights', items).then(function () { return highlight; });
        });
    },

    update: function (id, data) {
        return getTable('highlights').then(function (items) {
            var idx = items.findIndex(function (i) { return i.id == id; });
            if (idx !== -1) {
                Object.assign(items[idx], data);
                return setTable('highlights', items).then(function () { return items[idx]; });
            }
        });
    },

    delete: function (id) {
        return getTable('highlights').then(function (items) {
            var newItems = items.filter(function (i) { return i.id != id; });
            return setTable('highlights', newItems);
        });
    },

    search: function (query) {
        var lowerQuery = query.toLowerCase();
        return getTable('highlights').then(function (items) {
            return items.filter(function (h) {
                return h.selectedText.toLowerCase().indexOf(lowerQuery) !== -1 ||
                    (h.comment && h.comment.toLowerCase().indexOf(lowerQuery) !== -1) ||
                    h.tags.some(function (t) { return t.toLowerCase().indexOf(lowerQuery) !== -1; });
            });
        });
    }
};

// Main Database Object
var notemakerDB = {
    db: chrome.storage.local, // Direct access if needed
    subjects: SubjectModel,
    topics: TopicModel,
    highlights: HighlightModel,
    export: function () {
        return Promise.all([
            getTable('subjects'),
            getTable('topics'),
            getTable('highlights')
        ]).then(function (results) {
            return {
                version: 1,
                timestamp: Date.now(),
                subjects: results[0],
                topics: results[1],
                highlights: results[2]
            };
        });
    },
    import: function (data) {
        return Promise.all([
            setTable('subjects', data.subjects || []),
            setTable('topics', data.topics || []),
            setTable('highlights', data.highlights || [])
        ]);
    }
};

// Make available globally (globalThis works in both service workers and browser contexts)
var global = typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window);
global.notemakerDB = notemakerDB;
console.log('[notemaker DB] notemakerDB exported globally (Storage Engine)');

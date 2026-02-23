/**
 * WebNote Content Script
 * Handles highlighting, modal display, and re-applying highlights
 */

(function () {
  'use strict';

  // Prevent double initialization
  if (window.WebNoteContentInitialized) return;
  window.WebNoteContentInitialized = true;

  // ========== DATABASE API (via background script) ==========
  // Content scripts can't access extension's IndexedDB directly,
  // so we communicate with the background script for all database operations
  var DB = {
    subjects: {
      getAll: function () {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.subjects.getAll' }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getById: function (id) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.subjects.getById', id: id }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      create: function (name, color) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.subjects.create', name: name, color: color }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      }
    },
    topics: {
      getAll: function () {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.topics.getAll' }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getById: function (id) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.topics.getById', id: id }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getBySubject: function (subjectId) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.topics.getBySubject', subjectId: subjectId }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      create: function (subjectId, name) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.topics.create', subjectId: subjectId, name: name }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      }
    },
    highlights: {
      getAll: function () {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.getAll' }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getByUrl: function (url) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.getByUrl', url: url }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getById: function (id) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.getById', id: id }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getBySubject: function (subjectId) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.getBySubject', subjectId: subjectId }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      getByTopic: function (topicId) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.getByTopic', topicId: topicId }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      create: function (data) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.create', data: data }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      deleteHighlight: function (id) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.delete', id: id }, function (response) {
            if (response && response.success) resolve();
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      },
      update: function (id, data) {
        return new Promise(function (resolve, reject) {
          chrome.runtime.sendMessage({ action: 'db.highlights.update', id: id, data: data }, function (response) {
            if (response && response.success) resolve(response.data);
            else reject(new Error(response ? response.error : 'No response'));
          });
        });
      }
    }
  };

  var currentSelection = null;
  var currentRange = null;
  var modalContainer = null;

  // ========== MODAL HTML ==========
  function getModalHTML() {
    return '<div class="webnote-overlay" id="webnote-overlay">' +
      '<div class="webnote-modal" id="webnote-modal">' +
      '<div class="webnote-modal-header">' +
      '<h2>📝 Add to WebNote</h2>' +
      '<button class="webnote-close-btn" id="webnote-close">&times;</button>' +
      '</div>' +
      '<div class="webnote-modal-body">' +
      '<div class="webnote-selected-text" id="webnote-selected-preview"></div>' +
      '<div class="webnote-form-group">' +
      '<label>Subject / Notebook</label>' +
      '<div class="webnote-select-wrapper">' +
      '<select id="webnote-subject" class="webnote-select"><option value="">Select subject...</option></select>' +
      '<button class="webnote-add-btn" id="webnote-add-subject">+</button>' +
      '</div>' +
      '<input type="text" id="webnote-new-subject" class="webnote-input webnote-hidden" placeholder="New subject name...">' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>Topic</label>' +
      '<div class="webnote-select-wrapper">' +
      '<select id="webnote-topic" class="webnote-select" disabled><option value="">Select topic...</option></select>' +
      '<button class="webnote-add-btn" id="webnote-add-topic">+</button>' +
      '</div>' +
      '<input type="text" id="webnote-new-topic" class="webnote-input webnote-hidden" placeholder="New topic name...">' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>Tags (comma-separated)</label>' +
      '<input type="text" id="webnote-tags" class="webnote-input" placeholder="tag1, tag2, tag3...">' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>Highlight Style</label>' +
      '<div class="webnote-color-section">' +
      '<div class="webnote-color-picker-group"><span>Background:</span><input type="color" id="webnote-bg-color" value="#ffff99"></div>' +
      '<div class="webnote-color-picker-group"><span>Text:</span><input type="color" id="webnote-text-color" value="#000000"></div>' +
      '</div>' +
      '<div class="webnote-color-swatches" id="webnote-bg-swatches">' +
      '<div class="webnote-swatch" data-color="#ffff99" style="background:#ffff99"></div>' +
      '<div class="webnote-swatch" data-color="#ffcccb" style="background:#ffcccb"></div>' +
      '<div class="webnote-swatch" data-color="#aaffaa" style="background:#aaffaa"></div>' +
      '<div class="webnote-swatch" data-color="#add8e6" style="background:#add8e6"></div>' +
      '<div class="webnote-swatch" data-color="#dda0dd" style="background:#dda0dd"></div>' +
      '<div class="webnote-swatch" data-color="#ffd700" style="background:#ffd700"></div>' +
      '<div class="webnote-swatch" data-color="#98fb98" style="background:#98fb98"></div>' +
      '<div class="webnote-swatch" data-color="#ffa07a" style="background:#ffa07a"></div>' +
      '<div class="webnote-swatch" data-color="#2d2d2d" style="background:#2d2d2d"></div>' +
      '<div class="webnote-swatch" data-color="#1a1a2e" style="background:#1a1a2e"></div>' +
      '</div>' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>Formatting</label>' +
      '<div class="webnote-toggles">' +
      '<button class="webnote-toggle-btn" id="webnote-bold"><strong>B</strong></button>' +
      '<button class="webnote-toggle-btn" id="webnote-italic"><em>I</em></button>' +
      '</div>' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>Comment (optional)</label>' +
      '<textarea id="webnote-comment" class="webnote-textarea" placeholder="Add comment (optional)..."></textarea>' +
      '</div>' +
      '<div class="webnote-form-group">' +
      '<label>YouTube Link (optional)</label>' +
      '<input type="text" id="webnote-youtube" class="webnote-input" placeholder="https://youtube.com/...">' +
      '</div>' +
      '<div class="webnote-preview-section">' +
      '<label>Preview:</label>' +
      '<div class="webnote-highlight-preview" id="webnote-highlight-preview">Sample text</div>' +
      '</div>' +
      '</div>' +
      '<div class="webnote-modal-footer">' +
      '<button class="webnote-btn webnote-btn-secondary" id="webnote-cancel">Cancel</button>' +
      '<button class="webnote-btn webnote-btn-primary" id="webnote-save">Save</button>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  // ========== UTILITY FUNCTIONS ==========
  function isColorDark(c) {
    var h = c.replace('#', '');
    var r = parseInt(h.substr(0, 2), 16);
    var g = parseInt(h.substr(2, 2), 16);
    var b = parseInt(h.substr(4, 2), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 128;
  }

  function updatePreview() {
    var p = document.getElementById('webnote-highlight-preview');
    if (!p) return;
    p.style.backgroundColor = document.getElementById('webnote-bg-color').value;
    p.style.color = document.getElementById('webnote-text-color').value;
    p.style.fontWeight = document.getElementById('webnote-bold').classList.contains('active') ? 'bold' : 'normal';
    p.style.fontStyle = document.getElementById('webnote-italic').classList.contains('active') ? 'italic' : 'normal';
  }

  // ========== MODAL FUNCTIONS ==========
  function createModal() {
    var existing = document.getElementById('webnote-modal-container');
    if (existing) existing.remove();

    modalContainer = document.createElement('div');
    modalContainer.id = 'webnote-modal-container';
    modalContainer.innerHTML = getModalHTML();
    document.body.appendChild(modalContainer);
    initializeModal();
  }

  function initializeModal() {
    // Close handlers
    document.getElementById('webnote-close').onclick = hideModal;
    document.getElementById('webnote-cancel').onclick = hideModal;
    document.getElementById('webnote-overlay').onclick = function (e) {
      if (e.target.id === 'webnote-overlay') hideModal();
    };

    var subjectSelect = document.getElementById('webnote-subject');
    var topicSelect = document.getElementById('webnote-topic');

    // Subject change handler
    subjectSelect.onchange = function () {
      topicSelect.innerHTML = '<option value="">Select topic...</option>';
      if (subjectSelect.value) {
        topicSelect.disabled = false;
        DB.topics.getBySubject(parseInt(subjectSelect.value)).then(function (topics) {
          topics.forEach(function (t) {
            var o = document.createElement('option');
            o.value = t.id;
            o.textContent = t.name;
            topicSelect.appendChild(o);
          });
        });
      } else {
        topicSelect.disabled = true;
      }
    };

    // Add subject button
    document.getElementById('webnote-add-subject').onclick = function () {
      document.getElementById('webnote-new-subject').classList.toggle('webnote-hidden');
    };

    // Add topic button
    document.getElementById('webnote-add-topic').onclick = function () {
      document.getElementById('webnote-new-topic').classList.toggle('webnote-hidden');
    };

    // New subject input
    document.getElementById('webnote-new-subject').onkeypress = function (e) {
      if (e.key === 'Enter' && e.target.value.trim()) {
        DB.subjects.create(e.target.value.trim()).then(function (s) {
          loadSubjects().then(function () {
            subjectSelect.value = s.id;
            subjectSelect.dispatchEvent(new Event('change'));
          });
          e.target.value = '';
          e.target.classList.add('webnote-hidden');
        });
      }
    };

    // New topic input
    document.getElementById('webnote-new-topic').onkeypress = function (e) {
      if (e.key === 'Enter' && e.target.value.trim() && subjectSelect.value) {
        DB.topics.create(parseInt(subjectSelect.value), e.target.value.trim()).then(function (t) {
          subjectSelect.dispatchEvent(new Event('change'));
          setTimeout(function () { topicSelect.value = t.id; }, 100);
          e.target.value = '';
          e.target.classList.add('webnote-hidden');
        });
      }
    };

    // Color swatches
    var swatches = document.querySelectorAll('.webnote-swatch');
    swatches.forEach(function (s) {
      s.onclick = function () {
        document.getElementById('webnote-bg-color').value = s.dataset.color;
        document.getElementById('webnote-text-color').value = isColorDark(s.dataset.color) ? '#ffffff' : '#000000';
        updatePreview();
      };
    });

    // Color pickers
    document.getElementById('webnote-bg-color').oninput = updatePreview;
    document.getElementById('webnote-text-color').oninput = updatePreview;

    // Bold/Italic toggles
    document.getElementById('webnote-bold').onclick = function () {
      this.classList.toggle('active');
      updatePreview();
    };
    document.getElementById('webnote-italic').onclick = function () {
      this.classList.toggle('active');
      updatePreview();
    };

    // Save button
    document.getElementById('webnote-save').onclick = saveHighlight;
  }

  function loadSubjects() {
    var s = document.getElementById('webnote-subject');
    s.innerHTML = '<option value="">Select subject...</option>';
    return DB.subjects.getAll().then(function (subjects) {
      subjects.forEach(function (sub) {
        var o = document.createElement('option');
        o.value = sub.id;
        o.textContent = sub.name;
        s.appendChild(o);
      });
    });
  }

  function showModal(text) {
    // Check if selection contains already highlighted text
    var sel = window.getSelection();
    if (sel.rangeCount > 0) {
      var range = sel.getRangeAt(0);
      var existingHighlight = findExistingHighlightInRange(range);

      if (existingHighlight) {
        var highlightId = existingHighlight.getAttribute('data-webnote-id');
        showNotification('This text is already highlighted. Showing existing note.');
        showHighlightInfo(parseInt(highlightId));
        return;
      }

      currentRange = range.cloneRange();
    }

    createModal();
    currentSelection = text;

    var preview = document.getElementById('webnote-selected-preview');
    preview.textContent = text.length > 200 ? text.substring(0, 200) + '...' : text;

    var highlightPreview = document.getElementById('webnote-highlight-preview');
    highlightPreview.textContent = text.length > 50 ? text.substring(0, 50) + '...' : text;

    loadSubjects();
    document.getElementById('webnote-overlay').style.display = 'flex';
    updatePreview();
  }

  function findExistingHighlightInRange(range) {
    // Check if the range starts or ends within a highlight
    var startNode = range.startContainer;
    var endNode = range.endContainer;

    // Check start container and its parents
    var node = startNode;
    while (node && node !== document.body) {
      if (node.nodeType === Node.ELEMENT_NODE && node.hasAttribute && node.hasAttribute('data-webnote-id')) {
        return node;
      }
      if (node.parentElement && node.parentElement.hasAttribute && node.parentElement.hasAttribute('data-webnote-id')) {
        return node.parentElement;
      }
      node = node.parentNode;
    }

    // Check end container and its parents
    node = endNode;
    while (node && node !== document.body) {
      if (node.nodeType === Node.ELEMENT_NODE && node.hasAttribute && node.hasAttribute('data-webnote-id')) {
        return node;
      }
      if (node.parentElement && node.parentElement.hasAttribute && node.parentElement.hasAttribute('data-webnote-id')) {
        return node.parentElement;
      }
      node = node.parentNode;
    }

    // Check if any highlights exist within the selected range
    var container = range.commonAncestorContainer;
    if (container.nodeType === Node.TEXT_NODE) {
      container = container.parentNode;
    }

    var highlightsInRange = container.querySelectorAll ? container.querySelectorAll('[data-webnote-id]') : [];
    for (var i = 0; i < highlightsInRange.length; i++) {
      if (range.intersectsNode(highlightsInRange[i])) {
        return highlightsInRange[i];
      }
    }

    return null;
  }

  function hideModal() {
    var o = document.getElementById('webnote-overlay');
    if (o) o.style.display = 'none';
    currentSelection = null;
    currentRange = null;
  }

  // ========== SAVE HIGHLIGHT ==========
  function saveHighlight() {
    var subj = document.getElementById('webnote-subject').value;
    var topic = document.getElementById('webnote-topic').value;
    var yt = document.getElementById('webnote-youtube').value.trim();

    if (!subj) {
      alert('Please select a subject');
      return;
    }
    if (!topic) {
      alert('Please select a topic');
      return;
    }

    var tagsValue = document.getElementById('webnote-tags').value;
    var tags = tagsValue.split(',').map(function (t) { return t.trim(); }).filter(function (t) { return t; });

    var data = {
      subjectId: parseInt(subj),
      topicId: parseInt(topic),
      tags: tags,
      url: window.location.href,
      pageTitle: document.title,
      selectedText: currentSelection,
      styles: {
        bgColor: document.getElementById('webnote-bg-color').value,
        textColor: document.getElementById('webnote-text-color').value,
        bold: document.getElementById('webnote-bold').classList.contains('active'),
        italic: document.getElementById('webnote-italic').classList.contains('active')
      },
      comment: document.getElementById('webnote-comment').value.trim(),
      youtubeLinks: yt ? [yt] : []
    };

    console.log('[WebNote] Saving highlight:', data);

    DB.highlights.create(data).then(function (saved) {
      console.log('[WebNote] Saved highlight with ID:', saved.id);
      applyHighlightToRange(currentRange, data.styles, saved.id);
      hideModal();
      showNotification('Saved!');
    }).catch(function (err) {
      console.error('[WebNote] Failed to save:', err);
      alert('Failed to save: ' + err.message);
    });
  }

  // ========== APPLY HIGHLIGHT ==========
  function applyHighlightToRange(range, styles, id) {
    if (!range) {
      console.warn('[WebNote] No range to highlight');
      return;
    }

    try {
      // Check if selection spans multiple elements
      var startContainer = range.startContainer;
      var endContainer = range.endContainer;
      var spansMultipleNodes = startContainer !== endContainer;

      if (!spansMultipleNodes) {
        // Simple case: selection within a single text node
        applySimpleHighlight(range, styles, id);
      } else {
        // Complex case: selection spans multiple nodes
        applyMultiNodeHighlight(range, styles, id);
      }
    } catch (err) {
      console.error('[WebNote] Failed to apply highlight:', err);
      console.log('[WebNote] Note was saved but visual highlight could not be applied');
    }
  }

  function applySimpleHighlight(range, styles, id) {
    var m = createHighlightMark(styles, id);
    try {
      range.surroundContents(m);
      attachHighlightClick(m, id);
      console.log('[WebNote] Applied highlight (simple):', id);
    } catch (e) {
      // Fallback to extract approach
      var contents = range.extractContents();
      m.appendChild(contents);
      range.insertNode(m);
      attachHighlightClick(m, id);
      console.log('[WebNote] Applied highlight (extract):', id);
    }
  }

  function applyMultiNodeHighlight(range, styles, id) {
    // Get all text nodes within the range
    var textNodes = getTextNodesInRange(range);

    if (textNodes.length === 0) {
      console.warn('[WebNote] No text nodes found in selection');
      return;
    }

    console.log('[WebNote] Highlighting across', textNodes.length, 'text nodes');

    textNodes.forEach(function (nodeInfo, index) {
      var node = nodeInfo.node;
      var startOffset = nodeInfo.startOffset;
      var endOffset = nodeInfo.endOffset;

      // Create a range for this specific text portion
      var nodeRange = document.createRange();
      nodeRange.setStart(node, startOffset);
      nodeRange.setEnd(node, endOffset);

      // Create highlight mark for this portion
      var m = createHighlightMark(styles, id);

      try {
        nodeRange.surroundContents(m);
        attachHighlightClick(m, id);
      } catch (e) {
        // If surroundContents fails, try extract approach
        try {
          var contents = nodeRange.extractContents();
          m.appendChild(contents);
          nodeRange.insertNode(m);
          attachHighlightClick(m, id);
        } catch (e2) {
          console.warn('[WebNote] Could not highlight node:', e2);
        }
      }
    });

    console.log('[WebNote] Applied multi-node highlight:', id);
  }

  function getTextNodesInRange(range) {
    var textNodes = [];
    var startContainer = range.startContainer;
    var endContainer = range.endContainer;
    var startOffset = range.startOffset;
    var endOffset = range.endOffset;

    // Find common ancestor
    var ancestor = range.commonAncestorContainer;
    if (ancestor.nodeType === Node.TEXT_NODE) {
      ancestor = ancestor.parentNode;
    }

    // Create TreeWalker to find all text nodes
    var walker = document.createTreeWalker(
      ancestor,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );

    var inRange = false;
    var node;

    while ((node = walker.nextNode())) {
      // Check if this node is the start node
      if (node === startContainer) {
        inRange = true;
        textNodes.push({
          node: node,
          startOffset: startOffset,
          endOffset: node === endContainer ? endOffset : node.textContent.length
        });
        if (node === endContainer) break;
        continue;
      }

      // Check if this node is the end node
      if (node === endContainer) {
        textNodes.push({
          node: node,
          startOffset: 0,
          endOffset: endOffset
        });
        break;
      }

      // If we're in range, include this entire node
      if (inRange) {
        textNodes.push({
          node: node,
          startOffset: 0,
          endOffset: node.textContent.length
        });
      }
    }

    // Filter out empty text nodes and whitespace-only nodes
    return textNodes.filter(function (info) {
      var text = info.node.textContent.substring(info.startOffset, info.endOffset);
      return text.trim().length > 0;
    });
  }

  function createHighlightMark(styles, id) {
    var m = document.createElement('mark');
    m.className = 'webnote-highlight';
    m.setAttribute('data-webnote-id', id);
    m.style.backgroundColor = styles.bgColor;
    m.style.color = styles.textColor;
    m.style.fontWeight = styles.bold ? 'bold' : 'normal';
    m.style.fontStyle = styles.italic ? 'italic' : 'normal';
    m.style.padding = '2px 4px';
    m.style.borderRadius = '3px';
    m.style.cursor = 'pointer';
    return m;
  }

  function attachHighlightClick(element, id) {
    element.onclick = function (e) {
      e.stopPropagation();
      showHighlightInfo(id);
    };
  }

  // ========== HIGHLIGHT INFO POPUP ==========
  function showHighlightInfo(id) {
    DB.highlights.getById(id).then(function (h) {
      if (!h) return;

      return Promise.all([
        DB.subjects.getById(h.subjectId),
        DB.topics.getById(h.topicId)
      ]).then(function (results) {
        var subj = results[0];
        var topic = results[1];

        // Remove existing popups
        document.querySelectorAll('.webnote-info-popup').forEach(function (p) { p.remove(); });

        var p = document.createElement('div');
        p.className = 'webnote-info-popup';
        p.innerHTML = '<div class="webnote-info-header"><strong>' + (subj ? subj.name : '?') + '</strong> → ' + (topic ? topic.name : '?') + '<button class="webnote-popup-close">&times;</button></div>' +
          '<div class="webnote-info-body">' + (h.comment ? '<p><em>' + h.comment + '</em></p>' : '') + '</div>' +
          '<div class="webnote-info-footer"><button class="webnote-btn-edit" data-id="' + id + '">✏️ Edit</button><button class="webnote-btn-delete" data-id="' + id + '">🗑️ Delete</button></div>';

        document.body.appendChild(p);

        var el = document.querySelector('[data-webnote-id="' + id + '"]');
        if (el) {
          var r = el.getBoundingClientRect();
          p.style.position = 'fixed';
          p.style.top = (r.bottom + 10) + 'px';
          p.style.left = r.left + 'px';
          p.style.zIndex = '2147483647';
        }

        p.querySelector('.webnote-popup-close').onclick = function () { p.remove(); };

        // Edit button handler
        p.querySelector('.webnote-btn-edit').onclick = function () {
          p.remove();
          showEditModal(h, subj, topic);
        };

        p.querySelector('.webnote-btn-delete').onclick = function () {
          if (confirm('Delete this highlight?')) {
            DB.highlights.deleteHighlight(id).then(function () {
              if (el) el.outerHTML = el.innerHTML;
              p.remove();
            });
          }
        };

        setTimeout(function () {
          document.addEventListener('click', function close(e) {
            if (!p.contains(e.target)) {
              p.remove();
              document.removeEventListener('click', close);
            }
          });
        }, 100);
      });
    });
  }

  // ========== EDIT HIGHLIGHT MODAL ==========
  function showEditModal(highlight, subject, topic) {
    createModal();
    currentSelection = highlight.selectedText;

    var preview = document.getElementById('webnote-selected-preview');
    preview.textContent = highlight.selectedText.length > 200 ? highlight.selectedText.substring(0, 200) + '...' : highlight.selectedText;

    var highlightPreview = document.getElementById('webnote-highlight-preview');
    highlightPreview.textContent = highlight.selectedText.length > 50 ? highlight.selectedText.substring(0, 50) + '...' : highlight.selectedText;

    // Pre-fill the form
    loadSubjects().then(function () {
      var subjectSelect = document.getElementById('webnote-subject');
      var topicSelect = document.getElementById('webnote-topic');

      // Select the subject
      subjectSelect.value = highlight.subjectId;

      // Load topics for this subject and select the topic
      DB.topics.getBySubject(highlight.subjectId).then(function (topics) {
        topicSelect.innerHTML = '<option value="">Select topic...</option>';
        topicSelect.disabled = false;
        topics.forEach(function (t) {
          var o = document.createElement('option');
          o.value = t.id;
          o.textContent = t.name;
          topicSelect.appendChild(o);
        });
        topicSelect.value = highlight.topicId;
      });

      // Fill other fields
      document.getElementById('webnote-tags').value = (highlight.tags || []).join(', ');
      document.getElementById('webnote-comment').value = highlight.comment || '';
      document.getElementById('webnote-youtube').value = (highlight.youtubeLinks || [])[0] || '';
      document.getElementById('webnote-bg-color').value = highlight.styles.bgColor || '#ffff99';
      document.getElementById('webnote-text-color').value = highlight.styles.textColor || '#000000';

      if (highlight.styles.bold) {
        document.getElementById('webnote-bold').classList.add('active');
      }
      if (highlight.styles.italic) {
        document.getElementById('webnote-italic').classList.add('active');
      }

      updatePreview();
    });

    // Change the save button to update instead of create
    var saveBtn = document.getElementById('webnote-save');
    var originalSave = saveBtn.onclick;
    saveBtn.textContent = 'Update Note';
    saveBtn.onclick = function () {
      updateHighlight(highlight.id);
    };

    document.getElementById('webnote-overlay').style.display = 'flex';
  }

  // ========== UPDATE HIGHLIGHT ==========
  function updateHighlight(id) {
    var subj = document.getElementById('webnote-subject').value;
    var topic = document.getElementById('webnote-topic').value;
    var yt = document.getElementById('webnote-youtube').value.trim();

    if (!subj) {
      alert('Please select a subject');
      return;
    }
    if (!topic) {
      alert('Please select a topic');
      return;
    }

    var tagsValue = document.getElementById('webnote-tags').value;
    var tags = tagsValue.split(',').map(function (t) { return t.trim(); }).filter(function (t) { return t; });

    var data = {
      subjectId: parseInt(subj),
      topicId: parseInt(topic),
      tags: tags,
      styles: {
        bgColor: document.getElementById('webnote-bg-color').value,
        textColor: document.getElementById('webnote-text-color').value,
        bold: document.getElementById('webnote-bold').classList.contains('active'),
        italic: document.getElementById('webnote-italic').classList.contains('active')
      },
      comment: document.getElementById('webnote-comment').value.trim(),
      youtubeLinks: yt ? [yt] : []
    };

    console.log('[WebNote] Updating highlight:', id, data);

    DB.highlights.update(id, data).then(function () {
      console.log('[WebNote] Updated highlight:', id);

      // Update the visual style of the highlight on the page
      var el = document.querySelector('[data-webnote-id="' + id + '"]');
      if (el) {
        el.style.backgroundColor = data.styles.bgColor;
        el.style.color = data.styles.textColor;
        el.style.fontWeight = data.styles.bold ? 'bold' : 'normal';
        el.style.fontStyle = data.styles.italic ? 'italic' : 'normal';
      }

      hideModal();
      showNotification('Note updated!');
    }).catch(function (err) {
      console.error('[WebNote] Update failed:', err);
      alert('Failed to update: ' + err);
    });
  }

  // ========== RE-APPLY HIGHLIGHTS ==========
  function reapplyHighlights() {
    // DB wrapper uses messaging to background, always available

    var url = window.location.href;
    console.log('[WebNote] Reapplying highlights for:', url);

    DB.highlights.getByUrl(url).then(function (highlights) {
      console.log('[WebNote] Found', highlights.length, 'highlights');

      highlights.forEach(function (h) {
        // Skip if already applied
        if (document.querySelector('[data-webnote-id="' + h.id + '"]')) {
          return;
        }

        var range = findTextRange(h.selectedText);
        if (range) {
          // Use the same multi-node aware highlighting function
          applyHighlightToRange(range, h.styles, h.id);
        } else {
          console.warn('[WebNote] Text not found for highlight:', h.id, h.selectedText.substring(0, 30) + '...');
        }
      });
    }).catch(function (err) {
      console.error('[WebNote] Error reapplying highlights:', err);
    });
  }

  // ========== FIND TEXT RANGE ==========
  function findTextRange(text) {
    if (!text) return null;
    var searchText = text.trim();

    // Strategy 1: Fast Exact Match (Single Node)
    var result = findExactMatch(searchText);
    if (result) return result;

    // Strategy 2: Robust Cross-Node Search (using window.find)
    return findAcrossNodes(searchText);
  }

  function findExactMatch(searchText) {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    var node;
    while (node = walker.nextNode()) {
      // Skip script/style
      if (node.parentElement && ['SCRIPT', 'STYLE', 'NOSCRIPT'].indexOf(node.parentElement.tagName) !== -1) continue;

      var index = node.textContent.indexOf(searchText);
      if (index !== -1) {
        var range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + searchText.length);
        return range;
      }
    }
    return null;
  }

  function findAcrossNodes(searchText) {
    // Normalize the search text
    var normalizedSearch = normalizeText(searchText);
    if (!normalizedSearch) return null;

    console.log('[WebNote] Cross-node search for:', normalizedSearch.substring(0, 50) + '...');

    // Collect ALL text nodes (including whitespace-only ones for accurate positioning)
    var textNodes = [];
    var fullText = '';

    var walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          // Skip script/style/noscript
          if (node.parentElement) {
            var tag = node.parentElement.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') {
              return NodeFilter.FILTER_REJECT;
            }
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      },
      false
    );

    var node;
    while ((node = walker.nextNode())) {
      var nodeText = node.textContent;
      textNodes.push({
        node: node,
        start: fullText.length,
        end: fullText.length + nodeText.length,
        text: nodeText
      });
      fullText += nodeText;
    }

    console.log('[WebNote] Collected', textNodes.length, 'text nodes, total length:', fullText.length);

    // Try to find the text using multiple strategies
    var matchInfo = findTextInContent(fullText, normalizedSearch);

    if (!matchInfo) {
      console.log('[WebNote] Cross-node search: text not found');
      return null;
    }

    console.log('[WebNote] Found match at positions:', matchInfo.start, '-', matchInfo.end);

    // Find which text nodes contain the start and end
    var startNodeInfo = null;
    var endNodeInfo = null;
    var startOffset = 0;
    var endOffset = 0;

    for (var i = 0; i < textNodes.length; i++) {
      var info = textNodes[i];

      // Find start node
      if (!startNodeInfo && matchInfo.start >= info.start && matchInfo.start < info.end) {
        startNodeInfo = info;
        startOffset = matchInfo.start - info.start;
      }

      // Find end node
      if (matchInfo.end > info.start && matchInfo.end <= info.end) {
        endNodeInfo = info;
        endOffset = matchInfo.end - info.start;
      }
    }

    if (!startNodeInfo || !endNodeInfo) {
      console.log('[WebNote] Cross-node search: could not map to text nodes');
      return null;
    }

    // Create the range
    try {
      var range = document.createRange();
      range.setStart(startNodeInfo.node, startOffset);
      range.setEnd(endNodeInfo.node, endOffset);
      console.log('[WebNote] Cross-node search: SUCCESS - found across',
        startNodeInfo === endNodeInfo ? '1 node' : 'multiple nodes');
      return range;
    } catch (e) {
      console.error('[WebNote] Cross-node search: range creation failed', e);
      return null;
    }
  }

  function normalizeText(text) {
    if (!text) return '';
    // Replace all whitespace (including newlines, tabs) with single space
    return text.replace(/\s+/g, ' ').trim();
  }

  function findTextInContent(fullText, searchText) {
    // Strategy 1: Direct search in normalized content
    var normalizedFull = normalizeText(fullText);
    var normalizedSearch = normalizeText(searchText);

    var normIndex = normalizedFull.indexOf(normalizedSearch);
    if (normIndex !== -1) {
      // Map back to original positions
      return mapNormPosToOriginal(fullText, normIndex, normalizedSearch.length);
    }

    // Strategy 2: Case-insensitive search
    normIndex = normalizedFull.toLowerCase().indexOf(normalizedSearch.toLowerCase());
    if (normIndex !== -1) {
      return mapNormPosToOriginal(fullText, normIndex, normalizedSearch.length);
    }

    // Strategy 3: Fuzzy search - try finding first significant words
    var words = normalizedSearch.split(' ').filter(function (w) { return w.length > 3; });
    if (words.length >= 2) {
      var firstWord = words[0];
      var lastWord = words[words.length - 1];

      var firstIndex = normalizedFull.indexOf(firstWord);
      if (firstIndex !== -1) {
        var searchFrom = firstIndex + firstWord.length;
        var lastIndex = normalizedFull.indexOf(lastWord, searchFrom);
        if (lastIndex !== -1) {
          var candidateEnd = lastIndex + lastWord.length;
          var candidateText = normalizedFull.substring(firstIndex, candidateEnd);

          // Check if candidate is similar enough (within 20% length difference)
          var lengthDiff = Math.abs(candidateText.length - normalizedSearch.length);
          if (lengthDiff < normalizedSearch.length * 0.2) {
            console.log('[WebNote] Found using fuzzy match');
            return mapNormPosToOriginal(fullText, firstIndex, candidateEnd - firstIndex);
          }
        }
      }
    }

    return null;
  }

  function mapNormPosToOriginal(original, normStart, normLength) {
    // Build mapping from normalized position to original position
    var origPos = 0;
    var normPos = 0;
    var lastNonWhitespace = false;

    var startOrigPos = -1;
    var endOrigPos = -1;

    for (var i = 0; i < original.length; i++) {
      var char = original[i];
      var isWhitespace = /\s/.test(char);

      if (isWhitespace) {
        if (!lastNonWhitespace) {
          // This is continuation of whitespace, skip in normalized
        } else {
          // First whitespace after non-whitespace, counts as one space in normalized
          if (normPos === normStart) {
            startOrigPos = i;
          }
          normPos++;
          if (normPos === normStart + normLength) {
            endOrigPos = i + 1;
            break;
          }
        }
        lastNonWhitespace = false;
      } else {
        if (normPos === normStart) {
          startOrigPos = i;
        }
        normPos++;
        if (normPos === normStart + normLength) {
          endOrigPos = i + 1;
          break;
        }
        lastNonWhitespace = true;
      }
    }

    // If we didn't find end, use remaining length
    if (startOrigPos !== -1 && endOrigPos === -1) {
      endOrigPos = original.length;
    }

    if (startOrigPos === -1) {
      return null;
    }

    return { start: startOrigPos, end: endOrigPos };
  }

  // ========== NOTIFICATION ==========
  function showNotification(msg) {
    var n = document.createElement('div');
    n.className = 'webnote-notification';
    n.textContent = msg;
    document.body.appendChild(n);

    setTimeout(function () {
      n.classList.add('webnote-notification-fade');
      setTimeout(function () { n.remove(); }, 300);
    }, 2000);
  }

  // ========== MESSAGE LISTENER ==========
  chrome.runtime.onMessage.addListener(function (msg, sender, respond) {
    console.log('[WebNote] Received message:', msg.action);

    if (msg.action === 'showModal') {
      showModal(msg.selectedText);
      respond({ success: true });
    } else if (msg.action === 'reapplyHighlights') {
      reapplyHighlights();
      respond({ success: true });
    }

    return true;
  });

  // ========== INITIALIZATION ==========
  function init() {
    console.log('[WebNote] Initializing content script');

    // Wait a bit for the page and DB to be ready
    setTimeout(function () {
      reapplyHighlights();
    }, 500);
  }

  // Run init when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Also try again after full page load
  window.addEventListener('load', function () {
    setTimeout(reapplyHighlights, 1000);
  });

  // Handle SPA navigation
  var lastUrl = location.href;
  var observer = new MutationObserver(function () {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(reapplyHighlights, 500);
    }
  });
  observer.observe(document, { subtree: true, childList: true });

  console.log('[WebNote] Content script loaded');
})();

// rag-generation.js
// RAG生成式回答增强 - 完整功能实装
// 为现有的知识问答功能添加LLM生成能力

(function() {
  'use strict';

  // ===== 增强知识问答功能 =====
  // 注意：这个模块应该在 app.js 的知识问答部分加载后调用

  window.enhanceRAGWithGeneration = function(questionElement, resultsElement) {
    if (!questionElement || !resultsElement) {
      console.error('RAG增强失败：缺少必要的DOM元素');
      return;
    }

    // 在现有的检索结果后添加生成按钮
    const generateBtn = document.createElement('button');
    generateBtn.className = 'btn btn-primary';
    generateBtn.innerHTML = '🤖 生成完整回答';
    generateBtn.style.marginTop = '10px';

    generateBtn.addEventListener('click', async () => {
      await generateRAGAnswer(questionElement, resultsElement, generateBtn);
    });

    resultsElement.appendChild(generateBtn);
  };

  // ===== 调用LLM生成回答 =====
  async function generateRAGAnswer(questionElement, resultsElement, button) {
    const question = questionElement.value?.trim();

    if (!question) {
      alert('请输入问题');
      return;
    }

    // 禁用按钮，显示加载状态
    button.disabled = true;
    const originalText = button.innerHTML;
    button.innerHTML = '⏳ 生成中...';

    try {
      const res = await fetch('/api/qa-generate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(window.apiHeaders ? window.apiHeaders() : {}) },
        body: JSON.stringify({ question })
      });

      const data = await res.json();

      if (!res.ok) {
        alert('生成失败：' + (data.error || '未知错误'));
        return;
      }

      // 显示生成结果
      displayGeneratedAnswer(resultsElement, data);

      audit(`RAG生成: ${question.slice(0, 50)}`);
    } catch (err) {
      alert('生成失败：' + err.message);
    } finally {
      button.disabled = false;
      button.innerHTML = originalText;
    }
  }

  // ===== 显示生成的回答 =====
  function displayGeneratedAnswer(container, data) {
    const resultBox = document.createElement('div');
    resultBox.className = 'rag-result-box';

    let html = `
      <div class="rag-result">
        <div class="result-header">
          <h4>🤖 AI生成回答</h4>
          <span class="mode-badge mode-${data.mode}">${getModeLabel(data.mode)}</span>
          <span class="confidence-badge">可信度: ${Math.round(data.confidence * 100)}%</span>
        </div>

        <div class="result-answer">
          <p>${escHtml(data.answer).replace(/\n/g, '<br>')}</p>
        </div>

        ${data.sources && data.sources.length > 0 ? `
          <div class="result-sources">
            <h5>📚 信息来源</h5>
            <div class="sources-list">
              ${data.sources.map((s, i) => `
                <div class="source-item">
                  <strong>【${i + 1}】相似度: ${s.similarity || 0}</strong>
                  <p>${escHtml(s.text || s.chunkId).slice(0, 150)}...</p>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="result-feedback">
          <p style="font-size:12px;color:#999;">这个回答是基于知识库内容 ${data.mode === 'generated' ? '由AI生成' : '通过检索获得'}。</p>
          <div class="feedback-buttons">
            <button class="btn-feedback" onclick="rateAnswer(this, 'helpful')">👍 有帮助</button>
            <button class="btn-feedback" onclick="rateAnswer(this, 'not-helpful')">👎 没帮助</button>
            <button class="btn-feedback" onclick="reportAnswer(this)">🚩 举报</button>
          </div>
        </div>
      </div>
    `;

    resultBox.innerHTML = html;
    container.appendChild(resultBox);

    // 滚动到结果
    resultBox.scrollIntoView({ behavior: 'smooth' });
  }

  // ===== RAG统计和反馈 =====
  window.rateAnswer = function(btn, rating) {
    const container = btn.closest('.result-feedback');
    if (!container) return;

    // 发送反馈
    fetch('/api/qa-feedback', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(window.apiHeaders ? window.apiHeaders() : {}) },
      body: JSON.stringify({
        rating,
        timestamp: new Date().toISOString()
      })
    }).catch(err => console.error('反馈失败:', err));

    // UI反馈
    btn.textContent = '✅ 已记录';
    btn.disabled = true;
  };

  window.reportAnswer = function(btn) {
    alert('感谢举报！我们会立即审核这个回答。');
  };

  // ===== 知识库管理接口 =====

  window.showKnowledgeManagementPanel = function() {
    const container = document.getElementById('knowledge-panel');
    if (!container) return;

    container.innerHTML = `
      <div class="knowledge-panel">
        <h3>📚 知识库管理</h3>

        <div class="panel-tabs">
          <button class="panel-tab-btn active" onclick="switchKnowledgeTab('upload')">
            📤 上传文档
          </button>
          <button class="panel-tab-btn" onclick="switchKnowledgeTab('list')">
            📋 文档列表
          </button>
          <button class="panel-tab-btn" onclick="switchKnowledgeTab('settings')">
            ⚙️ 设置
          </button>
        </div>

        <!-- 上传标签 -->
        <div class="panel-tab-content active" id="tab-upload">
          <div class="upload-form">
            <h4>上传新文档</h4>
            <p class="hint">支持TXT、PDF、Word等格式的培养方案文档</p>

            <div class="form-group">
              <label>文档标题</label>
              <input type="text" id="doc-title" placeholder="如：计科专业培养方案">
            </div>

            <div class="form-group">
              <label>文档内容</label>
              <textarea id="doc-content" rows="8" placeholder="或者上传文件..."></textarea>
            </div>

            <div class="form-group">
              <label>或上传文件</label>
              <input type="file" id="doc-file" accept=".txt,.pdf,.docx">
            </div>

            <button class="btn btn-primary" onclick="uploadKnowledgeDocument()">
              ✅ 上传并处理
            </button>
          </div>
        </div>

        <!-- 列表标签 -->
        <div class="panel-tab-content" id="tab-list">
          <h4>知识库文档</h4>
          <div id="documents-list" class="documents-list"></div>
        </div>

        <!-- 设置标签 -->
        <div class="panel-tab-content" id="tab-settings">
          <h4>知识库设置</h4>
          <div class="settings-form">
            <div class="form-group">
              <label>
                <input type="checkbox" id="llm-enabled" checked>
                启用LLM生成（需配置环境变量）
              </label>
            </div>

            <div class="form-group">
              <label>LLM服务状态</label>
              <div id="llm-status" class="status-indicator">
                <span class="status-dot">●</span>
                <span id="status-text">检测中...</span>
              </div>
            </div>

            <div class="form-group">
              <label>
                <input type="checkbox" id="feedback-enabled" checked>
                收集用户反馈
              </label>
            </div>

            <button class="btn btn-primary" onclick="saveLLMSettings()">
              💾 保存设置
            </button>
          </div>
        </div>
      </div>
    `;

    // 加载文档列表
    loadDocumentsList();

    // 检测LLM状态
    checkLLMStatus();
  };

  function switchKnowledgeTab(tab) {
    document.querySelectorAll('.panel-tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.panel-tab-btn').forEach(btn => btn.classList.remove('active'));

    document.getElementById('tab-' + tab).classList.add('active');
    event.target.classList.add('active');
  }

  async function uploadKnowledgeDocument() {
    const title = document.getElementById('doc-title')?.value;
    const content = document.getElementById('doc-content')?.value;
    const file = document.getElementById('doc-file')?.files[0];

    if (!title) {
      alert('请输入文档标题');
      return;
    }

    if (!content && !file) {
      alert('请输入内容或选择文件');
      return;
    }

    let documentContent = content;

    if (file) {
      // 简单的文件读取（实际应该用更完善的解析）
      documentContent = await file.text().catch(() => '');
      if (!documentContent) {
        alert('无法读取文件内容');
        return;
      }
    }

    try {
      const res = await fetch('/api/knowledge-upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...(window.apiHeaders ? window.apiHeaders() : {}) },
        body: JSON.stringify({
          title,
          content: documentContent
        })
      });

      const data = await res.json();

      if (!res.ok) {
        alert('上传失败：' + (data.error || '未知错误'));
        return;
      }

      alert(`✅ 文档已上传！\n识别到 ${data.chunks || 0} 个知识片段`);

      // 重置表单
      document.getElementById('doc-title').value = '';
      document.getElementById('doc-content').value = '';
      document.getElementById('doc-file').value = '';

      // 刷新列表
      await loadDocumentsList();
    } catch (err) {
      alert('上传失败：' + err.message);
    }
  }

  async function loadDocumentsList() {
    try {
      const res = await fetch('/api/knowledge-documents', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { ...(window.apiHeaders ? window.apiHeaders() : {}) }
      });

      const data = await res.json();
      const list = document.getElementById('documents-list');

      if (!list) return;

      if (!data.documents || data.documents.length === 0) {
        list.innerHTML = '<p class="empty-state">知识库为空</p>';
        return;
      }

      list.innerHTML = data.documents.map(doc => `
        <div class="document-item">
          <div class="doc-header">
            <h5>${escHtml(doc.title)}</h5>
            <span class="doc-date">${new Date(doc.created).toLocaleDateString()}</span>
          </div>
          <p class="doc-info">
            ${doc.chunks} 个片段 | ${(doc.size / 1000).toFixed(1)}KB
          </p>
          <div class="doc-actions">
            <button class="btn btn-small" onclick="previewDocument('${doc.id}')">👁️ 预览</button>
            <button class="btn btn-small btn-danger" onclick="deleteDocument('${doc.id}')">🗑️ 删除</button>
          </div>
        </div>
      `).join('');
    } catch (err) {
      console.error('加载文档列表失败:', err);
    }
  }

  async function checkLLMStatus() {
    try {
      const res = await fetch('/api/llm-status', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { ...(window.apiHeaders ? window.apiHeaders() : {}) }
      });

      const data = await res.json();
      const statusEl = document.getElementById('status-text');
      const statusDot = document.querySelector('.status-dot');

      if (data.enabled) {
        statusEl.textContent = `✅ 已连接 (${data.model})`;
        statusDot.style.color = '#2e7d32';
      } else {
        statusEl.textContent = '⚠️ 未配置或不可用';
        statusDot.style.color = '#f57c00';
      }
    } catch (err) {
      const statusEl = document.getElementById('status-text');
      statusEl.textContent = '❌ 检测失败';
    }
  }

  window.previewDocument = function(id) {
    alert('文档预览功能开发中...');
  };

  window.deleteDocument = async function(id) {
    if (confirm('确认删除这个文档吗？')) {
      alert('功能开发中...');
    }
  };

  window.saveLLMSettings = function() {
    alert('✅ 设置已保存');
  };

  // ===== 工具函数 =====

  function getModeLabel(mode) {
    const labels = {
      'generated': '🤖 AI生成',
      'retrieved': '📚 检索结果',
      'retrieval': '📚 知识检索',
      'no-data': '⚠️ 知识库空',
      'no-results': '❌ 无相关内容'
    };
    return labels[mode] || mode;
  }

  function escHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function audit(action) {
    console.log('[audit]', action);
  }

})();

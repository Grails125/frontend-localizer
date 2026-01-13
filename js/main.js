// 主业务逻辑 - 集成翻译审核版
class FrontendLocalizer {
    constructor() {
        this.uploadedFiles = []; // 支持多个文件
        this.fileCounter = {}; // 文件名计数器
        this.translator = null;
        this.processedZip = null;
        this.translationPairs = []; // 翻译对照表
        this.reviewManager = new TranslationReviewManager(); // 翻译审核管理器
        this.translationMemory = new TranslationMemory(); // 翻译记忆管理器
        this.dictionaryLoader = new DictionaryLoader(); // 词典加载器
        this.promptManager = new PromptManager(); // 提示词管理器
        this.stats = {
            filesProcessed: 0,
            translationsCount: 0,
            startTime: 0,
            endTime: 0
        };

        this.init();
    }

    init() {
        this.bindEvents();
        this.bindReviewEvents();
        this.bindAiConfigEvents(); // 绑定 AI 配置事件
        this.initDictionaryManager();
    }

    bindEvents() {
        const uploadArea = document.getElementById('uploadArea');
        const fileInput = document.getElementById('fileInput');
        const selectFileBtn = document.getElementById('selectFileBtn');
        const processBtn = document.getElementById('processBtn');
        const stopBtn = document.getElementById('stopBtn');
        const downloadBtn = document.getElementById('downloadBtn');
        const modeRadios = document.querySelectorAll('input[name="translateMode"]');

        // 文件选择 - 支持多选
        selectFileBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', (e) => this.handleFileSelect(e));

        // 拖拽上传 - 支持多文件
        uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadArea.classList.add('dragover');
        });

        uploadArea.addEventListener('dragleave', () => {
            uploadArea.classList.remove('dragover');
        });

        uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadArea.classList.remove('dragover');
            const files = Array.from(e.dataTransfer.files);
            this.handleMultipleFiles(files);
        });

        // 翻译模式切换
        modeRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                const apiConfig = document.getElementById('apiConfig');
                if (e.target.value === 'ai') {
                    apiConfig.classList.remove('hidden');
                } else {
                    apiConfig.classList.add('hidden');
                }
            });
        });

        // 处理按钮
        processBtn.addEventListener('click', () => this.processFiles());

        // 停止按钮
        stopBtn.addEventListener('click', () => {
            if (this.isProcessing) {
                this.shouldStop = true;
                this.updateProgress(null, '正在停止...');
                stopBtn.disabled = true; // 防止重复点击
            }
        });

        // 下载按钮
        downloadBtn.addEventListener('click', () => this.downloadProcessedZip());
    }

    bindReviewEvents() {
        // 审核界面事件
        const reviewSearch = document.getElementById('reviewSearch');
        const reviewFilter = document.getElementById('reviewFilter');
        const exportCSVBtn = document.getElementById('exportCSVBtn');
        const exportJSONBtn = document.getElementById('exportJSONBtn');
        const exportTXTBtn = document.getElementById('exportTXTBtn');
        const applyReviewBtn = document.getElementById('applyReviewBtn');

        if (reviewSearch) {
            reviewSearch.addEventListener('input', (e) => {
                const results = this.reviewManager.searchPairs(e.target.value);
                this.renderReviewTable(results);
            });
        }

        if (reviewFilter) {
            reviewFilter.addEventListener('change', (e) => {
                this.reviewManager.currentFilter = e.target.value;
                this.renderReviewTable();
            });
        }

        if (exportCSVBtn) {
            exportCSVBtn.addEventListener('click', () => this.reviewManager.export('csv'));
        }

        if (exportJSONBtn) {
            exportJSONBtn.addEventListener('click', () => this.reviewManager.export('json'));
        }

        if (exportTXTBtn) {
            exportTXTBtn.addEventListener('click', () => this.reviewManager.export('txt'));
        }

        if (applyReviewBtn) {
            applyReviewBtn.addEventListener('click', () => this.applyReviewAndDownload());
        }
    }

    handleFileSelect(event) {
        const files = Array.from(event.target.files);
        this.handleMultipleFiles(files);
    }

    handleMultipleFiles(files) {
        if (!files || files.length === 0) return;

        const maxSize = 50 * 1024 * 1024; // 50MB
        const validFiles = [];

        for (const file of files) {
            // 检查文件大小
            if (file.size > maxSize) {
                alert(`文件 "${file.name}" 超过50MB限制，已跳过`);
                continue;
            }

            // 检查是否是支持的文件类型
            const supportedTypes = ['.zip', '.html', '.htm', '.js', '.jsx', '.ts', '.tsx', '.css', '.json', '.vue'];
            const isSupported = supportedTypes.some(ext => file.name.toLowerCase().endsWith(ext));

            if (!isSupported) {
                alert(`文件 "${file.name}" 格式不支持，已跳过`);
                continue;
            }

            validFiles.push(file);
        }

        if (validFiles.length > 0) {
            this.addFiles(validFiles);
        }
    }

    addFiles(files) {
        for (const file of files) {
            // 处理重名文件
            let fileName = file.name;
            const baseName = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
            const extension = fileName.substring(fileName.lastIndexOf('.'));

            if (this.fileCounter[fileName]) {
                this.fileCounter[fileName]++;
                fileName = `${baseName}_${this.fileCounter[fileName]}${extension}`;
            } else {
                this.fileCounter[fileName] = 0;
            }

            this.uploadedFiles.push({
                file: file,
                displayName: fileName,
                originalName: file.name,
                id: Date.now() + Math.random()
            });
        }

        this.updateFileList();
        document.getElementById('processBtn').disabled = false;
    }

    updateFileList() {
        const fileList = document.getElementById('fileList');
        const fileInfo = document.getElementById('fileInfo');

        if (this.uploadedFiles.length === 0) {
            fileList.innerHTML = '';
            fileInfo.style.display = 'none';
            document.getElementById('processBtn').disabled = true;
            return;
        }

        fileInfo.style.display = 'block';
        fileList.innerHTML = this.uploadedFiles.map((item, index) => `
            <div class="file-item" data-id="${item.id}">
                <div class="file-icon">${this.getFileIcon(item.file.name)}</div>
                <div class="file-details">
                    <div class="file-name">${item.displayName}</div>
                    <div class="file-size">${this.formatFileSize(item.file.size)}</div>
                </div>
                <button class="file-remove" onclick="localizer.removeFile(${item.id})" title="删除">×</button>
            </div>
        `).join('');
    }

    getFileIcon(fileName) {
        if (fileName.endsWith('.zip')) return '📦';
        if (fileName.endsWith('.html') || fileName.endsWith('.htm')) return '📄';
        if (fileName.endsWith('.js') || fileName.endsWith('.jsx') || fileName.endsWith('.ts') || fileName.endsWith('.tsx')) return '📜';
        if (fileName.endsWith('.css')) return '🎨';
        if (fileName.endsWith('.json')) return '📋';
        if (fileName.endsWith('.vue')) return '💚';
        return '📁';
    }

    removeFile(fileId) {
        this.uploadedFiles = this.uploadedFiles.filter(item => item.id !== fileId);
        this.updateFileList();
    }

    formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    async processFiles() {
        if (this.uploadedFiles.length === 0) return;

        try {
            // 重置统计
            this.stats = {
                filesProcessed: 0,
                translationsCount: 0,
                startTime: Date.now(),
                endTime: 0
            };

            // 清空旧的审核数据
            this.reviewManager.clear();

            // 显示进度
            this.showProgress();
            this.updateProgress(0, '开始处理...');

            // 初始化翻译器
            const mode = document.querySelector('input[name="translateMode"]:checked').value;
            const apiConfig = {
                protocol: document.getElementById('aiProtocol').value,
                baseUrl: document.getElementById('aiBaseUrl').value,
                apiKey: document.getElementById('aiApiKey').value,
                model: document.getElementById('aiModel').value,
                fullFileMode: document.getElementById('aiFullFile').checked
            };
            this.translator = new Translator(mode, apiConfig, this.dictionaryLoader);

            // UI 状态更新
            this.isProcessing = true;
            this.shouldStop = false;
            document.getElementById('processBtn').classList.add('hidden');
            const stopBtn = document.getElementById('stopBtn');
            stopBtn.classList.remove('hidden');
            stopBtn.disabled = false;

            // 创建新的ZIP
            this.processedZip = new JSZip();

            let totalFiles = 0;
            let processedCount = 0;

            // 处理每个上传的文件
            for (const item of this.uploadedFiles) {
                if (this.shouldStop) {
                    console.log('用户停止了处理');
                    break;
                }

                const file = item.file;

                if (file.name.endsWith('.zip')) {
                    // 处理ZIP文件
                    await this.processZipFile(file, (progress, text) => {
                        this.updateProgress(progress, text);
                    });
                } else {
                    // 处理单个文件
                    await this.processSingleFile(file, item.displayName);
                    processedCount++;
                    this.updateProgress((processedCount / this.uploadedFiles.length) * 100,
                        `正在处理: ${item.displayName}`);
                }
            }

            // 完成
            this.stats.endTime = Date.now();
            this.stats.translationsCount = this.translator.getStats().totalTranslations;

            if (this.shouldStop) {
                this.updateProgress(null, '已停止处理。可以直接下载已完成的部分。');
            } else {
                this.updateProgress(100, '处理完成！');
            }

            setTimeout(() => {
                this.showReviewSection();
            }, 500);

        } catch (error) {
            console.error('处理失败:', error);
            alert('处理失败: ' + error.message);
            this.hideProgress();
        } finally {
            this.isProcessing = false;
            this.shouldStop = false;
            document.getElementById('processBtn').classList.remove('hidden');
            document.getElementById('stopBtn').classList.add('hidden');
        }
    }

    async processZipFile(zipFile, progressCallback) {
        try {
            progressCallback(10, `正在读取 ${zipFile.name}...`);

            // 读取ZIP文件
            const zip = await JSZip.loadAsync(zipFile);

            // 获取所有文件
            const files = [];
            zip.forEach((relativePath, file) => {
                if (!file.dir) {
                    files.push({
                        path: relativePath,
                        file
                    });
                }
            });

            // 过滤需要处理的文件
            const targetFiles = this.filterTargetFiles(files);
            progressCallback(20, `找到 ${targetFiles.length} 个文件需要处理...`);

            // 处理每个文件
            let processed = 0;
            for (const {
                    path,
                    file
                } of targetFiles) {
                const progress = 20 + (processed / targetFiles.length) * 70;
                progressCallback(progress, `正在处理: ${path}`);

                await this.processFileFromZip(path, file);
                processed++;
                this.stats.filesProcessed++;
            }

            // 复制未处理的文件
            progressCallback(90, '正在复制其他文件...');
            await this.copyUnprocessedFiles(zip, targetFiles);

        } catch (error) {
            console.error('处理ZIP文件失败:', error);
            throw error;
        }
    }

    async processSingleFile(file, displayName) {
        try {
            // 检查停止
            if (this.shouldStop) return;

            const content = await file.text();

            // 全文件翻译模式
            if (this.translator.mode === 'ai' && this.translator.apiConfig.fullFileMode) {
                this.updateProgress(null, `正在AI全文件翻译: ${displayName}`);
                const translated = await this.translator.translateWholeFileAI(content, displayName);
                this.processedZip.file(displayName, translated);
                this.stats.filesProcessed++;
                return;
            }

            const fileType = this.getFileType(file.name);

            // 提取可翻译文本并收集到审核管理器
            const texts = this.translator.extractTranslatableText(content, fileType);
            for (const text of texts) {
                // 检查停止
                if (this.shouldStop) return;

                const translated = await this.translator.translate(text);
                // 修复：只有真正翻译了才标记为已翻译
                const actualTranslated = (translated && translated !== text) ? translated : '';

                // 检查翻译记忆，自动应用高频记忆
                const suggestions = this.translationMemory.getSuggestions(text, 1);
                let finalTranslation = actualTranslated;
                let autoApplied = false;

                if (suggestions.length > 0 && suggestions[0].frequency >= 3) {
                    // 使用频率>=3的记忆自动应用
                    finalTranslation = suggestions[0].target;
                    autoApplied = true;
                    console.log(`自动应用记忆: "${text}" -> "${finalTranslation}" (${suggestions[0].frequency}次)`);
                }

                this.reviewManager.addPair(text, finalTranslation, fileType, autoApplied);
            }

            // 翻译文件内容
            const translatedContent = await this.translator.replaceInContent(content, fileType);

            // 添加到ZIP
            this.processedZip.file(displayName, translatedContent);
            this.stats.filesProcessed++;
        } catch (error) {
            console.error(`处理文件失败 ${displayName}:`, error);
            // 如果处理失败，保留原文件
            const content = await file.text();
            this.processedZip.file(displayName, content);
        }
    }

    filterTargetFiles(files) {
        const supportedExtensions = ['.html', '.js', '.jsx', '.ts', '.tsx', '.css', '.json', '.vue'];

        return files.filter(({
            path
        }) => {
            const inDist = path.includes('dist/') || path.includes('dist\\');
            const hasValidExt = supportedExtensions.some(ext => path.toLowerCase().endsWith(ext));
            return hasValidExt && (inDist || !this.hasDist(files));
        });
    }

    hasDist(files) {
        return files.some(({
            path
        }) => path.includes('dist/') || path.includes('dist\\'));
    }

    async processFileFromZip(path, file) {
        try {
            // 检查停止
            if (this.shouldStop) return;

            const content = await file.async('string');

            // 全文件翻译模式
            if (this.translator.mode === 'ai' && this.translator.apiConfig.fullFileMode) {
                const translated = await this.translator.translateWholeFileAI(content, path);
                this.processedZip.file(path, translated);
                return;
            }

            const fileType = this.getFileType(path);

            // 提取可翻译文本并收集到审核管理器
            const texts = this.translator.extractTranslatableText(content, fileType);
            for (const text of texts) {
                const translated = await this.translator.translate(text);
                const actualTranslated = (translated && translated !== text) ? translated : '';

                // 检查翻译记忆，自动应用高频记忆
                const suggestions = this.translationMemory.getSuggestions(text, 1);
                let finalTranslation = actualTranslated;
                let autoApplied = false;

                if (suggestions.length > 0 && suggestions[0].frequency >= 3) {
                    finalTranslation = suggestions[0].target;
                    autoApplied = true;
                    console.log(`自动应用记忆: "${text}" -> "${finalTranslation}" (${suggestions[0].frequency}次)`);
                }

                this.reviewManager.addPair(text, finalTranslation, fileType, autoApplied);
            }

            const translatedContent = await this.translator.replaceInContent(content, fileType);
            this.processedZip.file(path, translatedContent);
        } catch (error) {
            console.error(`处理文件失败 ${path}:`, error);
            const content = await file.async('string');
            this.processedZip.file(path, content);
        }
    }

    async copyUnprocessedFiles(originalZip, processedFiles) {
        const processedPaths = new Set(processedFiles.map(f => f.path));

        const copyPromises = [];
        originalZip.forEach((relativePath, file) => {
            if (!file.dir && !processedPaths.has(relativePath)) {
                copyPromises.push(
                    file.async('blob').then(blob => {
                        this.processedZip.file(relativePath, blob);
                    })
                );
            }
        });

        await Promise.all(copyPromises);
    }

    getFileType(path) {
        const ext = path.split('.').pop().toLowerCase();
        const typeMap = {
            'html': 'html',
            'htm': 'html',
            'js': 'js',
            'jsx': 'js',
            'ts': 'js',
            'tsx': 'js',
            'vue': 'html',
            'json': 'json',
            'css': 'css'
        };
        return typeMap[ext] || 'text';
    }

    showProgress() {
        document.getElementById('progressSection').style.display = 'block';
        document.getElementById('resultSection').style.display = 'none';
        document.getElementById('processBtn').disabled = true;
    }

    hideProgress() {
        document.getElementById('progressSection').style.display = 'none';
        document.getElementById('processBtn').disabled = false;
    }

    updateProgress(percent, text) {
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');

        progressFill.style.width = percent + '%';
        progressText.textContent = text;
    }



    async downloadProcessedZip() {
        if (!this.processedZip) return;

        try {
            this.updateProgress(0, '正在生成ZIP文件...');
            document.getElementById('progressSection').style.display = 'block';
            document.getElementById('resultSection').style.display = 'none';

            const blob = await this.processedZip.generateAsync({
                type: 'blob',
                compression: 'DEFLATE',
                compressionOptions: {
                    level: 6
                }
            }, (metadata) => {
                const progress = metadata.percent;
                this.updateProgress(progress, `正在压缩: ${progress.toFixed(0)}%`);
            });

            // 生成文件名
            let downloadName = '汉化版.zip';
            if (this.uploadedFiles.length === 1) {
                const originalName = this.uploadedFiles[0].originalName;
                if (originalName.endsWith('.zip')) {
                    downloadName = originalName.replace('.zip', '_汉化版.zip');
                } else {
                    downloadName = originalName.substring(0, originalName.lastIndexOf('.')) + '_汉化版.zip';
                }
            } else if (this.uploadedFiles.length > 1) {
                downloadName = `批量汉化_${this.uploadedFiles.length}个文件.zip`;
            }

            // 创建下载链接
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = downloadName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            // 恢复结果显示
            setTimeout(() => {
                this.showReviewSection();
            }, 500);

        } catch (error) {
            console.error('生成ZIP失败:', error);
            alert('生成ZIP文件失败: ' + error.message);
            this.showReviewSection();
        }
    }

    // 翻译审核功能补充代码
    // 将以下代码添加到 FrontendLocalizer 类的末尾（在 downloadProcessedZip 方法之后）

    // 显示审核界面
    showReviewSection() {
        document.getElementById('progressSection').classList.add('hidden');
        document.getElementById('resultSection').classList.add('hidden');
        document.getElementById('reviewSection').classList.remove('hidden');

        // 重新启用处理按钮，允许重复汉化
        document.getElementById('processBtn').disabled = false;

        // 渲染翻译表格
        this.renderReviewTable();
    }

    // 渲染翻译审核表格
    renderReviewTable(pairs = null) {
        const tbody = document.getElementById('translationTableBody');
        const displayPairs = pairs || this.reviewManager.getFilteredPairs();

        if (displayPairs.length === 0) {
            const isFullFile = this.translator && this.translator.mode === 'ai' && this.translator.apiConfig && this.translator.apiConfig.fullFileMode;
            if (isFullFile) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:40px;line-height:1.6;"><strong>⚠️ 全文件翻译模式已完成</strong><br>此模式由 AI 直接处理整个代码文件，不生成逐条对比数据。<br>请直接点击下方的 <strong>“下载ZIP”</strong> 按钮保存结果。</td></tr>';
            } else {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:40px;">暂无翻译数据</td></tr>';
            }
            this.updateReviewStats();
            return;
        }

        tbody.innerHTML = displayPairs.map(pair => {
            // 状态判断逻辑
            const statusClass = pair.skipped ? 'skipped' :
                (pair.autoApplied ? 'auto-applied' :
                    (pair.edited ? 'edited' :
                        (pair.target ? 'translated' : 'untranslated')));

            const statusText = pair.skipped ? '已跳过' :
                (pair.autoApplied ? '已自动推荐' :
                    (pair.edited ? '已编辑' :
                        (pair.target ? '已翻译' : '未翻译')));

            // 并且输入框的class应该包含：
            const inputClass = `translation-input ${!pair.target ? 'empty' : ''} ${pair.edited ? 'edited' : ''} ${pair.skipped ? 'skipped' : ''}`;

            // 获取翻译记忆建议
            const suggestions = this.translationMemory.getSuggestions(pair.source, 3);
            // 在建议HTML中添加删除按钮：
            const suggestionsHtml = suggestions.length > 0 ? `
    <div class="suggestions">
        ${suggestions.map(s => `
            <span class="suggestion-wrapper">
                <span class="suggestion" onclick="localizer.applySuggestion(${pair.id}, '${this.escapeHtml(s.target).replace(/'/g, "\\'")}')">
                    💡 ${this.escapeHtml(s.target)} (${s.frequency}次，${this.translationMemory.formatTime(s.lastUsed)})
                </span>
                <button class="delete-memory-btn" onclick="event.stopPropagation(); localizer.deleteMemory('${s.id}')" title="删除此记忆">×</button>
            </span>
        `).join('')}
    </div>
` : '';

            return `
                <tr>
                    <td>${this.escapeHtml(pair.source)}</td>
                    <td>
                        <input 
                            type="text" 
                            class="${inputClass}"
                            value="${this.escapeHtml(pair.target || '')}"
                            placeholder="${pair.skipped ? '已跳过，不翻译' : '请输入译文...'}"
                            ${pair.skipped ? 'disabled' : ''}
                            onchange="localizer.updateTranslation(${pair.id}, this.value)"
                        >
                        ${suggestionsHtml}
                    </td>
                    <td>
                        <span class="status-badge status-${statusClass}">${statusText}</span>
                    </td>
                    <td>
                        <div style="display: flex; gap: 5px; white-space: nowrap;">
                            ${!pair.skipped ? `
                                <button class="edit-btn" onclick="localizer.focusTranslation(${pair.id})">应用</button>
                                <button class="skip-btn" onclick="localizer.skipTranslation(${pair.id})" title="不翻译此条">跳过</button>
                            ` : `
                                <button class="edit-btn btn-secondary" onclick="localizer.unskipTranslation(${pair.id})">恢复</button>
                            `}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        this.updateReviewStats();
    }

    // 更新审核统计信息
    updateReviewStats() {
        const stats = this.reviewManager.getStats();
        document.getElementById('reviewTotal').textContent = stats.total;
        document.getElementById('reviewTranslated').textContent = stats.translated;
        document.getElementById('reviewUntranslated').textContent = stats.untranslated;
        document.getElementById('reviewEdited').textContent = stats.edited;
    }

    // 更新单个翻译
    updateTranslation(id, value) {
        this.reviewManager.updateTranslation(id, value);

        // 保存到翻译记忆库
        const pair = this.reviewManager.translationPairs.find(p => p.id === id);
        if (pair && value && value.trim()) {
            this.translationMemory.save(pair.source, value, pair.context || '', 'manual');
        }

        this.renderReviewTable();
    }

    // 聚焦到翻译输入框
    focusTranslation(id) {
        const inputs = document.querySelectorAll('.translation-input');
        inputs.forEach(input => {
            const onchangeAttr = input.getAttribute('onchange');
            if (onchangeAttr && onchangeAttr.includes(`(${id},`)) {
                input.focus();
                input.select();
            }
        });
    }

    applyTranslation(id) {
        const pair = this.reviewManager.translationPairs.find(p => p.id === id);
        if (!pair || !pair.target) {
            alert('请先输入译文');
            return;
        }

        // 标记为已编辑（如果有修改）
        if (pair.target !== pair.originalTarget) {
            pair.edited = true;
            this.reviewManager.editedPairs.set(pair.source, pair.target);
        }

        // 重新渲染表格
        this.renderReviewTable();

        // 提示用户
        console.log(`已应用翻译: ${pair.source} → ${pair.target}`);
    }

    // HTML转义
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // 正则表达式转义
    escapeRegex(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // 应用翻译记忆建议
    applySuggestion(pairId, suggestion) {
        const pair = this.reviewManager.translationPairs.find(p => p.id === pairId);
        if (pair) {
            pair.target = suggestion;
            pair.edited = true;
            this.reviewManager.editedPairs.set(pair.source, suggestion);

            // 更新记忆库使用频率
            const memories = this.translationMemory.find(pair.source);
            const memory = memories.find(m => m.target === suggestion);
            if (memory) {
                this.translationMemory.updateFrequency(memory.id);
            }

            this.renderReviewTable();
        }
    }

    // 删除翻译记忆
    deleteMemory(memoryId) {
        if (confirm('确定要删除这条翻译记忆吗？')) {
            const success = this.translationMemory.delete(memoryId);
            if (success) {
                console.log('翻译记忆已删除');
                this.renderReviewTable(); // 重新渲染以更新建议
            } else {
                alert('删除失败');
            }
        }
    }

    // 应用审核后的翻译并下载
    async applyReviewAndDownload() {
        if (!this.processedZip) {
            alert('没有可下载的文件');
            return;
        }

        try {
            // 获取所有编辑过的翻译
            const editedTranslations = this.reviewManager.getEditedTranslations();

            if (Object.keys(editedTranslations).length > 0) {
                console.log('应用编辑的翻译:', editedTranslations);

                // 显示进度
                document.getElementById('reviewSection').classList.add('hidden');
                document.getElementById('progressSection').classList.remove('hidden');
                this.updateProgress(0, '正在应用编辑的翻译...');

                // 创建新的ZIP来应用编辑
                const newZip = new JSZip();
                let processedCount = 0;
                const allFiles = [];

                // 收集所有文件
                this.processedZip.forEach((relativePath, file) => {
                    allFiles.push({
                        path: relativePath,
                        file
                    });
                });

                // 处理每个文件
                for (const {
                        path,
                        file
                    } of allFiles) {
                    const progress = (processedCount / allFiles.length) * 90;
                    this.updateProgress(progress, `正在应用翻译: ${path}`);

                    if (file.dir) {
                        // 目录，直接复制
                        newZip.folder(path);
                    } else {
                        // 检查是否是需要应用翻译的文件
                        const fileType = this.getFileType(path);
                        const supportedTypes = ['html', 'js', 'json', 'css'];

                        if (supportedTypes.includes(fileType)) {
                            // 读取文件内容
                            const content = await file.async('string');

                            // 应用编辑后的翻译
                            let newContent = content;
                            for (const [source, target] of Object.entries(editedTranslations)) {
                                // 关键修复：查找对应的翻译对，获取原始译文
                                const pair = this.reviewManager.translationPairs.find(p => p.source === source);
                                if (!pair) continue;

                                // 如果有原始译文，替换原始译文；否则替换原文
                                const searchText = pair.originalTarget || source;
                                const newText = target;

                                console.log(`替换: "${searchText}" -> "${newText}"`);

                                // 使用简单的字符串替换（更可靠）
                                const beforeLength = newContent.length;
                                newContent = newContent.split(searchText).join(newText);
                                const afterLength = newContent.length;

                                if (beforeLength !== afterLength) {
                                    console.log(`✓ 成功替换`);
                                } else {
                                    console.log(`⚠ 未找到匹配项`);
                                }
                            }

                            newZip.file(path, newContent);
                        } else {
                            // 不需要翻译的文件，直接复制
                            const blob = await file.async('blob');
                            newZip.file(path, blob);
                        }
                    }

                    processedCount++;
                }

                // 替换处理后的ZIP
                this.processedZip = newZip;
                this.updateProgress(95, '应用完成，准备下载...');

                // 关键修复：更新所有已应用翻译的originalTarget
                for (const [source, target] of Object.entries(editedTranslations)) {
                    const pair = this.reviewManager.translationPairs.find(p => p.source === source);
                    if (pair) {
                        pair.originalTarget = target; // 更新为新译文
                        pair.edited = false; // 重置编辑状态
                    }
                }

                // 清空已编辑翻译记录
                this.reviewManager.editedPairs.clear();

                // 重新渲染表格以反映更新
                this.renderReviewTable();

                alert(`已成功应用 ${Object.keys(editedTranslations).length} 条编辑的翻译！\n\n正在生成下载文件...`);
            }

            // 下载处理后的文件
            await this.downloadProcessedZip();

        } catch (error) {
            console.error('应用翻译失败:', error);
            alert('应用翻译失败: ' + error.message);
            document.getElementById('progressSection').classList.add('hidden');
            document.getElementById('reviewSection').classList.remove('hidden');
        }
    }

    // ==================== 词典管理器功能 ====================

    /**
     * 初始化词典管理器
     */
    initDictionaryManager() {
        const modal = document.getElementById('dictionaryModal');
        const openBtn = document.getElementById('dictionaryManagerBtn');
        const closeBtn = document.getElementById('closeDictModal');
        const addBtn = document.getElementById('addDictBtn');

        // 打开模态框
        openBtn.addEventListener('click', () => {
            modal.classList.add('active');
            this.renderDictionaryList();
            this.showEmptyState();
        });

        // 关闭模态框
        closeBtn.addEventListener('click', () => {
            modal.classList.remove('active');
        });

        // 点击背景关闭
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });

        // 添加词典按钮
        addBtn.addEventListener('click', () => {
            this.showAddForm();
        });

        // 绑定标签页切换
        this.bindTabSwitching();

        // 绑定表单事件
        this.bindDictionaryFormEvents();
    }

    /**
     * 渲染词典列表
     */
    renderDictionaryList() {
        const container = document.getElementById('dictionaryItems');
        const countSpan = document.getElementById('dictCount');
        const dictionaries = this.dictionaryLoader.getAllDictionaries();

        countSpan.textContent = dictionaries.length;

        if (dictionaries.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>暂无词典，点击"+ 添加"按钮添加</p></div>';
            return;
        }

        container.innerHTML = dictionaries.map(dict => `
            <div class="dict-card ${dict.enabled ? '' : 'disabled'}" data-id="${dict.id}">
                <div class="priority-badge">#${dict.priority}</div>
                <div class="dict-card-header">
                    <div>
                        <h4 class="dict-name">${this.escapeHtml(dict.name)}</h4>
                        <span class="dict-source">${this.getDictSourceLabel(dict.source)}</span>
                    </div>
                </div>
                <p class="dict-description">${this.escapeHtml(dict.description || '无描述')}</p>
                <div class="dict-card-footer">
                    <div class="dict-stats">
                        <div class="dict-stat">
                            <span>📝</span>
                            <span>${dict.entries} 词条</span>
                        </div>
                        <div class="dict-stat">
                            <span>📅</span>
                            <span>${this.formatDate(dict.createdAt)}</span>
                        </div>
                    </div>
                    <label class="toggle-switch">
                        <input type="checkbox" ${dict.enabled ? 'checked' : ''} 
                               onchange="localizer.toggleDictionary('${dict.id}', this.checked)">
                        <span class="toggle-slider"></span>
                    </label>
                </div>
            </div>
        `).join('');

        // 绑定点击事件
        container.querySelectorAll('.dict-card').forEach(card => {
            card.addEventListener('click', (e) => {
                // 如果点击的是开关，不触发详情查看
                if (e.target.closest('.toggle-switch')) return;

                const id = card.dataset.id;
                this.showDictionaryDetail(id);

                // 高亮选中的卡片
                container.querySelectorAll('.dict-card').forEach(c => c.classList.remove('active'));
                card.classList.add('active');
            });
        });
    }

    /**
     * 显示词典详情
     */
    showDictionaryDetail(id, page = 1, searchQuery = '') {
        const dict = this.dictionaryLoader.getDictionary(id);
        if (!dict) return;

        const detailView = document.getElementById('detailView');
        const emptyState = document.getElementById('emptyState');
        const addForm = document.getElementById('addForm');

        emptyState.style.display = 'none';
        addForm.classList.remove('active');
        detailView.classList.add('active');

        // 获取所有词条
        let entries = Object.entries(dict.data);

        // 搜索过滤
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            entries = entries.filter(([source, target]) =>
                source.toLowerCase().includes(query) ||
                target.toLowerCase().includes(query)
            );
        }

        // 分页逻辑
        const itemsPerPage = 50;
        const totalItems = entries.length;
        const totalPages = Math.ceil(totalItems / itemsPerPage);

        // 修正当前页码
        if (page < 1) page = 1;
        if (page > totalPages && totalPages > 0) page = totalPages;

        const startIndex = (page - 1) * itemsPerPage;
        const currentEntries = entries.slice(startIndex, startIndex + itemsPerPage);

        const isBuiltin = dict.source === 'builtin';

        // 生成词条行HTML
        const entryRowsHtml = currentEntries.map(([source, target]) => `
            <tr>
                <td><div class="entry-source">${this.escapeHtml(source)}</div></td>
                <td>
                    <input type="text" 
                           class="entry-input" 
                           value="${this.escapeHtml(target)}" 
                           onchange="localizer.saveDictionaryEntry('${dict.id}', '${this.escapeHtml(source).replace(/'/g, "\\'")}', this.value)"
                           placeholder="输入翻译..."
                    >
                </td>
            </tr>
        `).join('');

        // 生成分页HTML
        let paginationHtml = '';
        if (totalPages > 1) {
            paginationHtml = `
                <div class="pagination">
                    <button class="pagination-btn" 
                            onclick="localizer.showDictionaryDetail('${id}', ${page - 1}, '${searchQuery.replace(/'/g, "\\'")}')"
                            ${page === 1 ? 'disabled' : ''}>上一页</button>
                    <span class="pagination-info">第 ${page} / ${totalPages} 页 (共 ${totalItems} 条)</span>
                    <button class="pagination-btn" 
                            onclick="localizer.showDictionaryDetail('${id}', ${page + 1}, '${searchQuery.replace(/'/g, "\\'")}')"
                            ${page === totalPages ? 'disabled' : ''}>下一页</button>
                </div>
            `;
        } else {
            paginationHtml = `<div class="pagination"><span class="pagination-info">共 ${totalItems} 条</span></div>`;
        }

        detailView.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: start;">
                <div>
                    <h2 class="detail-title">${this.escapeHtml(dict.name)}</h2>
                    <div class="detail-meta">
                        <span>📦 ${this.getDictSourceLabel(dict.source)}</span>
                        <span>📝 ${dict.entries} 词条</span>
                        <span>📅 ${this.formatDate(dict.createdAt)}</span>
                        <span>${dict.enabled ? '✅ 已启用' : '❌ 已禁用'}</span>
                    </div>
                </div>
            </div>
            
            <p><strong>描述：</strong>${this.escapeHtml(dict.description || '无描述')}</p>
            
            <div class="detail-actions">
                <button class="btn btn-primary" onclick="localizer.exportDictionary('${dict.id}')">
                    📥 导出
                </button>
                ${!isBuiltin ? `
                    <button class="btn btn-danger" onclick="localizer.removeDictionary('${dict.id}')">
                        🗑️ 删除
                    </button>
                ` : ''}
            </div>
            
            <div class="entries-preview">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                    <h3>词条预览 (可直接编辑)</h3>
                    <div class="search-box">
                        <input type="text" 
                               id="dictSearchInput_${dict.id}"
                               class="search-input" 
                               placeholder="🔍 搜索源文本或翻译..."
                               value="${this.escapeHtml(searchQuery)}"
                               onkeyup="if(event.key==='Enter') localizer.searchDictionary('${dict.id}', this.value)">
                        <button class="btn-small" onclick="localizer.searchDictionary('${dict.id}', document.getElementById('dictSearchInput_${dict.id}').value)">
                            搜索
                        </button>
                        ${searchQuery ? `
                            <button class="btn-small btn-secondary" onclick="localizer.showDictionaryDetail('${dict.id}', 1, '')">
                                清除
                            </button>
                        ` : ''}
                    </div>
                </div>
                <table class="entries-table">
                    <thead>
                        <tr>
                            <th style="width: 50%">源文本</th>
                            <th style="width: 50%">翻译</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${entryRowsHtml || '<tr><td colspan="2" style="text-align:center; padding:20px; color:#999;">未找到匹配的词条</td></tr>'}
                    </tbody>
                </table>
                ${paginationHtml}
            </div>
        `;
    }

    /**
     * 搜索词典
     */
    searchDictionary(dictId, query) {
        this.showDictionaryDetail(dictId, 1, query);
    }

    /**
     * 保存词典条目
     */
    saveDictionaryEntry(dictId, source, newTarget) {
        const dict = this.dictionaryLoader.getDictionary(dictId);
        if (dict) {
            dict.data[source] = newTarget;
            dict.updatedAt = new Date().toISOString();
            this.dictionaryLoader.save();
            // 不刷新整个列表，以免丢失输入焦点或滚动位置
            // console.log(`Updated entry: ${source} -> ${newTarget}`);
        }
    }

    /**
     * 显示空状态
     */
    showEmptyState() {
        const detailView = document.getElementById('detailView');
        const emptyState = document.getElementById('emptyState');
        const addForm = document.getElementById('addForm');

        detailView.classList.remove('active');
        addForm.classList.remove('active');
        emptyState.style.display = 'block';
    }

    /**
     * 显示添加表单
     */
    showAddForm() {
        const detailView = document.getElementById('detailView');
        const emptyState = document.getElementById('emptyState');
        const addForm = document.getElementById('addForm');

        detailView.classList.remove('active');
        emptyState.style.display = 'none';
        addForm.classList.add('active');
    }

    /**
     * 绑定标签页切换
     */
    bindTabSwitching() {
        const tabs = document.querySelectorAll('.tab');
        const tabContents = document.querySelectorAll('.tab-content');

        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const targetTab = tab.dataset.tab;

                // 切换标签激活状态
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');

                // 切换内容显示
                tabContents.forEach(content => {
                    content.classList.remove('active');
                });
                document.getElementById(`tab${targetTab.charAt(0).toUpperCase() + targetTab.slice(1)}`).classList.add('active');
            });
        });
    }

    /**
     * 绑定词典表单事件
     */
    bindDictionaryFormEvents() {
        // 文件选择
        const fileInput = document.getElementById('dictFileInput');
        const fileName = document.getElementById('fileName');
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                fileName.textContent = e.target.files[0].name;
            } else {
                fileName.textContent = '未选择文件';
            }
        });

        // 从文件上传
        document.getElementById('uploadDictBtn').addEventListener('click', () => {
            this.handleFileUpload();
        });

        // 从URL加载
        document.getElementById('loadUrlBtn').addEventListener('click', () => {
            this.handleUrlLoad();
        });

        // 手动创建
        document.getElementById('createDictBtn').addEventListener('click', () => {
            this.handleManualCreate();
        });

        // 取消按钮
        ['cancelAddBtn', 'cancelUrlBtn', 'cancelManualBtn'].forEach(btnId => {
            document.getElementById(btnId).addEventListener('click', () => {
                this.showEmptyState();
            });
        });
    }

    /**
     * 处理文件上传
     */
    async handleFileUpload() {
        const fileInput = document.getElementById('dictFileInput');
        const file = fileInput.files[0];

        if (!file) {
            alert('请选择文件');
            return;
        }

        try {
            await this.dictionaryLoader.loadFromFile(file);
            alert('词典添加成功！');
            this.renderDictionaryList();
            this.showEmptyState();
            fileInput.value = '';
            document.getElementById('fileName').textContent = '未选择文件';
        } catch (error) {
            alert('添加失败: ' + error.message);
        }
    }

    /**
     * 处理URL加载
     */
    async handleUrlLoad() {
        const url = document.getElementById('dictUrl').value.trim();

        if (!url) {
            alert('请输入URL');
            return;
        }

        try {
            await this.dictionaryLoader.loadFromURL(url);
            alert('词典加载成功！');
            this.renderDictionaryList();
            this.showEmptyState();
            document.getElementById('dictUrl').value = '';
        } catch (error) {
            alert('加载失败: ' + error.message);
        }
    }

    /**
     * 处理手动创建
     */
    handleManualCreate() {
        const name = document.getElementById('dictName').value.trim();
        const desc = document.getElementById('dictDesc').value.trim();
        const entriesText = document.getElementById('dictEntries').value.trim();

        if (!name) {
            alert('请输入词典名称');
            return;
        }

        if (!entriesText) {
            alert('请输入词条');
            return;
        }

        try {
            const entries = JSON.parse(entriesText);
            this.dictionaryLoader.addDictionary(name, entries, {
                description: desc
            });
            alert('词典创建成功！');
            this.renderDictionaryList();
            this.showEmptyState();

            // 清空表单
            document.getElementById('dictName').value = '';
            document.getElementById('dictDesc').value = '';
            document.getElementById('dictEntries').value = '';
        } catch (error) {
            alert('创建失败: ' + error.message + '\n请检查JSON格式是否正确');
        }
    }

    /**
     * 切换词典启用状态
     */
    toggleDictionary(id, enabled) {
        this.dictionaryLoader.toggleDictionary(id, enabled);
        this.renderDictionaryList();
    }

    /**
     * 删除词典
     */
    removeDictionary(id) {
        if (confirm('确定要删除这个词典吗？此操作不可恢复。')) {
            this.dictionaryLoader.removeDictionary(id);
            this.renderDictionaryList();
            this.showEmptyState();
        }
    }

    /**
     * 导出词典
     */
    exportDictionary(id) {
        try {
            const jsonData = this.dictionaryLoader.exportDictionary(id);
            const dict = this.dictionaryLoader.getDictionary(id);
            const blob = new Blob([jsonData], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${dict.name}.json`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            alert('导出失败: ' + error.message);
        }
    }

    /**
     * 获取词典来源标签
     */
    getDictSourceLabel(source) {
        const labels = {
            'builtin': '内置',
            'custom': '自定义',
            'imported': '导入',
            'url': 'URL',
            'file': '文件'
        };
        return labels[source] || source;
    }

    /**
     * 格式化日期
     */
    formatDate(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diff = now - date;
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) return '今天';
        if (days === 1) return '昨天';
        if (days < 7) return `${days}天前`;
        if (days < 30) return `${Math.floor(days / 7)}周前`;
        if (days < 365) return `${Math.floor(days / 30)}个月前`;
        return `${Math.floor(days / 365)}年前`;
    }

    // 跳过翻译
    skipTranslation(id) {
        this.reviewManager.skipTranslation(id);
        this.renderReviewTable();
    }

    // 恢复翻译（取消跳过）
    unskipTranslation(id) {
        this.reviewManager.unskipTranslation(id);
        this.renderReviewTable();
    }

    // 更新 AI 设置的 placeholder
    updateAiSettingsPlaceholder() {
        const protocol = document.getElementById('aiProtocol').value;
        const baseUrlInput = document.getElementById('aiBaseUrl');

        switch (protocol) {
            case 'openai':
                baseUrlInput.value = 'http://127.0.0.1:8045/v1';
                break;
            case 'anthropic':
                baseUrlInput.value = 'http://127.0.0.1:8045';
                break;
            case 'gemini':
                baseUrlInput.value = 'http://127.0.0.1:8045';
                break;
        }
    }

    // 绑定 AI 配置事件
    bindAiConfigEvents() {
        // 打开/关闭模态框
        const modal = document.getElementById('aiConfigModal');
        const openBtn = document.getElementById('openAiConfigBtn');
        const closeBtn = document.getElementById('closeAiConfigBtn');
        const saveConfigBtn = document.getElementById('saveAiConfigBtn');

        if (openBtn) {
            openBtn.addEventListener('click', () => this.openAiConfig());
            // 确保AI模式选中时显示按钮
            document.querySelectorAll('input[name="translateMode"]').forEach(radio => {
                radio.addEventListener('change', (e) => {
                    if (e.target.value === 'ai') {
                        openBtn.classList.remove('hidden');
                    } else {
                        openBtn.classList.add('hidden');
                    }
                });
            });
            // 初始化状态
            const isAiMode = document.querySelector('input[name="translateMode"][value="ai"]').checked;
            if (isAiMode) openBtn.classList.remove('hidden');
        }

        if (closeBtn) closeBtn.addEventListener('click', () => modal.style.display = 'none');
        window.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });

        if (saveConfigBtn) saveConfigBtn.addEventListener('click', () => this.saveAiConfig());

        // Tab 切换
        const tabs = document.querySelectorAll('.config-tabs .tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
                document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
            });
        });

        // Prompt 管理事件
        document.getElementById('currentPromptId') ? .addEventListener('change', (e) => this.updatePromptPreview(e.target.value));
        document.getElementById('newPromptBtn') ? .addEventListener('click', () => this.resetPromptForm());
        document.getElementById('savePromptBtn') ? .addEventListener('click', () => this.savePrompt());
        document.getElementById('deletePromptBtn') ? .addEventListener('click', () => this.deletePrompt());
    }

    openAiConfig() {
        const modal = document.getElementById('aiConfigModal');
        modal.style.display = 'block';
        this.renderPromptList();

        // 加载当前 Prompt 选择
        const select = document.getElementById('currentPromptId');
        if (select && this.translator.currentPromptTemplate) {
            // 尝试找到匹配的 ID
            const prompt = this.promptManager.getAll().find(p => p.content === this.translator.currentPromptTemplate);
            if (prompt) {
                select.value = prompt.id;
                this.updatePromptPreview(prompt.id);
            }
        } else if (select) {
            this.updatePromptPreview(select.value);
        }
    }

    saveAiConfig() {
        // 保存 API 设置
        const aiProtocol = document.getElementById('aiProtocol').value;
        const aiBaseUrl = document.getElementById('aiBaseUrl').value;
        const aiApiKey = document.getElementById('aiApiKey').value;
        const aiModel = document.getElementById('aiModel').value;
        const aiFullFile = document.getElementById('aiFullFile').checked;
        const currentPromptId = document.getElementById('currentPromptId').value;

        // 验证 Prompt
        const prompt = this.promptManager.get(currentPromptId);
        const promptContent = prompt ? prompt.content : null;

        if (this.translator) {
            this.translator.apiConfig = {
                protocol: aiProtocol,
                baseUrl: aiBaseUrl,
                apiKey: aiApiKey,
                model: aiModel,
                fullFileMode: aiFullFile
            };
            this.translator.setPrompt(promptContent);
        }

        document.getElementById('aiConfigModal').style.display = 'none';
        alert('配置已保存！');
    }

    // Prompt 管理
    renderPromptList() {
        const list = document.getElementById('promptList');
        const select = document.getElementById('currentPromptId');
        if (!list || !select) return;

        const prompts = this.promptManager.getAll();
        const currentVal = select.value; // 保持选中状态

        list.innerHTML = '';
        select.innerHTML = '';

        prompts.forEach(p => {
            // 侧边栏列表项
            const item = document.createElement('div');
            item.className = 'prompt-item';
            item.innerHTML = `<strong>${p.name}</strong><br><small>${p.description || ''}</small>`;
            if (p.builtIn) item.innerHTML += ' <span class="badge">内置</span>';
            item.onclick = () => this.loadPromptToEditor(p.id);
            list.appendChild(item);

            // 下拉选项
            const option = document.createElement('option');
            option.value = p.id;
            option.textContent = p.name;
            select.appendChild(option);
        });

        if (currentVal) select.value = currentVal;
    }

    loadPromptToEditor(id) {
        const prompt = this.promptManager.get(id);
        if (!prompt) return;

        document.getElementById('editPromptName').value = prompt.name;
        document.getElementById('editPromptDesc').value = prompt.description || '';
        document.getElementById('editPromptContent').value = prompt.content;

        // 存储当前编辑 ID
        document.getElementById('savePromptBtn').dataset.id = prompt.id;

        // 内置模板处理
        const deleteBtn = document.getElementById('deletePromptBtn');
        const nameInput = document.getElementById('editPromptName');
        if (prompt.builtIn) {
            deleteBtn.disabled = true;
            nameInput.disabled = true; // 内置名称不可改，可以复制
            document.getElementById('promptMsg').textContent = '内置模板不可删除，保存将创建副本（暂未实现副本逻辑，建议新建）';
            // 实际逻辑：如果保存内置模板，抛错 PromptManager 会拦截
        } else {
            deleteBtn.disabled = false;
            nameInput.disabled = false;
            document.getElementById('promptMsg').textContent = '';
        }
    }

    resetPromptForm() {
        document.getElementById('editPromptName').value = '新模板';
        document.getElementById('editPromptName').disabled = false;
        document.getElementById('editPromptDesc').value = '';
        document.getElementById('editPromptContent').value = '';
        delete document.getElementById('savePromptBtn').dataset.id;
        document.getElementById('deletePromptBtn').disabled = true;
        document.getElementById('promptMsg').textContent = '正在新建模板...';
    }

    savePrompt() {
        const id = document.getElementById('savePromptBtn').dataset.id;
        const name = document.getElementById('editPromptName').value;
        const description = document.getElementById('editPromptDesc').value;
        const content = document.getElementById('editPromptContent').value;
        const msg = document.getElementById('promptMsg');

        if (!name || !content) {
            alert('名称和内容不能为空');
            return;
        }

        try {
            if (id) {
                // 更新
                if (this.promptManager.get(id).builtIn) {
                    // 如果是内置，询问是否创建副本
                    if (confirm('内置模板不可修改。是否创建为新模板？')) {
                        this.promptManager.add({
                            name: name + " (副本)",
                            description,
                            content
                        });
                        msg.textContent = '已创建副本';
                    }
                } else {
                    this.promptManager.update(id, {
                        name,
                        description,
                        content
                    });
                    msg.textContent = '已更新';
                }
            } else {
                // 新建
                this.promptManager.add({
                    name,
                    description,
                    content
                });
                msg.textContent = '已创建';
            }
            this.renderPromptList();
        } catch (e) {
            alert(e.message);
        }
    }

    deletePrompt() {
        const id = document.getElementById('savePromptBtn').dataset.id;
        if (!id) return;
        if (confirm('确定删除此模板吗？')) {
            try {
                this.promptManager.delete(id);
                this.resetPromptForm();
                this.renderPromptList();
            } catch (e) {
                alert(e.message);
            }
        }
    }

    updatePromptPreview(id) {
        const prompt = this.promptManager.get(id);
        const preview = document.getElementById('promptPreview');
        if (prompt && preview) {
            preview.textContent = prompt.content.substring(0, 100) + '...';
            preview.title = prompt.content;
        }
    }
}

// 全局实例
let localizer;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    localizer = new FrontendLocalizer();
});
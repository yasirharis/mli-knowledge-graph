// src/ui.js
// UI rendering and updates

export class UIManager {
    constructor() {
        this.elements = this._cacheElements();
        this.logEntries = [];
        this.maxLogEntries = 100;
        this.toasts = [];
    }

    _cacheElements() {
        return {
            statusBadge: document.getElementById('statusBadge'),
            repoInfo: document.getElementById('repoInfo'),
            fileCount: document.getElementById('fileCount'),
            totalFiles: document.getElementById('totalFiles'),
            totalSymbols: document.getElementById('totalSymbols'),
            totalLines: document.getElementById('totalLines'),
            languages: document.getElementById('languages'),
            progressFill: document.getElementById('progressFill'),
            log: document.getElementById('log'),
            queryResults: document.getElementById('queryResults'),
            callChainResults: document.getElementById('callChainResults'),
            doctorResults: document.getElementById('doctorResults'),
            languageChart: document.getElementById('languageChart'),
            toastContainer: document.getElementById('toastContainer'),
            repoPath: document.getElementById('repoPath')
        };
    }

    updateStats(stats) {
        this.elements.totalFiles.textContent = stats.totalFiles || 0;
        this.elements.totalSymbols.textContent = stats.totalSymbols || 0;
        this.elements.totalLines.textContent = stats.totalLines || 0;
        this.elements.languages.textContent = Object.keys(stats.languages || {}).length || 0;
        this.elements.fileCount.textContent = `${stats.totalFiles || 0} files`;
    }

    updateStatus(status, message) {
        const badge = this.elements.statusBadge;
        const statusMap = {
            loaded: { class: 'badge-success', text: '✅ Loaded' },
            loading: { class: 'badge-info', text: '⏳ Loading...' },
            cleared: { class: 'badge-neutral', text: 'Cleared' },
            error: { class: 'badge-error', text: '❌ Error' },
            notLoaded: { class: 'badge-neutral', text: 'No Repo Loaded' }
        };

        const state = statusMap[status] || statusMap.notLoaded;
        badge.className = `badge ${state.class}`;
        badge.textContent = message || state.text;
    }

    updateProgress(percent) {
        this.elements.progressFill.style.width = `${Math.min(100, percent)}%`;
    }

    addLog(message, type = 'info') {
        const log = this.elements.log;
        const entry = document.createElement('div');
        entry.className = 'log-entry';
        const time = new Date().toLocaleTimeString();
        entry.innerHTML = `
            <span class="log-time">[${time}]</span>
            <span class="log-${type}">${message}</span>
        `;
        log.appendChild(entry);
        log.scrollTop = log.scrollHeight;
        
        // Limit log entries
        while (log.children.length > this.maxLogEntries) {
            log.removeChild(log.firstChild);
        }
    }

    clearLogs() {
        this.elements.log.innerHTML = `
            <div class="log-entry">
                <span class="log-time">[System]</span>
                <span class="log-info">Logs cleared</span>
            </div>
        `;
    }

    showToast(message, type = 'info') {
        const container = this.elements.toastContainer;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            toast.style.transition = 'all 0.3s';
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    renderQueryResults(results, query) {
        const container = this.elements.queryResults;
        
        if (results.length === 0) {
            container.innerHTML = `<div class="empty-state"><p>No results found for "${query}"</p></div>`;
            return;
        }

        container.innerHTML = `
            <div class="text-muted mb-10">Found ${results.length} result${results.length > 1 ? 's' : ''} for "${query}"</div>
            ${results.slice(0, 50).map(r => this._renderResultItem(r)).join('')}
            ${results.length > 50 ? `<div class="text-muted mt-10">... and ${results.length - 50} more results</div>` : ''}
        `;
    }

    _renderResultItem(result) {
        if (result.match === 'symbol') {
            return `<div class="result-item">
                <div>
                    <span class="symbol-name">${result.name}</span>
                    <span class="symbol-type">${result.type}</span>
                    ${result.args && result.args.length > 0 ? `<span class="symbol-type">(${result.args.join(', ')})</span>` : ''}
                </div>
                <span class="file-path">${result.file}:${result.line}</span>
            </div>`;
        } else if (result.match === 'file') {
            return `<div class="result-item">
                <span class="symbol-name">📄 ${result.file}</span>
                <span class="file-path">File</span>
            </div>`;
        } else if (result.match === 'content') {
            return `<div class="result-item" style="flex-direction:column;align-items:flex-start;">
                <span class="symbol-name">📄 ${result.file}</span>
                ${result.matches.map(m => 
                    `<span class="file-path" style="font-size:12px;">Line ${m.line}: ${m.text}</span>`
                ).join('')}
            </div>`;
        }
        return '';
    }

    renderCallChain(chain, functionName, depth) {
        const container = this.elements.callChainResults;
        
        if (chain.length === 0) {
            container.innerHTML = `<div class="empty-state"><p>No call chain found for "${functionName}"</p></div>`;
            return;
        }

        const directionMap = {
            'caller': '↑',
            'current': '●',
            'callee': '↓'
        };

        const colorMap = {
            'caller': '#d29922',
            'current': '#58a6ff',
            'callee': '#3fb950'
        };

        container.innerHTML = `
            <div class="text-muted mb-10">Call chain for <strong>${functionName}</strong> (depth: ${depth})</div>
            ${chain.map(c => `
                <div class="result-item" style="margin-left:${Math.abs(c.depth) * 20}px;border-left:${c.depth !== 0 ? '2px solid ' + colorMap[c.direction] : 'none'};">
                    <div>
                        <span style="color:${colorMap[c.direction]}">${directionMap[c.direction]}</span>
                        <span class="symbol-name">${c.function}</span>
                        <span class="symbol-type">${c.type || 'unknown'}</span>
                        <span class="symbol-type" style="font-size:10px;color:#8b949e;">depth ${c.depth}</span>
                    </div>
                    <span class="file-path">${c.file}:${c.line || '?'}</span>
                </div>
            `).join('')}
            <div class="text-muted mt-10">Total: ${chain.length} calls</div>
        `;
    }

    renderDiagnostics(results) {
        const container = this.elements.doctorResults;
        
        const statusMap = {
            'healthy': { class: 'badge-success', text: 'HEALTHY' },
            'warning': { class: 'badge-warning', text: 'WARNING' },
            'error': { class: 'badge-error', text: 'ERROR' }
        };
        
        const status = statusMap[results.status] || statusMap.error;
        
        container.innerHTML = `
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                <span class="badge ${status.class}">${status.text}</span>
            </div>
            ${results.issues && results.issues.length > 0 ? `
                <div style="color:#f85149;font-weight:500;">Issues:</div>
                ${results.issues.map(i => `<div class="result-item" style="border-color:#da3633;">❌ ${i}</div>`).join('')}
            ` : ''}
            ${results.warnings && results.warnings.length > 0 ? `
                <div style="color:#d29922;font-weight:500;margin-top:8px;">Warnings:</div>
                ${results.warnings.map(w => `<div class="result-item" style="border-color:#d29922;">⚠️ ${w}</div>`).join('')}
            ` : ''}
            ${results.status === 'healthy' ? '<div style="color:#3fb950;">✅ All systems healthy!</div>' : ''}
        `;
    }

    renderLanguageChart(languages) {
        const container = this.elements.languageChart;
        const entries = Object.entries(languages).sort((a, b) => b[1] - a[1]);
        
        if (entries.length === 0) {
            container.innerHTML = '<div class="empty-state"><p>No languages detected</p></div>';
            return;
        }

        const max = entries[0][1];
        const colors = ['#58a6ff', '#3fb950', '#d29922', '#f85149', '#bc8cff', '#ff7b72', '#79c0ff', '#7ee787'];
        
        container.innerHTML = entries.map(([lang, count], i) => `
            <div style="margin:6px 0;">
                <div style="display:flex;justify-content:space-between;font-size:13px;">
                    <span>${lang}</span>
                    <span>${count} file${count > 1 ? 's' : ''}</span>
                </div>
                <div style="width:100%;height:20px;background:#21262d;border-radius:4px;overflow:hidden;margin-top:2px;">
                    <div style="width:${(count/max)*100}%;height:100%;background:${colors[i % colors.length]};border-radius:4px;transition:width 0.5s;"></div>
                </div>
            </div>
        `).join('');
    }

    updateRepoInfo(info) {
        this.elements.repoInfo.textContent = info;
    }

    updateFileCount(count) {
        this.elements.fileCount.textContent = `${count} files`;
    }
}
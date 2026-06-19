// src/main.js
// Main application entry point

import { RepoMap } from './repomap.js';
import { UIManager } from './ui.js';
import { debounce, isCodeFile } from './utils.js';

// App state
const repoMap = new RepoMap();
const ui = new UIManager();
let isProcessing = false;

// ============================================================
//  FILE LOADING
// ============================================================

async function processDirectory(dirHandle, files, path = '') {
    for await (const [name, handle] of dirHandle.entries()) {
        if (handle.kind === 'directory') {
            // Skip common ignore directories
            const ignoreDirs = ['node_modules', '.git', '__pycache__', 'venv', 'env', 'dist', 'build', 'target', '.idea', '.vscode'];
            if (ignoreDirs.includes(name)) continue;
            await processDirectory(handle, files, `${path}${name}/`);
        } else if (handle.kind === 'file') {
            const ext = name.split('.').pop().toLowerCase();
            if (isCodeFile(name)) {
                const file = await handle.getFile();
                const fileWithPath = new File([file], `${path}${name}`, { type: file.type });
                Object.defineProperty(fileWithPath, 'webkitRelativePath', { value: `${path}${name}` });
                files.push(fileWithPath);
            }
        }
    }
}

async function loadFiles(fileList) {
    if (isProcessing) return;
    
    try {
        isProcessing = true;
        ui.updateStatus('loading', '⏳ Loading...');
        ui.addLog(`Loading ${fileList.length} files...`, 'info');
        ui.showToast(`Loading ${fileList.length} files...`, 'info');
        ui.updateProgress(5);

        const stats = await repoMap.loadFiles(fileList, (progress) => {
            ui.updateProgress(5 + progress * 0.9);
        });
        
        ui.updateProgress(100);
        ui.updateStats(stats);
        ui.updateStatus('loaded', `✅ Loaded (${stats.totalFiles} files)`);
        ui.updateRepoInfo(`📊 ${stats.totalFiles} files, ${stats.totalSymbols} symbols, ${Object.keys(stats.languages).length} languages`);
        ui.renderLanguageChart(stats.languages);
        
        ui.addLog(`✅ Loaded ${stats.totalFiles} files, ${stats.totalSymbols} symbols, ${stats.totalCalls || 0} calls detected`, 'success');
        ui.showToast(`✅ Loaded ${stats.totalFiles} files with ${stats.totalSymbols} symbols`, 'success');
        
        setTimeout(() => ui.updateProgress(0), 1000);
    } catch (err) {
        ui.showToast(`Error loading files: ${err.message}`, 'error');
        ui.addLog(`Error: ${err.message}`, 'error');
        ui.updateStatus('error', '❌ Error loading');
    } finally {
        isProcessing = false;
    }
}

// ============================================================
//  EVENT HANDLERS
// ============================================================

// Load folder
document.getElementById('loadFolderBtn').addEventListener('click', async () => {
    if (isProcessing) return;
    
    try {
        if ('showDirectoryPicker' in window) {
            const dirHandle = await window.showDirectoryPicker();
            ui.updateProgress(5);
            
            const files = [];
            await processDirectory(dirHandle, files);
            ui.updateProgress(20);
            
            if (files.length > 0) {
                await loadFiles(files);
            } else {
                ui.showToast('No code files found in folder', 'warning');
                ui.updateProgress(0);
            }
        } else {
            // Fallback for browsers without showDirectoryPicker
            const input = document.createElement('input');
            input.type = 'file';
            input.webkitdirectory = true;
            input.multiple = true;
            input.onchange = async (e) => {
                const fileList = Array.from(e.target.files);
                if (fileList.length > 0) {
                    await loadFiles(fileList);
                }
            };
            input.click();
        }
    } catch (err) {
        if (err.name !== 'AbortError') {
            ui.showToast(`Error: ${err.message}`, 'error');
            ui.addLog(`Error loading folder: ${err.message}`, 'error');
        }
        ui.updateProgress(0);
    }
});

// Load individual files
document.getElementById('loadFilesBtn').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.py,.js,.ts,.jsx,.tsx,.java,.cpp,.c,.go,.rs,.rb,.php';
    input.onchange = async (e) => {
        const fileList = Array.from(e.target.files);
        if (fileList.length > 0) {
            await loadFiles(fileList);
        }
    };
    input.click();
});

// Clear repository
document.getElementById('clearBtn').addEventListener('click', () => {
    repoMap.files = {};
    repoMap.fileTree = {};
    repoMap.symbols = {};
    repoMap.calls = [];
    repoMap.stats = { totalFiles: 0, totalSymbols: 0, totalLines: 0, languages: {} };
    repoMap.isLoaded = false;
    repoMap.analyzer.graph.clear();
    repoMap.analyzer.reverseGraph.clear();
    repoMap.analyzer.functionMap.clear();
    
    ui.updateStats(repoMap.stats);
    ui.updateStatus('cleared', 'Cleared');
    ui.updateRepoInfo('Repository cleared');
    ui.renderLanguageChart({});
    ui.elements.queryResults.innerHTML = '';
    ui.elements.callChainResults.innerHTML = '';
    ui.elements.doctorResults.innerHTML = '';
    ui.addLog('🗑️ Repository cleared', 'warning');
    ui.showToast('Repository cleared', 'warning');
});

// Query
document.getElementById('queryBtn').addEventListener('click', () => {
    const q = document.getElementById('queryInput').value.trim();
    const type = document.getElementById('queryType').value;
    
    if (!q) {
        ui.showToast('Please enter a search query', 'warning');
        return;
    }
    
    if (!repoMap.isLoaded) {
        ui.showToast('Please load a repository first', 'warning');
        return;
    }

    const results = repoMap.query(q, type);
    ui.renderQueryResults(results, q);
    ui.addLog(`🔍 Query "${q}" (${type}): ${results.length} results`, 'info');
});

document.getElementById('queryInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('queryBtn').click();
});

// Call chain
document.getElementById('callChainBtn').addEventListener('click', () => {
    const func = document.getElementById('callChainInput').value.trim();
    const depth = parseInt(document.getElementById('callChainDepth').value) || 3;
    
    if (!func) {
        ui.showToast('Please enter a function name', 'warning');
        return;
    }
    
    if (!repoMap.isLoaded) {
        ui.showToast('Please load a repository first', 'warning');
        return;
    }

    const chain = repoMap.findCallChain(func, depth);
    ui.renderCallChain(chain, func, depth);
    
    if (chain.length > 0) {
        ui.addLog(`🔗 Call chain for "${func}": ${chain.length} functions found`, 'success');
    } else {
        ui.addLog(`🔗 No call chain found for "${func}"`, 'warning');
    }
});

document.getElementById('callChainInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('callChainBtn').click();
});

// Diagnostics
document.getElementById('doctorBtn').addEventListener('click', () => {
    if (!repoMap.isLoaded) {
        ui.elements.doctorResults.innerHTML = `<div class="text-danger">⚠️ No repository loaded. Please load a folder first.</div>`;
        return;
    }

    const results = repoMap.getDiagnostics();
    ui.renderDiagnostics(results);
    ui.showToast(`Diagnostics: ${results.status}`, results.status === 'healthy' ? 'success' : 'warning');
    ui.addLog(`🩺 Diagnostics: ${results.status} (${results.issues?.length || 0} issues, ${results.warnings?.length || 0} warnings)`, 'info');
});

// ============================================================
//  KEYBOARD SHORTCUTS
// ============================================================

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (document.activeElement?.id === 'queryInput') {
            document.getElementById('queryBtn').click();
        }
        if (document.activeElement?.id === 'callChainInput') {
            document.getElementById('callChainBtn').click();
        }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        document.getElementById('loadFolderBtn').click();
    }
    if (e.key === 'Escape') {
        // Clear search focus
        if (document.activeElement?.tagName === 'INPUT') {
            document.activeElement.blur();
        }
    }
});

// ============================================================
//  INIT
// ============================================================

ui.addLog('🚀 RepoMap loaded - ready to analyze code!', 'success');
ui.addLog('📂 Click "Choose Folder" to load a repository', 'info');
ui.addLog('💡 Tip: Use Ctrl+O to open a folder', 'info');
ui.addLog('🔗 Call chain analysis now detects function calls automatically!', 'info');

console.log('📊 RepoMap (Client-Side) loaded!');
console.log('🔍 All code analysis runs in your browser.');
console.log('📂 No data is sent to any server.');
console.log('⌨️  Shortcuts: Ctrl+O = Open, Ctrl+Enter = Search, Escape = Blur');

// Export for debugging
window.repoMap = repoMap;
window.ui = ui;
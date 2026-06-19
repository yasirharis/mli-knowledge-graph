# src/core.py
import os
import json
from pathlib import Path
from typing import Dict, List, Optional, Set
from datetime import datetime
import hashlib
from .analyzer import CodeAnalyzer
from .parser import CodeParser

class RepoMap:
    """Main repository mapping and analysis engine"""
    
    def __init__(self, repo_path: str):
        self.repo_path = Path(repo_path)
        self.analyzer = CodeAnalyzer()
        self.parser = CodeParser()
        self.index = {}
        self.file_tree = {}
        self.symbols = {}
        self.call_graph = {}
        
    def scan_repository(self) -> Dict:
        """Scan the entire repository and build the map"""
        self.file_tree = self._build_file_tree()
        self.symbols = self._extract_symbols()
        self.call_graph = self._build_call_graph()
        
        return {
            'repo_path': str(self.repo_path),
            'total_files': len(self.file_tree),
            'file_tree': self.file_tree,
            'symbols': self.symbols,
            'call_graph': self.call_graph,
            'last_scan': datetime.now().isoformat()
        }
    
    def _build_file_tree(self) -> Dict:
        """Build hierarchical file tree"""
        tree = {}
        for root, dirs, files in os.walk(self.repo_path):
            # Skip hidden directories and common ignore patterns
            dirs[:] = [d for d in dirs if not d.startswith('.') and d not in ['node_modules', '__pycache__', 'venv', '.git', 'dist', 'build']]
            
            rel_path = Path(root).relative_to(self.repo_path)
            current = tree
            if str(rel_path) != '.':
                for part in rel_path.parts:
                    current = current.setdefault(part, {})
            
            for file in files:
                if file.endswith(('.py', '.js', '.ts', '.java', '.cpp', '.c', '.go', '.rs', '.rb', '.php')):
                    current[file] = {
                        'size': os.path.getsize(os.path.join(root, file)),
                        'modified': datetime.fromtimestamp(os.path.getmtime(os.path.join(root, file))).isoformat(),
                        'type': 'file'
                    }
        return tree
    
    def _extract_symbols(self) -> Dict:
        """Extract code symbols (functions, classes, variables)"""
        symbols = {}
        for root, _, files in os.walk(self.repo_path):
            for file in files:
                if file.endswith(('.py', '.js', '.ts', '.java', '.cpp', '.c')):
                    file_path = Path(root) / file
                    rel_path = str(file_path.relative_to(self.repo_path))
                    try:
                        content = file_path.read_text(encoding='utf-8', errors='ignore')
                        symbols[rel_path] = self.parser.extract_symbols(content, file_path.suffix[1:])
                    except Exception as e:
                        print(f"Error parsing {file_path}: {e}")
        return symbols
    
    def _build_call_graph(self) -> Dict:
        """Build call graph from the codebase"""
        graph = {}
        for file_path, symbols in self.symbols.items():
            for symbol in symbols:
                if symbol['type'] in ['function', 'async_function']:
                    calls = self._find_calls(symbol)
                    if calls:
                        graph[symbol['name']] = {
                            'file': file_path,
                            'calls': calls,
                            'line': symbol.get('line', 0)
                        }
        return graph
    
    def _find_calls(self, symbol: Dict) -> List[str]:
        """Find function calls within a function"""
        # Simplified - would use AST parsing in real implementation
        calls = []
        if 'body' in symbol:
            # Mock implementation - in production, parse the actual code
            pass
        return calls
    
    def get_overview(self) -> Dict:
        """Get repository overview"""
        if not self.index:
            self.index = self.scan_repository()
        
        stats = self._calculate_stats()
        languages = self._get_language_stats()
        
        return {
            'repo_path': str(self.repo_path),
            'total_files': len(self.file_tree),
            'total_symbols': sum(len(symbols) for symbols in self.symbols.values()),
            'languages': languages,
            'stats': stats,
            'last_scan': self.index.get('last_scan', datetime.now().isoformat())
        }
    
    def _calculate_stats(self) -> Dict:
        """Calculate repository statistics"""
        total_lines = 0
        total_size = 0
        file_types = {}
        
        for root, _, files in os.walk(self.repo_path):
            for file in files:
                file_path = Path(root) / file
                try:
                    size = file_path.stat().st_size
                    total_size += size
                    ext = file_path.suffix or 'no_ext'
                    file_types[ext] = file_types.get(ext, 0) + 1
                    
                    if file.endswith(('.py', '.js', '.ts', '.java', '.cpp', '.c', '.go', '.rs')):
                        try:
                            lines = len(file_path.read_text(encoding='utf-8', errors='ignore').splitlines())
                            total_lines += lines
                        except:
                            pass
                except:
                    pass
        
        return {
            'total_lines': total_lines,
            'total_size_mb': total_size / (1024 * 1024),
            'file_types': file_types
        }
    
    def _get_language_stats(self) -> Dict:
        """Get language statistics"""
        languages = {}
        for root, _, files in os.walk(self.repo_path):
            for file in files:
                ext = Path(file).suffix
                lang = self._get_language(ext)
                if lang:
                    languages[lang] = languages.get(lang, 0) + 1
        return languages
    
    @staticmethod
    def _get_language(ext: str) -> Optional[str]:
        """Map file extension to language"""
        mapping = {
            '.py': 'Python',
            '.js': 'JavaScript',
            '.ts': 'TypeScript',
            '.java': 'Java',
            '.cpp': 'C++',
            '.c': 'C',
            '.go': 'Go',
            '.rs': 'Rust',
            '.rb': 'Ruby',
            '.php': 'PHP',
            '.cs': 'C#',
            '.swift': 'Swift'
        }
        return mapping.get(ext)
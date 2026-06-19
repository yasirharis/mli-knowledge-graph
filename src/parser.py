# src/parser.py
import re
from typing import List, Dict, Optional
import ast
import json

class CodeParser:
    """Parse code files to extract symbols"""
    
    def extract_symbols(self, content: str, language: str) -> List[Dict]:
        """Extract symbols based on language"""
        if language == 'py':
            return self._parse_python(content)
        elif language in ['js', 'ts']:
            return self._parse_javascript(content)
        elif language == 'java':
            return self._parse_java(content)
        else:
            return self._parse_generic(content)
    
    def _parse_python(self, content: str) -> List[Dict]:
        """Parse Python code using AST"""
        symbols = []
        try:
            tree = ast.parse(content)
            for node in ast.walk(tree):
                if isinstance(node, ast.FunctionDef):
                    symbols.append({
                        'type': 'function',
                        'name': node.name,
                        'line': node.lineno,
                        'args': [arg.arg for arg in node.args.args],
                        'docstring': ast.get_docstring(node)
                    })
                elif isinstance(node, ast.ClassDef):
                    methods = []
                    for item in node.body:
                        if isinstance(item, ast.FunctionDef):
                            methods.append(item.name)
                    symbols.append({
                        'type': 'class',
                        'name': node.name,
                        'line': node.lineno,
                        'methods': methods,
                        'docstring': ast.get_docstring(node)
                    })
                elif isinstance(node, ast.AsyncFunctionDef):
                    symbols.append({
                        'type': 'async_function',
                        'name': node.name,
                        'line': node.lineno,
                        'args': [arg.arg for arg in node.args.args]
                    })
        except SyntaxError:
            pass
        return symbols
    
    def _parse_javascript(self, content: str) -> List[Dict]:
        """Parse JavaScript/TypeScript code"""
        symbols = []
        # Simplified regex-based parsing
        func_pattern = r'(?:function|const\s+\w+\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|async\s+function)\s+(\w+)\s*\(([^)]*)\)'
        class_pattern = r'class\s+(\w+)\s*(?:extends\s+\w+)?\s*\{'
        arrow_func_pattern = r'const\s+(\w+)\s*=\s*\([^)]*\)\s*=>'
        
        for match in re.finditer(func_pattern, content):
            symbols.append({
                'type': 'function',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1,
                'params': match.group(2).split(',') if match.group(2) and match.group(2).strip() else []
            })
        
        for match in re.finditer(arrow_func_pattern, content):
            symbols.append({
                'type': 'function',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1,
                'params': []
            })
        
        for match in re.finditer(class_pattern, content):
            symbols.append({
                'type': 'class',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1
            })
        
        return symbols
    
    def _parse_java(self, content: str) -> List[Dict]:
        """Parse Java code"""
        symbols = []
        # Simplified parsing
        class_pattern = r'(?:public|private|protected)?\s*(?:static)?\s*class\s+(\w+)'
        method_pattern = r'(?:public|private|protected)?\s*(?:static)?\s*[\w<>\[\]]+\s+(\w+)\s*\(([^)]*)\)'
        interface_pattern = r'interface\s+(\w+)'
        enum_pattern = r'enum\s+(\w+)'
        
        for match in re.finditer(class_pattern, content):
            symbols.append({
                'type': 'class',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1
            })
        
        for match in re.finditer(interface_pattern, content):
            symbols.append({
                'type': 'interface',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1
            })
        
        for match in re.finditer(enum_pattern, content):
            symbols.append({
                'type': 'enum',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1
            })
        
        for match in re.finditer(method_pattern, content):
            symbols.append({
                'type': 'method',
                'name': match.group(1),
                'line': content[:match.start()].count('\n') + 1,
                'params': match.group(2).split(',') if match.group(2) and match.group(2).strip() else []
            })
        
        return symbols
    
    def _parse_generic(self, content: str) -> List[Dict]:
        """Generic parser for unknown languages"""
        symbols = []
        # Look for common patterns
        patterns = [
            (r'(?:def|function|void|async\s+function)\s+(\w+)\s*\(', 'function'),
            (r'(?:class|struct|interface|trait)\s+(\w+)', 'class')
        ]
        
        for pattern, symbol_type in patterns:
            for match in re.finditer(pattern, content):
                symbols.append({
                    'type': symbol_type,
                    'name': match.group(1),
                    'line': content[:match.start()].count('\n') + 1
                })
        
        return symbols
# src/analyzer.py
from typing import Dict, List, Set, Optional
from collections import defaultdict

class CodeAnalyzer:
    """Analyze code relationships and dependencies"""
    
    def __init__(self):
        self.graph = {}
        self.dependencies = defaultdict(set)
        self.reverse_graph = defaultdict(set)
        
    def analyze_dependencies(self, symbols: Dict) -> Dict:
        """Analyze dependencies between files/modules"""
        for file_path, symbol_list in symbols.items():
            for symbol in symbol_list:
                if symbol['type'] in ['function', 'async_function']:
                    self._add_function_dependencies(file_path, symbol)
                elif symbol['type'] == 'class':
                    self._add_class_dependencies(file_path, symbol)
        
        return {
            'nodes': len(self.graph),
            'edges': sum(len(v.get('calls', [])) for v in self.graph.values()),
            'dependencies': dict(self.dependencies)
        }
    
    def _add_function_dependencies(self, file_path: str, symbol: Dict):
        """Add function-level dependencies"""
        func_name = symbol['name']
        if func_name not in self.graph:
            self.graph[func_name] = {
                'type': 'function',
                'file': file_path,
                'calls': []
            }
    
    def _add_class_dependencies(self, file_path: str, symbol: Dict):
        """Add class-level dependencies"""
        class_name = symbol['name']
        if class_name not in self.graph:
            self.graph[class_name] = {
                'type': 'class',
                'file': file_path,
                'methods': symbol.get('methods', []),
                'calls': []
            }
    
    def find_call_chain(self, function_name: str, depth: int = 3) -> List[Dict]:
        """Find call chain for a specific function"""
        if function_name not in self.graph:
            return []
        
        chain = []
        
        def traverse(node: str, current_depth: int, visited: Set[str]):
            if current_depth > depth or len(chain) > 50 or node in visited:
                return
            
            visited.add(node)
            node_data = self.graph.get(node, {})
            
            chain.append({
                'function': node,
                'depth': current_depth,
                'file': node_data.get('file', 'unknown'),
                'callers': [],  # Would need reverse lookup
                'callees': node_data.get('calls', [])
            })
            
            for callee in node_data.get('calls', []):
                traverse(callee, current_depth + 1, visited)
        
        traverse(function_name, 0, set())
        return chain
    
    def find_impact_analysis(self, file_path: str) -> Dict:
        """Find impact of changes to a file"""
        impacted = set()
        for node, data in self.graph.items():
            if data.get('file') == file_path:
                # Find all nodes that depend on this file
                for other_node, other_data in self.graph.items():
                    if file_path in other_data.get('file', ''):
                        impacted.add(other_node)
        
        return {
            'file': file_path,
            'impacted_functions': list(impacted),
            'total_impacted': len(impacted)
        }
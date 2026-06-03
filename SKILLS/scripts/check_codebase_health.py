#!/usr/bin/env python3
import os
import re
import subprocess
import sys
import json
import argparse
import urllib.request
import time

# ANSI color codes for premium terminal formatting
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
CYAN = '\033[96m'
BOLD = '\033[1m'
UNDERLINE = '\033[4m'
RESET = '\033[0m'

def get_project_root():
    # Resolve the project root dynamically
    script_dir = os.path.dirname(os.path.abspath(__file__))
    if 'SKILLS' in script_dir:
        return os.path.abspath(os.path.join(script_dir, '..', '..'))
    return script_dir

def check_unused_packages(project_path, dependencies, target_dir_name):
    """
    Recursively scans JS/TS files to check if each package listed in dependencies
    is imported anywhere.
    """
    target_path = os.path.join(project_path, target_dir_name, 'src')
    if not os.path.exists(target_path):
        return []
        
    used_deps = set()
    # Common packages that might not be imported directly in code but are required
    ignored_deps = {
        'react', 'react-dom', 'typescript', 'vite', 'eslint', 'globals', 
        '@types/node', '@types/react', '@types/react-dom', '@vitejs/plugin-react',
        'typescript-eslint', 'eslint-plugin-react-hooks', 'eslint-plugin-react-refresh',
        '@eslint/js', 'concurrently', 'tsx', '@types/better-sqlite3', '@types/pg',
        '@hono/node-server', 'hono', 'better-sqlite3', 'pg'
    }
    
    for root, _, files in os.walk(target_path):
        for file in files:
            if file.endswith(('.ts', '.tsx', '.js', '.jsx')):
                file_path = os.path.join(root, file)
                try:
                    with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                        content = f.read()
                        for dep in dependencies:
                            # Search for import/require statements matching the package
                            if f"from '{dep}'" in content or f'from "{dep}"' in content or f"require('{dep}')" in content or f'require("{dep}")' in content:
                                used_deps.add(dep)
                except Exception:
                    pass
                    
    unused = [dep for dep in dependencies if dep not in used_deps and dep not in ignored_deps]
    return unused

def check_hardcoded_theme_values(project_path):
    """
    Scans files in frontend/src/ for hardcoded CSS variables/colors:
    - Hex colors (#[0-9a-fA-F]{3,8})
    - rgb/rgba color definitions
    - Hardcoded border-radius (border-radius: <number>px or borderRadius: <number>)
    - Hardcoded font-size (font-size: <number>px or fontSize: <number>)
    """
    frontend_src = os.path.join(project_path, 'frontend', 'src')
    if not os.path.exists(frontend_src):
        return []
        
    issues = []
    
    # Parse defined CSS variables from variables.css
    variables_css = os.path.join(frontend_src, 'css', 'variables.css')
    defined_vars = set()
    if os.path.exists(variables_css):
        try:
            with open(variables_css, 'r', encoding='utf-8') as vf:
                for line in vf:
                    m = re.match(r'\s*(--[a-zA-Z0-9_-]+)\s*:', line)
                    if m:
                        defined_vars.add(m.group(1))
        except Exception:
            pass

    # Regex rules
    hex_pat = re.compile(r'#(?:[0-9a-fA-F]{3,4}){1,2}\b')
    rgb_pat = re.compile(r'\brgb[a]?\([^)]+\)')
    
    # Matches border-radius: 8px or borderRadius: 8 or borderRadius: "8px"
    border_radius_pat = re.compile(r'\bborder-radius\s*:\s*(\d+)(?:px|rem|em)\b|borderRadius\s*:\s*[\'"]?(\d+)(?:px|rem|em)?[\'"]?\b')
    
    # Matches font-size: 14px or fontSize: 14 or fontSize: "14px"
    font_size_pat = re.compile(r'\bfont-size\s*:\s*(\d+)(?:px|rem|em)\b|fontSize\s*:\s*[\'"]?(\d+)(?:px|rem|em)?[\'"]?\b')

    # Matches CSS variables var(--var-name)
    var_pat = re.compile(r'var\((--[a-zA-Z0-9_-]+)')

    for root, _, files in os.walk(frontend_src):
        # Exclude variables.css to avoid flagging definitions
        for file in files:
            if file.endswith(('.tsx', '.jsx', '.ts', '.js', '.css')) and file != 'variables.css':
                file_path = os.path.join(root, file)
                rel_file = os.path.relpath(file_path, project_path)
                try:
                    with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                        for line_idx, line in enumerate(f, 1):
                            stripped = line.strip()
                            if stripped.startswith('//') or stripped.startswith('*') or stripped.startswith('/*'):
                                continue
                                
                            # 1. HEX colors
                            hex_matches = hex_pat.findall(line)
                            for match in hex_matches:
                                # Ignore transparency or common mocks if they are comments or not values
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Hardcoded HEX Color',
                                    'detail': match,
                                    'suggestion': 'Use CSS theme variables (e.g. var(--border-color))'
                                })
                                
                            # 2. RGB/RGBA colors
                            rgb_matches = rgb_pat.findall(line)
                            for match in rgb_matches:
                                # Allow alpha channels if using variables (like color-mix) or common overlays
                                if 'var(' not in match:
                                    issues.append({
                                        'file': rel_file,
                                        'line': line_idx,
                                        'type': 'Hardcoded RGB/RGBA Color',
                                        'detail': match,
                                        'suggestion': 'Use CSS theme variables or color-mix() with variables'
                                    })
                                    
                            # 3. Border radius
                            br_match = border_radius_pat.search(line)
                            if br_match:
                                val = br_match.group(1) or br_match.group(2)
                                # Allow 0 or 50% border radius
                                if val and float(val) > 0 and '50%' not in line:
                                    issues.append({
                                        'file': rel_file,
                                        'line': line_idx,
                                        'type': 'Hardcoded Border Radius',
                                        'detail': f'radius {val}px',
                                        'suggestion': 'Use var(--border-radius-sm), var(--border-radius-md) or var(--border-radius-lg)'
                                    })
                                    
                            # 4. Font size
                            fs_match = font_size_pat.search(line)
                            if fs_match:
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Hardcoded Font Size',
                                    'detail': f'fontSize {fs_match.group(1) or fs_match.group(2)}px',
                                    'suggestion': 'Define sizing using central css classes or standard variables'
                                })
                                
                            # 5. Undefined CSS theme variables
                            var_matches = var_pat.findall(line)
                            for match in var_matches:
                                if match not in defined_vars:
                                    issues.append({
                                        'file': rel_file,
                                        'line': line_idx,
                                        'type': 'Undefined CSS Theme Variable',
                                        'detail': match,
                                        'suggestion': f'Variable "{match}" is not defined in variables.css'
                                    })
                except Exception:
                    pass
                    
    return issues

def check_reusable_component_violations(project_path):
    """
    Checks for violations of reusable component usages in frontend/src:
    - Direct `<input` tag instead of `<Input`
    - Raw `alert(` or `confirm(` instead of toast/confirm context
    - Raw `<select` instead of custom `<Dropdown`
    """
    frontend_src = os.path.join(project_path, 'frontend', 'src')
    if not os.path.exists(frontend_src):
        return []
        
    issues = []
    
    input_tag_pat = re.compile(r'<input\b')
    select_tag_pat = re.compile(r'<select\b')
    alert_pat = re.compile(r'\balert\(')
    confirm_pat = re.compile(r'\bconfirm\(')

    for root, _, files in os.walk(frontend_src):
        for file in files:
            # Skip checking the component libraries themselves to avoid self-flagging
            if file in ['Input.tsx', 'Modal.tsx', 'Dropdown.tsx', 'ConfirmContext.tsx', 'ToastContext.tsx']:
                continue
                
            if file.endswith(('.tsx', '.jsx')):
                file_path = os.path.join(root, file)
                rel_file = os.path.relpath(file_path, project_path)
                try:
                    with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                        for line_idx, line in enumerate(f, 1):
                            stripped = line.strip()
                            if stripped.startswith('//') or stripped.startswith('*') or stripped.startswith('/*') or 'ignore-reusable' in line or 'eslint-disable-next-line' in line:
                                continue
                                
                            # 1. Direct <input
                            if input_tag_pat.search(line) and 'type="checkbox"' not in line and 'type="radio"' not in line and "type='checkbox'" not in line and "type='radio'" not in line:
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Direct <input> Tag Usage',
                                    'detail': '<input />',
                                    'suggestion': 'Use custom reusable <Input /> component from components/ui/Input'
                                })
                                
                            # 2. Direct <select
                            if select_tag_pat.search(line):
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Direct <select> Tag Usage',
                                    'detail': '<select />',
                                    'suggestion': 'Use custom reusable <Dropdown /> component from components/ui/Dropdown'
                                })
                                
                            # 3. alert()
                            if alert_pat.search(line):
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Direct window.alert() usage',
                                    'detail': 'alert(...)',
                                    'suggestion': 'Use useToast() context for premium styled banners'
                                })
                                
                            # 4. confirm()
                            if confirm_pat.search(line):
                                issues.append({
                                    'file': rel_file,
                                    'line': line_idx,
                                    'type': 'Direct window.confirm() usage',
                                    'detail': 'confirm(...)',
                                    'suggestion': 'Use useConfirm() context to render interactive confirmation modals'
                                })
                except Exception:
                    pass
                    
    return issues

def scan_security_issues(project_path):
    """
    Static Code Security Analysis (Regex scans for injection and leaks)
    """
    rules = [
        {
            'id': 'SEC-SQL-INJECTION',
            'name': 'Potential SQL Injection / Dynamic SQL Concatenation',
            'description': 'Avoid interpolating variables or concatenating string inputs directly inside SQL statements. Use parameterized queries instead.',
            'regex': re.compile(r'(?:\.prepare|\.query|\.exec)\s*\(\s*(?:`[^`]*\$\{[^}]+\}[^`]*`|"[^"]*"\s*\+\s*\w+|\'[^\']*\'\s*\+\s*\w+|\w+\s*\+\s*["\'`])')
        },
        {
            'id': 'SEC-SHELL-EXECUTION',
            'name': 'Command Injection / System Process Spawning',
            'description': 'Spawning child processes or executing system shell commands with dynamic parameters can lead to command injection.',
            'regex': re.compile(r'(?<!\.)\b(?:exec|execSync|spawn|spawnSync|fork)\s*\(')
        },
        {
            'id': 'SEC-HARDCODED-SECRET',
            'name': 'Potential Hardcoded Secret / Credential',
            'description': 'Found variables that look like API keys, secrets, or passwords assigned to string literals.',
            'regex': re.compile(r'\b(?:password|passwd|secret|api_key|token|private_key)\s*[:=]\s*[\'"`][a-zA-Z0-9_\-\.\+=]{8,}[\'"`]', re.IGNORECASE)
        },
        {
            'id': 'SEC-WILDCARD-CORS',
            'name': 'Loose CORS Wildcard Configuration',
            'description': 'Wildcard CORS headers (* or unrestricted regex) allow any domain to access API routes.',
            'regex': re.compile(r'cors\s*\(\s*\{\s*origin\s*:\s*[\'"]\*[\'"]')
        }
    ]
    
    findings = []
    
    for folder in ['frontend', 'backend']:
        dir_path = os.path.join(project_path, folder, 'src')
        if not os.path.exists(dir_path):
            continue
            
        for root, _, files in os.walk(dir_path):
            for file in files:
                if file.endswith(('.js', '.ts', '.tsx', '.jsx')):
                    file_path = os.path.join(root, file)
                    rel_file = os.path.relpath(file_path, project_path)
                    try:
                        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                            for line_idx, line in enumerate(f, 1):
                                # Ignore comments & false positives
                                if line.strip().startswith('//') or 'ignore-security' in line or 'eslint-disable-next-line' in line:
                                    continue
                                for rule in rules:
                                    if rule['regex'].search(line):
                                        findings.append({
                                            'ruleId': rule['id'],
                                            'ruleName': rule['name'],
                                            'description': rule['description'],
                                            'file': rel_file,
                                            'line': line_idx,
                                            'codeSnippet': line.strip()
                                        })
                    except Exception:
                        pass
                        
    return findings

def check_perf_and_latency():
    """
    Measure local bundle size and backend endpoints latency
    """
    assets = []
    latency = []
    
    project_root = get_project_root()
    dist_path = os.path.join(project_root, 'frontend', 'dist', 'assets')
    
    # 1. Size checks
    if os.path.exists(dist_path):
        for file in os.listdir(dist_path):
            file_path = os.path.join(dist_path, file)
            size_kb = os.path.getsize(file_path) / 1024
            file_type = 'JavaScript' if file.endswith('.js') else 'CSS' if file.endswith('.css') else 'Other'
            assets.append({
                'file': file,
                'type': file_type,
                'sizeKb': round(size_kb, 2)
            })
            
    # 2. Latency checks
    endpoints = [
        {'url': 'http://localhost:3003/', 'path': '/'},
        {'url': 'http://localhost:3003/projects', 'path': '/projects'},
        {'url': 'http://localhost:3003/saved-connections', 'path': '/saved-connections'}
    ]
    
    for ep in endpoints:
        start_time = time.time()
        try:
            req = urllib.request.Request(ep['url'], method='GET')
            with urllib.request.urlopen(req, timeout=2.0) as response:
                status = response.status
                latency_ms = round((time.time() - start_time) * 1000, 2)
                latency.append({
                    'endpoint': ep['path'],
                    'status': status,
                    'latencyMs': latency_ms,
                    'success': True
                })
        except Exception as e:
            latency.append({
                'endpoint': ep['path'],
                'success': False,
                'error': str(e)
            })
            
    return assets, latency

def run_npm_audit(project_path, target_dir_name):
    dir_path = os.path.join(project_path, target_dir_name)
    if not os.path.exists(dir_path):
        return {'total': 0, 'error': 'Directory not found'}
        
    try:
        # Run npm audit
        res = subprocess.run(['npm', 'audit', '--json'], capture_output=True, text=True, cwd=dir_path)
        data = json.loads(res.stdout)
        return data.get('metadata', {}).get('vulnerabilities', {})
    except Exception as e:
        return {'total': 0, 'error': str(e)}

def run_linter(project_path):
    frontend_dir = os.path.join(project_path, 'frontend')
    if not os.path.exists(frontend_dir):
        return []
        
    print(f"{BLUE}⏳ Running ESLint code quality checks...{RESET}")
    try:
        res = subprocess.run(['npx', 'eslint', '--format', 'json', '.'], capture_output=True, text=True, cwd=frontend_dir)
        # ESLint returns exit code 1 when there are lint errors. Capturing stdout regardless.
        data = json.loads(res.stdout)
        
        issues = []
        for file_entry in data:
            messages = file_entry.get('messages', [])
            if messages:
                rel_file = os.path.relpath(file_entry['filePath'], project_path)
                for msg in messages:
                    issues.append({
                        'file': rel_file,
                        'line': msg.get('line', 0),
                        'column': msg.get('column', 0),
                        'severity': 'ERROR' if msg.get('severity') == 2 else 'WARNING',
                        'message': msg.get('message', ''),
                        'ruleId': msg.get('ruleId', '')
                    })
        return issues
    except Exception as e:
        print(f"{RED}❌ Linter execution failed: {e}{RESET}")
        return []

def run_typecheck(project_path, name):
    dir_path = os.path.join(project_path, name)
    if not os.path.exists(dir_path):
        return False, 0, []
        
    print(f"{BLUE}⏳ Running TypeScript type check for {name}...{RESET}")
    cmd = ['npx', 'tsc', '-b'] if name == 'frontend' else ['npx', 'tsc', '--noEmit']
    
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, cwd=dir_path)
        output = (res.stdout + '\n' + res.stderr).strip()
        
        errors = []
        if res.returncode != 0:
            lines = output.split('\n')
            for line in lines:
                if line.strip() and ('error TS' in line):
                    errors.append(line.strip())
        return res.returncode == 0, len(errors), errors
    except Exception as e:
        return False, 1, [str(e)]

def main():
    parser = argparse.ArgumentParser(description="SQL Notebook Web Codebase Health Check and Diagnostics")
    parser.add_argument('--skip-analyze', action='store_true', help='Skip static analysis (linter & tsc)')
    parser.add_argument('--skip-theme', action='store_true', help='Skip hardcoded theme token audits')
    parser.add_argument('--skip-reusable', action='store_true', help='Skip checking reusable components rules')
    parser.add_argument('--skip-security', action='store_true', help='Skip security scanning')
    parser.add_argument('--skip-perf', action='store_true', help='Skip bundle size and latency checks')
    args = parser.parse_args()

    project_root = get_project_root()
    
    print(f"\n{BOLD}{CYAN}===================================================={RESET}")
    print(f"{BOLD}{CYAN}    SQL NOTEBOOK WEB CODEBASE HEALTH CHECK          {RESET}")
    print(f"{BOLD}{CYAN}===================================================={RESET}\n")

    # 1. Parse dependencies
    print(f"{BLUE}📦 Analyzing package dependencies...{RESET}")
    deps_frontend = []
    deps_backend = []
    try:
        with open(os.path.join(project_root, 'frontend', 'package.json'), 'r') as f:
            f_json = json.load(f)
            deps_frontend = list(f_json.get('dependencies', {}).keys()) + list(f_json.get('devDependencies', {}).keys())
        with open(os.path.join(project_root, 'backend', 'package.json'), 'r') as f:
            b_json = json.load(f)
            deps_backend = list(b_json.get('dependencies', {}).keys()) + list(b_json.get('devDependencies', {}).keys())
    except Exception as e:
        print(f"{RED}⚠️ Failed to parse package.json dependencies: {e}{RESET}")
        
    unused_frontend = check_unused_packages(project_root, deps_frontend, 'frontend')
    unused_backend = check_unused_packages(project_root, deps_backend, 'backend')

    # 2. Run static linter & type checkers
    lint_issues = []
    types_frontend = {'success': True, 'errors': 0, 'details': []}
    types_backend = {'success': True, 'errors': 0, 'details': []}
    
    if not args.skip_analyze:
        lint_issues = run_linter(project_root)
        
        f_ok, f_err_cnt, f_errs = run_typecheck(project_root, 'frontend')
        types_frontend = {'success': f_ok, 'errors': f_err_cnt, 'details': f_errs}
        
        b_ok, b_err_cnt, b_errs = run_typecheck(project_root, 'backend')
        types_backend = {'success': b_ok, 'errors': b_err_cnt, 'details': b_errs}

    # 3. Check for hardcoded spacing and typography
    theme_violations = []
    if not args.skip_theme:
        print(f"{BLUE}🔍 Checking for hardcoded theme tokens...{RESET}")
        theme_violations = check_hardcoded_theme_values(project_root)

    # 4. Check for reusable component violations
    reusable_violations = []
    if not args.skip_reusable:
        print(f"{BLUE}🔍 Checking for reusable component guidelines...{RESET}")
        reusable_violations = check_reusable_component_violations(project_root)

    # 5. Security audit and scanning
    security_regex = []
    audit_frontend = {'total': 0}
    audit_backend = {'total': 0}
    
    if not args.skip_security:
        print(f"{BLUE}🛡️ Running security scanning...{RESET}")
        security_regex = scan_security_issues(project_root)
        audit_frontend = run_npm_audit(project_root, 'frontend')
        audit_backend = run_npm_audit(project_root, 'backend')

    # 6. Performance & Latency checks
    assets, latency = [], []
    if not args.skip_perf:
        print(f"{BLUE}⚡ Benchmarking assets size and local server latency...{RESET}")
        assets, latency = check_perf_and_latency()

    print("\n----------------------------------------------------")
    print(f"{BOLD}{UNDERLINE}DIAGNOSTICS REPORT SUMMARY{RESET}")
    print("----------------------------------------------------\n")

    # Unused dependencies
    total_unused = len(unused_frontend) + len(unused_backend)
    if total_unused > 0:
        print(f"{BOLD}{YELLOW}⚠️  UNUSED PACKAGES ({total_unused}){RESET}")
        if unused_frontend:
            print(f"   Frontend: {', '.join(unused_frontend)}")
        if unused_backend:
            print(f"   Backend: {', '.join(unused_backend)}")
    else:
        print(f"{BOLD}{GREEN}✅ UNUSED PACKAGES (0){RESET}")
    print()

    # ESLint linter
    if args.skip_analyze:
        print(f"{BOLD}{YELLOW}⚠️  ESLINT CODE STYLE (Skipped){RESET}")
    elif lint_issues:
        errors = len([l for l in lint_issues if l['severity'] == 'ERROR'])
        warnings = len([l for l in lint_issues if l['severity'] == 'WARNING'])
        print(f"{BOLD}{RED}❌ ESLINT CODE STYLE ({len(lint_issues)}){RESET}")
        print(f"   Found {errors} errors and {warnings} warnings:")
        for issue in lint_issues:
            color = RED if issue['severity'] == 'ERROR' else YELLOW
            print(f"   {color}•{RESET} [{issue['severity']}] {issue['file']}:{issue['line']}:{issue['column']} -> {issue['message']} ({issue['ruleId']})")
    else:
        print(f"{BOLD}{GREEN}✅ ESLINT CODE STYLE (0){RESET}")
    print()

    # TypeScript
    if args.skip_analyze:
        print(f"{BOLD}{YELLOW}⚠️  TYPESCRIPT COMPILER (Skipped){RESET}")
    else:
        total_tsc = types_frontend['errors'] + types_backend['errors']
        if total_tsc > 0:
            print(f"{BOLD}{RED}❌ TYPESCRIPT COMPILER ({total_tsc}){RESET}")
            if types_frontend['errors'] > 0:
                print(f"   Frontend compiler errors:")
                for err in types_frontend['details']:
                    print(f"     {RED}•{RESET} {err}")
            if types_backend['errors'] > 0:
                print(f"   Backend compiler errors:")
                for err in types_backend['details']:
                    print(f"     {RED}•{RESET} {err}")
        else:
            print(f"{BOLD}{GREEN}✅ TYPESCRIPT COMPILER (0){RESET}")
    print()

    # Theme Token checks
    if args.skip_theme:
        print(f"{BOLD}{YELLOW}⚠️  THEME TOKEN AUDIT (Skipped){RESET}")
    elif theme_violations:
        print(f"{BOLD}{YELLOW}⚠️  THEME TOKEN VIOLATIONS ({len(theme_violations)}){RESET}")
        print(f"   Found hardcoded values in style layouts. First 20 violations:")
        for h in theme_violations[:20]:
            print(f"   {YELLOW}•{RESET} {h['file']}:{h['line']} - {h['type']}: {h['detail']} ({h['suggestion']})")
        if len(theme_violations) > 20:
            print(f"   ... and {len(theme_violations) - 20} more theme token violations.")
    else:
        print(f"{BOLD}{GREEN}✅ THEME TOKEN AUDIT (0){RESET}")
    print()

    # Reusable Component violations
    if args.skip_reusable:
        print(f"{BOLD}{YELLOW}⚠️  REUSABLE COMPONENT COMPLIANCE (Skipped){RESET}")
    elif reusable_violations:
        print(f"{BOLD}{RED}❌ REUSABLE COMPONENT VIOLATIONS ({len(reusable_violations)}){RESET}")
        for r in reusable_violations:
            print(f"   {RED}•{RESET} {r['file']}:{r['line']} - {r['type']}: {r['detail']} ({r['suggestion']})")
    else:
        print(f"{BOLD}{GREEN}✅ REUSABLE COMPONENT COMPLIANCE (0){RESET}")
    print()

    # Security
    if args.skip_security:
        print(f"{BOLD}{YELLOW}⚠️  SECURITY AUDIT (Skipped){RESET}")
    elif security_regex:
        print(f"{BOLD}{RED}❌ STATIC SECURITY WARNINGS ({len(security_regex)}){RESET}")
        for s in security_regex:
            print(f"   {RED}•{RESET} {s['file']}:{s['line']} - {s['ruleName']} ({s['ruleId']})")
            print(f"     Code: {s['codeSnippet']}")
            print(f"     Description: {s['description']}")
    else:
        print(f"{BOLD}{GREEN}✅ SECURITY AUDIT (0){RESET}")
    print()

    # Native compiles/latency
    if args.skip_perf:
        print(f"{BOLD}{YELLOW}⚠️  LATENCY & BUNDLE SIZE (Skipped){RESET}")
    else:
        offline = any(not l.get('success') for l in latency)
        if offline:
            print(f"{BOLD}{YELLOW}⚠️  LATENCY & BUNDLE SIZE (Partial Offline){RESET}")
            print("   Local server is offline. Latency checks skipped.")
        else:
            print(f"{BOLD}{GREEN}✅ LATENCY & BUNDLE SIZE (Passed){RESET}")
            for ep in latency:
                print(f"   🟢 {ep['endpoint']}: {ep['latencyMs']} ms")
            for asset in assets:
                limit = 500 if asset['type'] == 'JavaScript' else 100
                status = f"{RED}LARGE{RESET}" if asset['sizeKb'] > limit else f"{GREEN}OPTIMAL{RESET}"
                print(f"   📦 {asset['file']} ({asset['type']}): {asset['sizeKb']} KB (limit {limit} KB) -> {status}")
            
    print(f"\n{BOLD}{CYAN}===================================================={RESET}")

    # Determine exit code
    exit_with_err = False
    if not args.skip_analyze and (types_frontend['errors'] + types_backend['errors'] > 0):
        exit_with_err = True
    if not args.skip_reusable and len(reusable_violations) > 0:
        exit_with_err = True
    if not args.skip_security and len(security_regex) > 0:
        exit_with_err = True

    # Check for theme violations in active git changes (modified or untracked)
    if not args.skip_theme and len(theme_violations) > 0:
        modified_files = set()
        try:
            git_res = subprocess.run(['git', 'status', '--porcelain'], capture_output=True, text=True, cwd=project_root)
            if git_res.returncode == 0:
                for line in git_res.stdout.split('\n'):
                    if line.strip():
                        # git status output is like: " M frontend/src/components/outputs/table/ExportModal.tsx"
                        file_path = line.strip().split()[-1]
                        modified_files.add(os.path.normpath(file_path))
        except Exception:
            pass

        touched_violations = []
        for v in theme_violations:
            if os.path.normpath(v['file']) in modified_files:
                touched_violations.append(v)
        
        if len(touched_violations) > 0:
            print(f"\n{BOLD}{RED}❌ THEME VIOLATIONS IN TOUCHED FILES ({len(touched_violations)}):{RESET}")
            for v in touched_violations:
                print(f"   {RED}•{RESET} {v['file']}:{v['line']} - {v['type']}: {v['detail']} ({v['suggestion']})")
            exit_with_err = True

    if exit_with_err:
        sys.exit(1)
    else:
        sys.exit(0)

if __name__ == '__main__':
    main()

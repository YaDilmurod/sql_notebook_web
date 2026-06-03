const fs = require('fs');
const path = require('path');

const projectRoot = path.join(__dirname);
const frontendSrc = path.join(projectRoot, 'frontend', 'src');

const colorMap = {
  // exact backgrounds
  '#1e1e1e': 'var(--bg-app)',
  '#171717': 'var(--bg-app)',
  '#262626': 'var(--bg-surface)',
  '#242424': 'var(--bg-surface)',
  '#2d2d2d': 'var(--bg-surface)',
  '#404040': 'var(--border-color)', // close enough for borders/hovers
  '#30363d': 'var(--border-color)',
  '#444': 'var(--border-color)',
  '#3b82f6': 'var(--border-focus)',
  '#e5e5e5': 'var(--text-main)',
  '#ffffff': 'var(--text-main)',
  '#fff': 'var(--text-main)',
  '#6e7681': 'var(--text-muted)',
  '#a3a3a3': 'var(--text-muted)',
  '#888': 'var(--text-muted)',
  
  // Edge cases from Profiler/ERD
  '#000': 'var(--bg-app)',
  '#1a1a1a': 'var(--bg-app)',
  '#f59e0b': 'var(--warning)',
  '#6366f1': 'var(--border-focus)',
  '#4f46e5': 'var(--border-focus)',
  '#10b981': 'var(--success)',
  '#059669': 'var(--success-light)',
  '#ec4899': 'var(--danger)',
  '#60a5fa': 'var(--border-focus)',
  '#34d399': 'var(--success)',
  '#f87171': 'var(--danger)',
  '#fbbf24': 'var(--warning)',
  '#4CAF50': 'var(--success)',
  '#2196F3': 'var(--primary)',
  '#E91E63': 'var(--danger)',
  '#9C27B0': 'var(--primary)',
  '#00BCD4': 'var(--primary)',
  '#FF9800': 'var(--warning)',
  '#93c5fd': 'var(--border-color)',
  '#a855f7': 'var(--border-color)',
  '#d8b4fe': 'var(--border-color)',
  '#09090b': 'var(--border-color)',
};

const borderRadiusMap = {
  '1': 'var(--border-radius-sm)',
  '1px': 'var(--border-radius-sm)',
  '2': 'var(--border-radius-sm)',
  '2px': 'var(--border-radius-sm)',
  '28': 'var(--border-radius-lg)',
  '28px': 'var(--border-radius-lg)',
  '3': 'var(--border-radius-sm)',
  '3px': 'var(--border-radius-sm)',
  '5': 'var(--border-radius-sm)',
  '5px': 'var(--border-radius-sm)',
  '4': 'var(--border-radius-sm)',
  '4px': 'var(--border-radius-sm)',
  '6': 'var(--border-radius-sm)',
  '6px': 'var(--border-radius-sm)',
  '8': 'var(--border-radius-md)',
  '8px': 'var(--border-radius-md)',
  '10': 'var(--border-radius-md)',
  '10px': 'var(--border-radius-md)',
  '12': 'var(--border-radius-lg)',
  '12px': 'var(--border-radius-lg)',
  '14': 'var(--border-radius-lg)',
  '14px': 'var(--border-radius-lg)',
};

const fontSizeMap = {
  '8': 'var(--text-xs)',
  '8px': 'var(--text-xs)',
  '9': 'var(--text-xs)',
  '9px': 'var(--text-xs)',
  '10': 'var(--text-xs)',
  '10px': 'var(--text-xs)',
  '11': 'var(--text-xs)',
  '11px': 'var(--text-xs)',
  '12': 'var(--text-sm)',
  '12px': 'var(--text-sm)',
  '13': 'var(--text-md)',
  '13px': 'var(--text-md)',
  '14': 'var(--text-base)',
  '14px': 'var(--text-base)',
  '15': 'var(--text-md)',
  '15px': 'var(--text-md)',
  '16': 'var(--text-lg)',
  '16px': 'var(--text-lg)',
  '18': 'var(--text-xl)',
  '18px': 'var(--text-xl)',
  '20': 'var(--text-2xl)',
  '20px': 'var(--text-2xl)',
};

function walk(dir, callback) {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file === 'variables.css') continue; // skip the variables file itself
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      walk(filePath, callback);
    } else if (filePath.endsWith('.tsx') || filePath.endsWith('.jsx') || filePath.endsWith('.ts') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
      callback(filePath);
    }
  }
}

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // 1. HEX Colors
  // Replace anything matching colorMap
  for (const [hex, variable] of Object.entries(colorMap)) {
    // Regex for exactly matching hex, case insensitive, word boundary or quote boundary
    // #fff, #FFFFFF, etc
    const regex = new RegExp(`(?<=['"\\s:]|^)${hex}(?=['";\\s]|$)`, 'gi');
    content = content.replace(regex, variable);
  }

  // 2. CSS Font Size
  // We remove the backreference \2 since it might fail if there's no quote.
  content = content.replace(/\b(fontSize|font-size)\s*:\s*['"]?(\d+(?:px)?)['"]?/g, (match, prop, val) => {
    const replacement = fontSizeMap[val];
    if (replacement) {
      if (prop === 'fontSize') {
        return `${prop}: '${replacement}'`;
      } else {
        return `${prop}: ${replacement}`;
      }
    }
    return match;
  });

  // 3. CSS Border Radius
  content = content.replace(/\b(borderRadius|border-radius)\s*:\s*['"]?(\d+(?:px)?)['"]?/g, (match, prop, val) => {
    const replacement = borderRadiusMap[val];
    if (replacement) {
      if (prop === 'borderRadius') {
        return `${prop}: '${replacement}'`;
      } else {
        return `${prop}: ${replacement}`;
      }
    }
    return match;
  });

  // 4. rgba() transparency -> color-mix()
  // rgba(229, 229, 229, 0.15) -> #e5e5e5 -> primary
  content = content.replace(/rgba\(\s*229\s*,\s*229\s*,\s*229\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--primary) ${percent}%, transparent)`;
  });
  
  content = content.replace(/rgba\(\s*56\s*,\s*139\s*,\s*253\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--border-focus) ${percent}%, transparent)`;
  });

  // rgba(0,0,0, 0.1)
  content = content.replace(/rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, #000 ${percent}%, transparent)`; 
  });

  // Remaining RGB/RGBA replacements
  content = content.replace(/rgba\(\s*59\s*,\s*130\s*,\s*246\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--border-focus) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*16\s*,\s*185\s*,\s*129\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--success) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*236\s*,\s*72\s*,\s*153\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--danger) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*56\s*,\s*189\s*,\s*248\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--border-focus) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*52\s*,\s*211\s*,\s*153\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--success) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*167\s*,\s*139\s*,\s*250\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--primary) ${percent}%, transparent)`;
  });

  // Replace undefined CSS variables
  content = content.replace(/var\(--bg-body\)/g, 'var(--bg-app)');
  content = content.replace(/var\(--shadow-lg\)/g, 'var(--shadow-md)');
  content = content.replace(/var\(--accent-color\)/g, 'var(--primary)');
  content = content.replace(/var\(--accent\)/g, 'var(--primary)');
  content = content.replace(/var\(--primary-color\)/g, 'var(--primary)');

  // Hardcoded RGB without alpha
  content = content.replace(/rgb\(\s*56\s*,\s*189\s*,\s*248\s*\)/g, 'var(--border-focus)');
  content = content.replace(/rgb\(\s*52\s*,\s*211\s*,\s*153\s*\)/g, 'var(--success)');
  content = content.replace(/rgb\(\s*167\s*,\s*139\s*,\s*250\s*\)/g, 'var(--primary)');

  // More rgba edge cases
  content = content.replace(/rgba\(\s*239\s*,\s*68\s*,\s*68\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--danger) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*245\s*,\s*158\s*,\s*11\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--warning) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*30\s*,\s*30\s*,\s*30\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--bg-surface) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--text-main) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*64\s*,\s*64\s*,\s*64\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--border-color) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*99\s*,\s*102\s*,\s*241\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--border-focus) ${percent}%, transparent)`;
  });
  content = content.replace(/rgba\(\s*26\s*,\s*26\s*,\s*26\s*,\s*([\d.]+)\s*\)/g, (match, alpha) => {
    const percent = Math.round(parseFloat(alpha) * 100);
    return `color-mix(in srgb, var(--bg-surface) ${percent}%, transparent)`;
  });

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated: ${path.relative(projectRoot, filePath)}`);
  }
}

walk(frontendSrc, processFile);
console.log('Codemod complete.');

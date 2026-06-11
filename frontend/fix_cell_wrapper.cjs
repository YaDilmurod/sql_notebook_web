const fs = require('fs');
let code = fs.readFileSync('src/components/cells/CellWrapper.tsx', 'utf8');

// 1. Add props
code = code.replace(
  /onShowHistory\?: \(cellId: string\) => void;\n\}/,
  `onShowHistory?: (cellId: string) => void;\n  isIdeMode?: boolean;\n  onToggleIdeMode?: (cellId: string) => void;\n}`
);

// 2. Destructure props
code = code.replace(
  /activeCellId, setActiveCellId, savedConnections, onShowHistory\n\}\) => \{/,
  `activeCellId, setActiveCellId, savedConnections, onShowHistory, isIdeMode, onToggleIdeMode\n}) => {`
);

// 3. Pass isIdeMode to SqlCell
code = code.replace(
  /isActive=\{activeCellId === cell\.id\}\n        \/>/,
  `isActive={activeCellId === cell.id}\n          isIdeMode={isIdeMode}\n        />`
);

// 4. Update cell container class
code = code.replace(
  /className=\{`cell \$\{cell\._collapsed \? 'collapsed' : ''\} \$\{activeCellId === cell\.id \? 'active' : ''\}`\}/,
  `className={\`cell \${cell._collapsed ? 'collapsed' : ''} \${activeCellId === cell.id ? 'active' : ''} \${isIdeMode ? 'ide-mode-cell' : ''}\`}`
);

// 5. Update cell style
code = code.replace(
  /style=\{\{ flex: 1, minWidth: 0 \}\}\n      >\n        <div className="cell-toolbar" ref=\{toolbarRef\}>/,
  `style={isIdeMode ? { flex: 1, minWidth: 0, border: 'none', borderRadius: 0, margin: 0, boxShadow: 'none' } : { flex: 1, minWidth: 0 }}\n      >\n        {!isIdeMode && (\n        <div className="cell-toolbar" ref={toolbarRef}>`
);

// 6. Close the !isIdeMode condition
code = code.replace(
  /\n        <\/div>\n      <\/div>\n      \n      \{\!cell\._collapsed && \(/,
  `\n        </div>\n        )}\n      </div>\n      \n      {!cell._collapsed && (`
);

// 7. Add IDE button
code = code.replace(
  /\{\(cell\.type === 'sql' \|\| cell\.type === 'ducksql'\) && onShowHistory && \(/,
  `{cell.type === 'sql' && onToggleIdeMode && (\n            <button className="btn-action" onClick={() => onToggleIdeMode(cell.id)} title={isIdeMode ? "Exit IDE Mode" : "Expand to IDE Mode"}>\n              <Maximize2 size={14} /> {isIdeMode ? 'Exit' : 'IDE'}\n            </button>\n          )}\n\n          {(cell.type === 'sql' || cell.type === 'ducksql') && onShowHistory && (`
);

// 8. Import Maximize2 if missing
if (!code.includes('Maximize2')) {
  code = code.replace(
    /import \{([^\}]+)\} from 'lucide-react';/,
    `import { $1, Maximize2 } from 'lucide-react';`
  );
}

fs.writeFileSync('src/components/cells/CellWrapper.tsx', code);

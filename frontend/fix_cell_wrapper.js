const fs = require('fs');
let code = fs.readFileSync('src/components/cells/CellWrapper.tsx', 'utf8');

// 1. Replace the cell header with !isIdeMode condition
code = code.replace(
  /<div\s+className="cell-toolbar" ref=\{toolbarRef\}>/,
  `{!isIdeMode && (\n        <div className="cell-toolbar" ref={toolbarRef}>`
);

// 2. Add closing brace for !isIdeMode condition
code = code.replace(
  /\n        <\/div>\n      <\/div>\n      \n      \{\!cell\._collapsed && \(/,
  `\n        </div>\n        )}\n      </div>\n      \n      {!cell._collapsed && (`
);

// 3. Add IDE toggle button
if (!code.includes('onToggleIdeMode(cell.id)')) {
  code = code.replace(
    /\{(cell\.type === 'sql' \|\| cell\.type === 'ducksql') && onShowHistory && \(/,
    `{cell.type === 'sql' && onToggleIdeMode && (\n            <button className="btn-action" onClick={() => onToggleIdeMode(cell.id)} title={isIdeMode ? "Exit IDE Mode" : "Expand to IDE Mode"}>\n              <Maximize2 size={14} /> {isIdeMode ? 'Exit' : 'IDE'}\n            </button>\n          )}\n\n          {cell.type === 'sql' && onShowHistory && (`
  );
}

fs.writeFileSync('src/components/cells/CellWrapper.tsx', code);

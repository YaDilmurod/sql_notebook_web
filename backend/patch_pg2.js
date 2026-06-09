const fs = require('fs');
let content = fs.readFileSync('src/drivers/postgres.ts', 'utf8');

content = content.replace(
  "const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;\n\n      let rows = result.rows || [];",
  "const mapped = mapArrayRowsToObjects(result);\n      result.fields = mapped.fields as any;\n\n      let rows = mapped.rows || [];"
);

content = content.replace(
  "const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;\n\n      return {\n        rows: sanitizeRows(result.rows || []),",
  "const mapped = mapArrayRowsToObjects(result);\n      result.fields = mapped.fields as any;\n\n      return {\n        rows: sanitizeRows(mapped.rows || []),"
);

content = content.replace(
  "const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;\n      return { \n        rows: sanitizeRows(result.rows || []),",
  "const mapped = mapArrayRowsToObjects(result);\n      result.fields = mapped.fields as any;\n      return { \n        rows: sanitizeRows(mapped.rows || []),"
);

content = content.replace(
  "const mapped = mapArrayRowsToObjects(result);\n        result.rows = mapped.rows;\n        result.fields = mapped.fields;\n        const rows = result.rows || [];",
  "const mapped = mapArrayRowsToObjects(result);\n        result.fields = mapped.fields as any;\n        const rows = mapped.rows || [];"
);

fs.writeFileSync('src/drivers/postgres.ts', content);

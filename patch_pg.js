const fs = require('fs');
let content = fs.readFileSync('backend/src/drivers/postgres.ts', 'utf8');

const helper = `
function mapArrayRowsToObjects(result: any): { rows: Record<string, any>[], fields: any[] } {
  if (!result.fields) return { rows: [], fields: [] };
  
  const seenNames = new Set<string>();
  const uniqueFields = result.fields.map((f: any) => {
    let name = f.name;
    let counter = 1;
    while (seenNames.has(name)) {
      name = \`\${f.name}_\${counter}\`;
      counter++;
    }
    seenNames.add(name);
    return { ...f, name };
  });

  const rows = (result.rows || []).map((rowArray: any[]) => {
    if (!Array.isArray(rowArray)) return rowArray;
    const obj: Record<string, any> = {};
    rowArray.forEach((val, idx) => {
      const field = uniqueFields[idx];
      if (field) {
        obj[field.name] = val;
      }
    });
    return obj;
  });

  return { rows, fields: uniqueFields };
}
`;

content = content.replace('export class PostgresDriver', helper + '\nexport class PostgresDriver');

content = content.replace(
  "const result = await client.query(`FETCH ${maxRows + 1} FROM _sqlnb_cursor`); // ignore-security",
  "const result = await client.query({ text: `FETCH ${maxRows + 1} FROM _sqlnb_cursor`, rowMode: 'array' }); // ignore-security\n      const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;"
);

content = content.replace(
  "let result = await client.query(query);",
  "let result = await client.query({ text: query, rowMode: 'array' });"
);

content = content.replace(
  "if (Array.isArray(result)) {\n        result = result[result.length - 1];\n      }",
  "if (Array.isArray(result)) {\n        result = result[result.length - 1];\n      }\n      const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;"
);

content = content.replace(
  "const result = await client.query(query);",
  "const result = await client.query({ text: query, rowMode: 'array' });\n      const mapped = mapArrayRowsToObjects(result);\n      result.rows = mapped.rows;\n      result.fields = mapped.fields;"
);

content = content.replace(
  "const result = await client.query(`FETCH ${batchSize} FROM ${cursorName}`); // ignore-security",
  "const result = await client.query({ text: `FETCH ${batchSize} FROM ${cursorName}`, rowMode: 'array' }); // ignore-security\n        const mapped = mapArrayRowsToObjects(result);\n        result.rows = mapped.rows;\n        result.fields = mapped.fields;"
);

fs.writeFileSync('backend/src/drivers/postgres.ts', content);
console.log('Patched postgres.ts');

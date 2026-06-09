export interface SqlFunctionDef {
    name: string;
    category: string;
    insertText: string; // Monaco snippet format
    syntax: string;     // For Wiki
    doc: string;        // Description used in both Monaco and Wiki
    example?: string;   // For Wiki
    exampleResult?: string; // Expected output result for the example
}

export const POSTGRESQL_FUNCTIONS: SqlFunctionDef[] = [
    // ── String Functions ──
    { name: 'CONCAT', category: 'String Functions', insertText: "CONCAT(${1:str1}, ${2:str2})", syntax: "CONCAT('A', 'B')", doc: 'Concatenates two or more strings.', example: "SELECT CONCAT('Hello', ' ', 'World');", exampleResult: "'Hello World'" },
    { name: 'LENGTH', category: 'String Functions', insertText: 'LENGTH(${1:string})', syntax: "LENGTH(string)", doc: 'Returns the number of characters in a string.', example: "SELECT LENGTH('Hello');", exampleResult: "5" },
    { name: 'LOWER', category: 'String Functions', insertText: 'LOWER(${1:string})', syntax: "LOWER(string)", doc: 'Converts string to lower case.', example: "SELECT LOWER('HELLO');", exampleResult: "'hello'" },
    { name: 'UPPER', category: 'String Functions', insertText: 'UPPER(${1:string})', syntax: "UPPER(string)", doc: 'Converts string to upper case.', example: "SELECT UPPER('hello');", exampleResult: "'HELLO'" },
    { name: 'TRIM', category: 'String Functions', insertText: 'TRIM(${1:string})', syntax: "TRIM(string)", doc: 'Removes leading and trailing whitespace.', example: "SELECT TRIM('  hello  ');", exampleResult: "'hello'" },
    { name: 'LTRIM', category: 'String Functions', insertText: 'LTRIM(${1:string})', syntax: "LTRIM(string)", doc: 'Removes leading whitespace.', example: "SELECT LTRIM('  hello');", exampleResult: "'hello'" },
    { name: 'RTRIM', category: 'String Functions', insertText: 'RTRIM(${1:string})', syntax: "RTRIM(string)", doc: 'Removes trailing whitespace.', example: "SELECT RTRIM('hello  ');", exampleResult: "'hello'" },
    { name: 'SUBSTRING', category: 'String Functions', insertText: 'SUBSTRING(${1:string}, ${2:start}, ${3:length})', syntax: "SUBSTRING(string, start, length)", doc: 'Extracts a substring.', example: "SELECT SUBSTRING('Database', 1, 4);", exampleResult: "'Data'" },
    { name: 'REPLACE', category: 'String Functions', insertText: "REPLACE(${1:string}, ${2:from}, ${3:to})", syntax: "REPLACE(string, from, to)", doc: 'Replaces all occurrences of a substring.', example: "SELECT REPLACE('Hello World', 'World', 'Postgres');", exampleResult: "'Hello Postgres'" },
    { name: 'SPLIT_PART', category: 'String Functions', insertText: "SPLIT_PART(${1:string}, ${2:delimiter}, ${3:position})", syntax: "SPLIT_PART(string, delimiter, pos)", doc: 'Splits string by delimiter and returns the given field.', example: "SELECT SPLIT_PART('a,b,c', ',', 2);", exampleResult: "'b'" },
    { name: 'LEFT', category: 'String Functions', insertText: 'LEFT(${1:string}, ${2:n})', syntax: "LEFT(string, n)", doc: 'Returns first n characters of string.', example: "SELECT LEFT('Postgres', 4);", exampleResult: "'Post'" },
    { name: 'RIGHT', category: 'String Functions', insertText: 'RIGHT(${1:string}, ${2:n})', syntax: "RIGHT(string, n)", doc: 'Returns last n characters of string.', example: "SELECT RIGHT('Postgres', 4);", exampleResult: "'gres'" },
    { name: 'REVERSE', category: 'String Functions', insertText: 'REVERSE(${1:string})', syntax: "REVERSE(string)", doc: 'Reverses the characters in a string.', example: "SELECT REVERSE('hello');", exampleResult: "'olleh'" },
    { name: 'REPEAT', category: 'String Functions', insertText: 'REPEAT(${1:string}, ${2:n})', syntax: "REPEAT(string, n)", doc: 'Repeats string n times.', example: "SELECT REPEAT('Ab', 3);", exampleResult: "'AbAbAb'" },
    { name: 'LPAD', category: 'String Functions', insertText: "LPAD(${1:string}, ${2:length}, ${3:fill})", syntax: "LPAD(string, length, fill)", doc: 'Pads string on the left to given length.', example: "SELECT LPAD('123', 5, '0');", exampleResult: "'00123'" },
    { name: 'RPAD', category: 'String Functions', insertText: "RPAD(${1:string}, ${2:length}, ${3:fill})", syntax: "RPAD(string, length, fill)", doc: 'Pads string on the right to given length.', example: "SELECT RPAD('123', 5, '0');", exampleResult: "'12300'" },
    { name: 'INITCAP', category: 'String Functions', insertText: 'INITCAP(${1:string})', syntax: "INITCAP(string)", doc: 'Capitalizes the first letter of each word.', example: "SELECT INITCAP('hello world');", exampleResult: "'Hello World'" },
    { name: 'REGEXP_REPLACE', category: 'String Functions', insertText: "REGEXP_REPLACE(${1:string}, ${2:pattern}, ${3:replacement})", syntax: "REGEXP_REPLACE(string, pattern, replacement)", doc: 'Replaces substrings matching a regex pattern.', example: "SELECT REGEXP_REPLACE('Thomas', '[aeiou]', '*');", exampleResult: "'Th*mas'" },
    { name: 'REGEXP_MATCHES', category: 'String Functions', insertText: "REGEXP_MATCHES(${1:string}, ${2:pattern})", syntax: "REGEXP_MATCHES(string, pattern)", doc: 'Returns all captured substrings matching a regex.', example: "SELECT REGEXP_MATCHES('abc', 'a(b)c');", exampleResult: "['b']" },
    { name: 'POSITION', category: 'String Functions', insertText: "POSITION(${1:substring} IN ${2:string})", syntax: "POSITION(substring IN string)", doc: 'Returns 1-based position of first occurrence of a substring.', example: "SELECT POSITION('ll' IN 'Hello World');", exampleResult: "3" },
    { name: 'STRPOS', category: 'String Functions', insertText: "STRPOS(${1:string}, ${2:substring})", syntax: "STRPOS(string, substring)", doc: 'Returns 1-based position of first occurrence of a substring within string, or 0 if not found.', example: "SELECT STRPOS('Hello World', 'World');", exampleResult: "7" },
    { name: 'REGEXP_COUNT', category: 'String Functions', insertText: "REGEXP_COUNT(${1:string}, ${2:pattern})", syntax: "REGEXP_COUNT(string, pattern [, start [, flags]])", doc: 'Counts the number of times a regular expression pattern occurs in a string (PostgreSQL 15+).', example: "SELECT REGEXP_COUNT('banana', 'an');", exampleResult: "2" },

    // ── Numeric Functions ──
    { name: 'ABS', category: 'Numeric Functions', insertText: 'ABS(${1:value})', syntax: "ABS(numeric)", doc: 'Absolute value.', example: "SELECT ABS(-17.4);", exampleResult: "17.4" },
    { name: 'ROUND', category: 'Numeric Functions', insertText: 'ROUND(${1:value}, ${2:decimals})', syntax: "ROUND(numeric, decimals)", doc: 'Rounds to given decimal places.', example: "SELECT ROUND(42.4382, 2);", exampleResult: "42.44" },
    { name: 'CEIL', category: 'Numeric Functions', insertText: 'CEIL(${1:value})', syntax: "CEIL(numeric)", doc: 'Rounds up to the nearest integer.', example: "SELECT CEIL(42.8);", exampleResult: "43" },
    { name: 'FLOOR', category: 'Numeric Functions', insertText: 'FLOOR(${1:value})', syntax: "FLOOR(numeric)", doc: 'Rounds down to the nearest integer.', example: "SELECT FLOOR(42.8);", exampleResult: "42" },
    { name: 'MOD', category: 'Numeric Functions', insertText: 'MOD(${1:dividend}, ${2:divisor})', syntax: "MOD(dividend, divisor)", doc: 'Returns the remainder of division.', example: "SELECT MOD(9, 4);", exampleResult: "1" },
    { name: 'POWER', category: 'Numeric Functions', insertText: 'POWER(${1:base}, ${2:exponent})', syntax: "POWER(base, exponent)", doc: 'Raises a number to a power.', example: "SELECT POWER(2, 3);", exampleResult: "8" },
    { name: 'SQRT', category: 'Numeric Functions', insertText: 'SQRT(${1:value})', syntax: "SQRT(numeric)", doc: 'Square root.', example: "SELECT SQRT(16);", exampleResult: "4.0" },
    { name: 'LN', category: 'Numeric Functions', insertText: 'LN(${1:value})', syntax: "LN(numeric)", doc: 'Natural logarithm.', example: "SELECT LN(2.71828);", exampleResult: "0.9999..." },
    { name: 'LOG', category: 'Numeric Functions', insertText: 'LOG(${1:value})', syntax: "LOG(numeric)", doc: 'Base-10 logarithm.', example: "SELECT LOG(100);", exampleResult: "2.0" },
    { name: 'SIGN', category: 'Numeric Functions', insertText: 'SIGN(${1:value})', syntax: "SIGN(numeric)", doc: 'Returns -1, 0, or 1.', example: "SELECT SIGN(-42);", exampleResult: "-1" },
    { name: 'RANDOM', category: 'Numeric Functions', insertText: 'RANDOM()', syntax: "RANDOM()", doc: 'Returns a random value between 0.0 and 1.0.', example: "SELECT RANDOM();", exampleResult: "0.3571... (random float between 0 and 1)" },
    { name: 'GREATEST', category: 'Numeric Functions', insertText: 'GREATEST(${1:val1}, ${2:val2})', syntax: "GREATEST(val1, val2)", doc: 'Returns the largest value among arguments.', example: "SELECT GREATEST(3, 9, 5);", exampleResult: "9" },
    { name: 'LEAST', category: 'Numeric Functions', insertText: 'LEAST(${1:val1}, ${2:val2})', syntax: "LEAST(val1, val2)", doc: 'Returns the smallest value among arguments.', example: "SELECT LEAST(3, 9, 5);", exampleResult: "3" },

    // ── Date/Time Functions ──
    { name: 'NOW', category: 'Date/Time Functions', insertText: 'NOW()', syntax: "NOW()", doc: 'Returns the current date and time.', example: "SELECT NOW();", exampleResult: "2026-05-25 15:00:31.123+05" },
    { name: 'CURRENT_DATE', category: 'Date/Time Functions', insertText: 'CURRENT_DATE', syntax: "CURRENT_DATE", doc: 'Returns the current date.', example: "SELECT CURRENT_DATE;", exampleResult: "2026-05-25" },
    { name: 'CURRENT_TIMESTAMP', category: 'Date/Time Functions', insertText: 'CURRENT_TIMESTAMP', syntax: "CURRENT_TIMESTAMP", doc: 'Returns the current timestamp.', example: "SELECT CURRENT_TIMESTAMP;", exampleResult: "2026-05-25 15:00:31.123+05" },
    { name: 'DATE_TRUNC', category: 'Date/Time Functions', insertText: "DATE_TRUNC(${1:'month'}, ${2:column})", syntax: "DATE_TRUNC('month', timestamp)", doc: 'Truncates timestamp to specified precision.', example: "SELECT DATE_TRUNC('month', TIMESTAMP '2026-05-21 14:30:00');", exampleResult: "2026-05-01 00:00:00" },
    { name: 'DATE_PART', category: 'Date/Time Functions', insertText: "DATE_PART(${1:'year'}, ${2:column})", syntax: "DATE_PART('year', timestamp)", doc: 'Extracts a subfield from a date/time value.', example: "SELECT DATE_PART('year', TIMESTAMP '2026-05-21');", exampleResult: "2026" },
    { name: 'EXTRACT', category: 'Date/Time Functions', insertText: "EXTRACT(${1:year} FROM ${2:column})", syntax: "EXTRACT(field FROM source)", doc: 'Extracts a subfield from a date/time value.', example: "SELECT EXTRACT(year FROM TIMESTAMP '2026-05-21 14:30:00');", exampleResult: "2026" },
    { name: 'AGE', category: 'Date/Time Functions', insertText: 'AGE(${1:timestamp1}, ${2:timestamp2})', syntax: "AGE(timestamp, timestamp)", doc: 'Subtracts timestamps, returns interval.', example: "SELECT AGE(TIMESTAMP '2001-04-10', TIMESTAMP '1957-06-13');", exampleResult: "43 years 9 months 27 days" },
    { name: 'TO_CHAR', category: 'Date/Time Functions', insertText: "TO_CHAR(${1:value}, ${2:'format'})", syntax: "TO_CHAR(value, format)", doc: 'Converts value to string with format.', example: "SELECT TO_CHAR(TIMESTAMP '2026-05-21', 'YYYY/MM/DD');", exampleResult: "'2026/05/21'" },
    { name: 'TO_DATE', category: 'Date/Time Functions', insertText: "TO_DATE(${1:string}, ${2:'YYYY-MM-DD'})", syntax: "TO_DATE(string, format)", doc: 'Converts string to date.', example: "SELECT TO_DATE('20260521', 'YYYYMMDD');", exampleResult: "2026-05-21" },
    { name: 'MAKE_DATE', category: 'Date/Time Functions', insertText: 'MAKE_DATE(${1:year}, ${2:month}, ${3:day})', syntax: "MAKE_DATE(year, month, day)", doc: 'Creates date from year/month/day parts.', example: "SELECT MAKE_DATE(2026, 5, 21);", exampleResult: "2026-05-21" },

    // ── Aggregations ──
    { name: 'COUNT', category: 'Aggregations', insertText: 'COUNT(${1:*})', syntax: "COUNT(*)", doc: 'Returns the number of input rows.', example: "SELECT COUNT(*) FROM users;", exampleResult: "5 (if 5 rows match)" },
    { name: 'SUM', category: 'Aggregations', insertText: 'SUM(${1:column})', syntax: "SUM(column)", doc: 'Returns the sum of all input values.', example: "SELECT SUM(salary) FROM employees;", exampleResult: "500000" },
    { name: 'AVG', category: 'Aggregations', insertText: 'AVG(${1:column})', syntax: "AVG(column)", doc: 'Returns the average of all input values.', example: "SELECT AVG(age) FROM users;", exampleResult: "34.5" },
    { name: 'MIN', category: 'Aggregations', insertText: 'MIN(${1:column})', syntax: "MIN(column)", doc: 'Returns the minimum value.', example: "SELECT MIN(price) FROM products;", exampleResult: "9.99" },
    { name: 'MAX', category: 'Aggregations', insertText: 'MAX(${1:column})', syntax: "MAX(column)", doc: 'Returns the maximum value.', example: "SELECT MAX(price) FROM products;", exampleResult: "999.99" },
    { name: 'STRING_AGG', category: 'Aggregations', insertText: "STRING_AGG(${1:column}, ${2:', '})", syntax: "STRING_AGG(column, ', ')", doc: 'Concatenates values into a string with delimiter.', example: "SELECT STRING_AGG(name, ', ') FROM users;", exampleResult: "'Alice, Bob, Charlie'" },
    { name: 'ARRAY_AGG', category: 'Aggregations', insertText: 'ARRAY_AGG(${1:column})', syntax: "ARRAY_AGG(column)", doc: 'Collects values into an array.', example: "SELECT ARRAY_AGG(id) FROM users;", exampleResult: "ARRAY[1, 2, 3]" },
    { name: 'BOOL_AND', category: 'Aggregations', insertText: 'BOOL_AND(${1:column})', syntax: "BOOL_AND(column)", doc: 'Returns TRUE if all input values are true.', example: "SELECT BOOL_AND(is_active) FROM users;", exampleResult: "true" },
    { name: 'BOOL_OR', category: 'Aggregations', insertText: 'BOOL_OR(${1:column})', syntax: "BOOL_OR(column)", doc: 'Returns TRUE if any input value is true.', example: "SELECT BOOL_OR(is_admin) FROM users;", exampleResult: "false" },
    { name: 'PERCENTILE_CONT', category: 'Aggregations', insertText: 'PERCENTILE_CONT(${1:0.5}) WITHIN GROUP (ORDER BY ${2:column})', syntax: "PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY col)", doc: 'Continuous percentile: returns interpolated value.', example: "SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY score) FROM tests;", exampleResult: "85.5" },
    { name: 'PERCENTILE_DISC', category: 'Aggregations', insertText: 'PERCENTILE_DISC(${1:0.5}) WITHIN GROUP (ORDER BY ${2:column})', syntax: "PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY col)", doc: 'Discrete percentile: returns existing value.', example: "SELECT PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY score) FROM tests;", exampleResult: "85" },
    { name: 'MODE', category: 'Aggregations', insertText: 'MODE() WITHIN GROUP (ORDER BY ${1:column})', syntax: "MODE() WITHIN GROUP (ORDER BY col)", doc: 'Returns the most frequent value.', example: "SELECT MODE() WITHIN GROUP (ORDER BY city) FROM users;", exampleResult: "'Tashkent'" },

    // ── Conditional / Logic ──
    { name: 'COALESCE', category: 'Conditional / Logic', insertText: 'COALESCE(${1:val1}, ${2:val2})', syntax: "COALESCE(val1, val2)", doc: 'Returns the first non-null argument.', example: "SELECT COALESCE(NULL, 'default_val');", exampleResult: "'default_val'" },
    { name: 'NULLIF', category: 'Conditional / Logic', insertText: 'NULLIF(${1:val1}, ${2:val2})', syntax: "NULLIF(val1, val2)", doc: 'Returns NULL if val1 equals val2.', example: "SELECT NULLIF('A', 'A');", exampleResult: "NULL" },
    { name: 'CASE', category: 'Conditional / Logic', insertText: 'CASE WHEN ${1:condition} THEN ${2:result} ELSE ${3:default} END', syntax: "CASE WHEN ... THEN ... END", doc: 'Conditional expression.', example: "SELECT CASE WHEN 1 < 2 THEN 'yes' ELSE 'no' END;", exampleResult: "'yes'" },

    // ── Window Functions ──
    { name: 'ROW_NUMBER', category: 'Window Functions', insertText: 'ROW_NUMBER() OVER (${1:ORDER BY column})', syntax: "ROW_NUMBER() OVER (...)", doc: 'Sequential row number within partition.', example: "SELECT name, ROW_NUMBER() OVER (ORDER BY name) FROM users;", exampleResult: "Alice: 1, Bob: 2, Charlie: 3" },
    { name: 'RANK', category: 'Window Functions', insertText: 'RANK() OVER (${1:ORDER BY column})', syntax: "RANK() OVER (...)", doc: 'Rank with gaps for ties.', example: "SELECT score, RANK() OVER (ORDER BY score DESC) FROM tests;", exampleResult: "100: 1, 95: 2, 95: 2, 90: 4" },
    { name: 'DENSE_RANK', category: 'Window Functions', insertText: 'DENSE_RANK() OVER (${1:ORDER BY column})', syntax: "DENSE_RANK() OVER (...)", doc: 'Rank without gaps for ties.', example: "SELECT score, DENSE_RANK() OVER (ORDER BY score DESC) FROM tests;", exampleResult: "100: 1, 95: 2, 95: 2, 90: 3" },
    { name: 'NTILE', category: 'Window Functions', insertText: 'NTILE(${1:n}) OVER (${2:ORDER BY column})', syntax: "NTILE(n) OVER (...)", doc: 'Divides rows into n roughly equal buckets.', example: "SELECT score, NTILE(4) OVER (ORDER BY score) FROM tests;", exampleResult: "Binned rows from 1 to 4" },
    { name: 'LAG', category: 'Window Functions', insertText: 'LAG(${1:column}, ${2:1}) OVER (${3:ORDER BY column})', syntax: "LAG(column, offset) OVER (...)", doc: 'Returns value from previous row.', example: "SELECT score, LAG(score, 1) OVER (ORDER BY id) FROM tests;", exampleResult: "Returns score from previous test record" },
    { name: 'LEAD', category: 'Window Functions', insertText: 'LEAD(${1:column}, ${2:1}) OVER (${3:ORDER BY column})', syntax: "LEAD(column, offset) OVER (...)", doc: 'Returns value from next row.', example: "SELECT score, LEAD(score, 1) OVER (ORDER BY id) FROM tests;", exampleResult: "Returns score from next test record" },
    { name: 'FIRST_VALUE', category: 'Window Functions', insertText: 'FIRST_VALUE(${1:column}) OVER (${2:ORDER BY column})', syntax: "FIRST_VALUE(column) OVER (...)", doc: 'Returns the first value in the window frame.', example: "SELECT FIRST_VALUE(score) OVER (ORDER BY id) FROM tests;", exampleResult: "First score in partitions" },
    { name: 'LAST_VALUE', category: 'Window Functions', insertText: 'LAST_VALUE(${1:column}) OVER (${2:ORDER BY column})', syntax: "LAST_VALUE(column) OVER (...)", doc: 'Returns the last value in the window frame.', example: "SELECT LAST_VALUE(score) OVER (ORDER BY id) FROM tests;", exampleResult: "Last score in partitions" },
    { name: 'NTH_VALUE', category: 'Window Functions', insertText: 'NTH_VALUE(${1:column}, ${2:n}) OVER (${3:ORDER BY column})', syntax: "NTH_VALUE(column, n) OVER (...)", doc: 'Returns the n-th value in the window frame.', example: "SELECT NTH_VALUE(score, 2) OVER (ORDER BY id) FROM tests;", exampleResult: "Second score in partitions" },

    // ── JSON Functions ──
    { name: 'JSON_BUILD_OBJECT', category: 'JSON Functions', insertText: "JSON_BUILD_OBJECT(${1:'key'}, ${2:value})", syntax: "JSON_BUILD_OBJECT(key, value, ...)", doc: 'Builds a JSON object from key/value pairs.', example: "SELECT JSON_BUILD_OBJECT('id', 1, 'name', 'Alice');", exampleResult: "'{\"id\" : 1, \"name\" : \"Alice\"}'" },
    { name: 'JSON_AGG', category: 'JSON Functions', insertText: 'JSON_AGG(${1:column})', syntax: "JSON_AGG(column)", doc: 'Aggregates values into a JSON array.', example: "SELECT JSON_AGG(name) FROM users;", exampleResult: "'[\"Alice\", \"Bob\", \"Charlie\"]'" },
    { name: 'JSONB_PRETTY', category: 'JSON Functions', insertText: 'JSONB_PRETTY(${1:jsonb})', syntax: "JSONB_PRETTY(jsonb)", doc: 'Pretty-prints JSONB value.', example: "SELECT JSONB_PRETTY('{\"a\":1}'::jsonb);", exampleResult: "'{\n    \"a\": 1\n}'" },

    // ── Type Casting ──
    { name: 'CAST', category: 'Type Casting', insertText: 'CAST(${1:value} AS ${2:type})', syntax: "CAST(value AS type)", doc: 'Converts a value to a specified data type.', example: "SELECT CAST('123' AS INTEGER);", exampleResult: "123" },

    // ── Views & Materialized Views ──
    { name: 'CREATE VIEW', category: 'Views & Materialized Views', insertText: 'CREATE VIEW ${1:view_name} AS\n${2:SELECT * FROM table_name};', syntax: "CREATE VIEW view_name AS SELECT ...", doc: 'Creates a virtual table based on a query. Does not store data — re-runs the query each time.', example: "CREATE VIEW active_users AS\nSELECT * FROM users WHERE active = true;", exampleResult: "CREATE VIEW" },
    { name: 'CREATE OR REPLACE VIEW', category: 'Views & Materialized Views', insertText: 'CREATE OR REPLACE VIEW ${1:view_name} AS\n${2:SELECT * FROM table_name};', syntax: "CREATE OR REPLACE VIEW view_name AS SELECT ...", doc: 'Creates or replaces an existing view. Safer than DROP + CREATE — preserves dependent objects.', example: "CREATE OR REPLACE VIEW active_users AS\nSELECT id, name FROM users WHERE active = true;", exampleResult: "CREATE VIEW" },
    { name: 'CREATE MATERIALIZED VIEW', category: 'Views & Materialized Views', insertText: 'CREATE MATERIALIZED VIEW ${1:view_name} AS\n${2:SELECT * FROM table_name};', syntax: "CREATE MATERIALIZED VIEW view_name AS SELECT ...", doc: 'Creates a view that stores query results physically. Must be refreshed manually to get new data.', example: "CREATE MATERIALIZED VIEW monthly_stats AS\nSELECT date_trunc('month', created_at) AS month, COUNT(*)\nFROM orders GROUP BY 1;", exampleResult: "SELECT 0 (materialized view created)" },
    { name: 'CREATE MATERIALIZED VIEW IF NOT EXISTS', category: 'Views & Materialized Views', insertText: 'CREATE MATERIALIZED VIEW IF NOT EXISTS ${1:view_name} AS\n${2:SELECT * FROM table_name};', syntax: "CREATE MATERIALIZED VIEW IF NOT EXISTS view_name AS ...", doc: 'Creates materialized view only if it doesn\'t already exist. Avoids errors on re-run.', example: "CREATE MATERIALIZED VIEW IF NOT EXISTS monthly_stats AS\nSELECT id FROM orders;", exampleResult: "SELECT 0" },
    { name: 'REFRESH MATERIALIZED VIEW', category: 'Views & Materialized Views', insertText: 'REFRESH MATERIALIZED VIEW ${1:view_name};', syntax: "REFRESH MATERIALIZED VIEW view_name", doc: 'Re-runs the materialized view query and updates stored data. Locks the view during refresh.', example: "REFRESH MATERIALIZED VIEW monthly_stats;", exampleResult: "REFRESH MATERIALIZED VIEW" },
    { name: 'REFRESH MATERIALIZED VIEW CONCURRENTLY', category: 'Views & Materialized Views', insertText: 'REFRESH MATERIALIZED VIEW CONCURRENTLY ${1:view_name};', syntax: "REFRESH MATERIALIZED VIEW CONCURRENTLY view_name", doc: 'Refreshes without locking reads. Requires a UNIQUE index on the materialized view.', example: "-- Requires a UNIQUE index!\nCREATE UNIQUE INDEX ON monthly_stats (month);\nREFRESH MATERIALIZED VIEW CONCURRENTLY monthly_stats;", exampleResult: "REFRESH MATERIALIZED VIEW" },
    { name: 'DROP VIEW', category: 'Views & Materialized Views', insertText: 'DROP VIEW IF EXISTS ${1:view_name};', syntax: "DROP VIEW [IF EXISTS] view_name [CASCADE]", doc: 'Removes a view. Use CASCADE to also drop dependent objects.', example: "DROP VIEW IF EXISTS active_users CASCADE;", exampleResult: "DROP VIEW" },
    { name: 'DROP MATERIALIZED VIEW', category: 'Views & Materialized Views', insertText: 'DROP MATERIALIZED VIEW IF EXISTS ${1:view_name};', syntax: "DROP MATERIALIZED VIEW [IF EXISTS] view_name [CASCADE]", doc: 'Removes a materialized view and its stored data.', example: "DROP MATERIALIZED VIEW IF EXISTS monthly_stats;", exampleResult: "DROP MATERIALIZED VIEW" },

    // ── Utility ──
    { name: 'GENERATE_SERIES', category: 'Utility', insertText: 'GENERATE_SERIES(${1:start}, ${2:stop}, ${3:step})', syntax: "GENERATE_SERIES(start, stop, step)", doc: 'Generates a series of values.', example: "SELECT * FROM GENERATE_SERIES(1, 3);", exampleResult: "1\n2\n3" },
    { name: 'UNNEST', category: 'Utility', insertText: 'UNNEST(${1:array})', syntax: "UNNEST(array)", doc: 'Expands array elements into individual rows.', example: "SELECT * FROM UNNEST(ARRAY[1, 2]);", exampleResult: "1\n2" },
    { name: 'EXISTS', category: 'Utility', insertText: 'EXISTS (${1:subquery})', syntax: "EXISTS(subquery)", doc: 'Returns TRUE if the subquery returns any rows.', example: "SELECT EXISTS (SELECT 1 FROM users WHERE id = 1);", exampleResult: "true" },

    // ── Data Types ──
    { name: 'INTEGER', category: 'Data Types', insertText: 'INTEGER', syntax: 'INTEGER', doc: 'Signed 4-byte integer (range: -2147483648 to +2147483647).', example: "SELECT 42::INTEGER;", exampleResult: "42" },
    { name: 'INT', category: 'Data Types', insertText: 'INT', syntax: 'INT', doc: 'Alias for INTEGER.', example: "SELECT 42::INT;", exampleResult: "42" },
    { name: 'BIGINT', category: 'Data Types', insertText: 'BIGINT', syntax: 'BIGINT', doc: 'Signed 8-byte integer (range: -9223372036854775808 to +9223372036854775807).', example: "SELECT 9223372036854775807::BIGINT;", exampleResult: "9223372036854775807" },
    { name: 'SMALLINT', category: 'Data Types', insertText: 'SMALLINT', syntax: 'SMALLINT', doc: 'Signed 2-byte integer (range: -32768 to +32767).', example: "SELECT 100::SMALLINT;", exampleResult: "100" },
    { name: 'VARCHAR', category: 'Data Types', insertText: 'VARCHAR(${1:length})', syntax: 'VARCHAR(n)', doc: 'Variable-length character string with limit n.', example: "SELECT 'hello'::VARCHAR(10);", exampleResult: "'hello'" },
    { name: 'TEXT', category: 'Data Types', insertText: 'TEXT', syntax: 'TEXT', doc: 'Variable-length character string of unlimited length.', example: "SELECT 'a very long text'::TEXT;", exampleResult: "'a very long text'" },
    { name: 'DATE', category: 'Data Types', insertText: 'DATE', syntax: 'DATE', doc: 'Calendar date (year, month, day) without time of day.', example: "SELECT '2026-05-21'::DATE;", exampleResult: "'2026-05-21'" },
    { name: 'TIMESTAMP', category: 'Data Types', insertText: 'TIMESTAMP', syntax: 'TIMESTAMP', doc: 'Date and time (no time zone).', example: "SELECT '2026-05-21 14:00:00'::TIMESTAMP;", exampleResult: "'2026-05-21 14:00:00'" },
    { name: 'TIMESTAMP WITHOUT TIME ZONE', category: 'Data Types', insertText: 'TIMESTAMP WITHOUT TIME ZONE', syntax: 'TIMESTAMP WITHOUT TIME ZONE', doc: 'Date and time without time zone.', example: "SELECT '2026-05-21 14:00:00'::TIMESTAMP WITHOUT TIME ZONE;", exampleResult: "'2026-05-21 14:00:00'" },
    { name: 'TIMESTAMPTZ', category: 'Data Types', insertText: 'TIMESTAMPTZ', syntax: 'TIMESTAMPTZ', doc: 'Date and time, with time zone.', example: "SELECT '2026-05-21 14:00:00+05'::TIMESTAMPTZ;", exampleResult: "'2026-05-21 14:00:00+05'" },
    { name: 'TIMESTAMP WITH TIME ZONE', category: 'Data Types', insertText: 'TIMESTAMP WITH TIME ZONE', syntax: 'TIMESTAMP WITH TIME ZONE', doc: 'Date and time with time zone.', example: "SELECT '2026-05-21 14:00:00+05'::TIMESTAMP WITH TIME ZONE;", exampleResult: "'2026-05-21 14:00:00+05'" },
    { name: 'BOOLEAN', category: 'Data Types', insertText: 'BOOLEAN', syntax: 'BOOLEAN', doc: 'Logical boolean (true/false/null).', example: "SELECT 'true'::BOOLEAN;", exampleResult: "true" },
    { name: 'BOOL', category: 'Data Types', insertText: 'BOOL', syntax: 'BOOL', doc: 'Alias for BOOLEAN.', example: "SELECT 'false'::BOOL;", exampleResult: "false" },
    { name: 'JSONB', category: 'Data Types', insertText: 'JSONB', syntax: 'JSONB', doc: 'Binary JSON data (decomposed, indexable).', example: "SELECT '{\"a\": 1}'::JSONB;", exampleResult: "'{\"a\": 1}'::jsonb" },
    { name: 'JSON', category: 'Data Types', insertText: 'JSON', syntax: 'JSON', doc: 'Textual JSON data (preserves exact format).', example: "SELECT '{\"a\": 1}'::JSON;", exampleResult: "'{\"a\": 1}'::json" },
    { name: 'NUMERIC', category: 'Data Types', insertText: 'NUMERIC(${1:precision}, ${2:scale})', syntax: 'NUMERIC(precision, scale)', doc: 'Exact numeric of selectable precision.', example: "SELECT 12.345::NUMERIC(5, 3);", exampleResult: "12.345" },
    { name: 'DECIMAL', category: 'Data Types', insertText: 'DECIMAL(${1:precision}, ${2:scale})', syntax: 'DECIMAL(precision, scale)', doc: 'Alias for NUMERIC.', example: "SELECT 12.345::DECIMAL(5, 3);", exampleResult: "12.345" },
    { name: 'REAL', category: 'Data Types', insertText: 'REAL', syntax: 'REAL', doc: 'Single precision floating-point number (4 bytes).', example: "SELECT 3.14::REAL;", exampleResult: "3.14" },
    { name: 'DOUBLE PRECISION', category: 'Data Types', insertText: 'DOUBLE PRECISION', syntax: 'DOUBLE PRECISION', doc: 'Double precision floating-point number (8 bytes).', example: "SELECT 3.14159265::DOUBLE PRECISION;", exampleResult: "3.14159265" },
    { name: 'UUID', category: 'Data Types', insertText: 'UUID', syntax: 'UUID', doc: 'Universally Unique Identifier (16 bytes).', example: "SELECT 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::UUID;", exampleResult: "'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'" },
    { name: 'BYTEA', category: 'Data Types', insertText: 'BYTEA', syntax: 'BYTEA', doc: 'Binary data ("byte array").', example: "SELECT '\\xDEADBEEF'::BYTEA;", exampleResult: "'\\xdeadbeef'" },
    { name: 'INTERVAL', category: 'Data Types', insertText: "INTERVAL ${1:'1 day'}", syntax: 'INTERVAL', doc: 'Time span.', example: "SELECT '1 day'::INTERVAL;", exampleResult: "'1 day'" },
    { name: 'TIME', category: 'Data Types', insertText: 'TIME', syntax: 'TIME', doc: 'Time of day (no date, no time zone).', example: "SELECT '12:00:00'::TIME;", exampleResult: "'12:00:00'" },
    { name: 'TIME WITHOUT TIME ZONE', category: 'Data Types', insertText: 'TIME WITHOUT TIME ZONE', syntax: 'TIME WITHOUT TIME ZONE', doc: 'Time of day without time zone.', example: "SELECT '12:00:00'::TIME WITHOUT TIME ZONE;", exampleResult: "'12:00:00'" },
    { name: 'TIMETZ', category: 'Data Types', insertText: 'TIMETZ', syntax: 'TIMETZ', doc: 'Time of day, with time zone.', example: "SELECT '12:00:00+05'::TIMETZ;", exampleResult: "'12:00:00+05'" },
    { name: 'TIME WITH TIME ZONE', category: 'Data Types', insertText: 'TIME WITH TIME ZONE', syntax: 'TIME WITH TIME ZONE', doc: 'Time of day with time zone.', example: "SELECT '12:00:00+05'::TIME WITH TIME ZONE;", exampleResult: "'12:00:00+05'" },

    // ── Joins & CTEs ──
    { name: 'WITH', category: 'Joins & CTEs', insertText: 'WITH ${1:cte_name} AS (\n  ${2:SELECT * FROM table_name}\n)\nSELECT * FROM ${1:cte_name};', syntax: "WITH cte_name AS (...) SELECT ...", doc: 'Common Table Expression (CTE): Defines a temporary result set for the duration of the query.', example: "WITH active_users AS (\n  SELECT id, name FROM users WHERE active = true\n)\nSELECT COUNT(*) FROM active_users;", exampleResult: "5" },
    { name: 'JOIN / LEFT JOIN', category: 'Joins & CTEs', insertText: 'JOIN ${1:table_name} ON ${2:condition}', syntax: "SELECT * FROM t1 [LEFT/RIGHT/INNER] JOIN t2 ON t1.id = t2.id", doc: 'Combines columns from two tables based on matching column values.', example: "SELECT u.name, o.total FROM users u\nLEFT JOIN orders o ON u.id = o.user_id;", exampleResult: "Alice: 150.00, Bob: NULL" },
    { name: 'LATERAL JOIN', category: 'Joins & CTEs', insertText: 'CROSS JOIN LATERAL (${1:subquery}) ${2:alias}', syntax: "SELECT ... FROM t1 CROSS JOIN LATERAL (SELECT ...) t2", doc: 'Allows a subquery in the FROM clause to reference columns from preceding FROM tables (similar to a foreach loop).', example: "SELECT u.name, o.id FROM users u\nCROSS JOIN LATERAL (SELECT id FROM orders WHERE user_id = u.id LIMIT 1) o;", exampleResult: "Alice: Order #1" },

    // ── JSON extraction ──
    { name: '->', category: 'JSON Functions', insertText: "-> '${1:key}'", syntax: "jsonb -> 'key' / jsonb -> index", doc: 'Extracts a JSON object field or array element as a JSONB object.', example: "SELECT '{\"name\": \"Alice\", \"roles\": [\"admin\"]}'::JSONB -> 'roles';", exampleResult: "'[\"admin\"]'::jsonb" },
    { name: '->>', category: 'JSON Functions', insertText: "->> '${1:key}'", syntax: "jsonb ->> 'key' / jsonb ->> index", doc: 'Extracts a JSON object field or array element as a text string.', example: "SELECT '{\"name\": \"Alice\"}'::JSONB ->> 'name';", exampleResult: "'Alice'" },

    // ── String Pattern Matching & Arrays ──
    { name: 'LIKE', category: 'String Functions', insertText: "LIKE '${1:%pattern%}'", syntax: "string LIKE pattern", doc: 'Matches string against a case-sensitive wildcard pattern. % matches any sequence of characters, _ matches a single character.', example: "SELECT 'Thomas' LIKE 'tho%';", exampleResult: "false" },
    { name: 'ILIKE', category: 'String Functions', insertText: "ILIKE '${1:%pattern%}'", syntax: "string ILIKE pattern", doc: 'Matches string against a case-insensitive wildcard pattern. % matches any sequence of characters, _ matches a single character. (PostgreSQL-specific).', example: "SELECT 'Thomas' ILIKE 'tho%';", exampleResult: "true" },
    { name: 'STRING_TO_ARRAY', category: 'String Functions', insertText: "STRING_TO_ARRAY(${1:string}, ${2:delimiter})", syntax: "STRING_TO_ARRAY(string, delimiter [, null_string])", doc: 'Splits a string into a text array of elements using a delimiter.', example: "SELECT STRING_TO_ARRAY('a,b,c', ',');", exampleResult: "ARRAY['a', 'b', 'c']" },
    { name: 'ARRAY_TO_STRING', category: 'String Functions', insertText: "ARRAY_TO_STRING(${1:array}, ${2:delimiter})", syntax: "ARRAY_TO_STRING(array, delimiter [, null_string])", doc: 'Concatenates array elements into a string using a delimiter.', example: "SELECT ARRAY_TO_STRING(ARRAY['a', 'b', 'c'], ',');", exampleResult: "'a,b,c'" },

    // ── Keywords & Clauses ──
    { name: 'DISTINCT', category: 'Keywords & Clauses', insertText: 'DISTINCT ${1:column}', syntax: 'SELECT DISTINCT column1, column2 FROM table_name;', doc: 'Removes duplicate rows from the result set, keeping only unique rows.', example: 'SELECT DISTINCT department FROM employees;', exampleResult: "Engineering\nSales\nMarketing" },
    { name: 'DISTINCT ON', category: 'Keywords & Clauses', insertText: 'DISTINCT ON (${1:expression}) ${2:column}', syntax: 'SELECT DISTINCT ON (expression1, ...) column1, ... FROM table_name ORDER BY expression1, ...;', doc: 'Keeps only the first row of each set of rows where the given expressions evaluate to equal. Usually combined with ORDER BY to determine which row is kept.', example: 'SELECT DISTINCT ON (location) location, name, salary FROM employees ORDER BY location, salary DESC;', exampleResult: "location | name  | salary\n---------+-------+-------\nNY       | Alice | 120000\nSF       | Bob   | 150000" }
];

export const DUCKDB_FUNCTIONS: SqlFunctionDef[] = [
    // ── Input/Output Functions ──
    { name: 'read_csv_auto', category: 'Input/Output', insertText: "read_csv_auto('${1:path/to/file.csv}')", syntax: "read_csv_auto('path')", doc: 'Automatically infers schema and reads a CSV file.', example: "SELECT * FROM read_csv_auto('data.csv');", exampleResult: "Table data" },
    { name: 'read_parquet', category: 'Input/Output', insertText: "read_parquet('${1:path/to/file.parquet}')", syntax: "read_parquet('path')", doc: 'Reads a Parquet file.', example: "SELECT * FROM read_parquet('data.parquet');", exampleResult: "Table data" },
    { name: 'read_json_auto', category: 'Input/Output', insertText: "read_json_auto('${1:path/to/file.json}')", syntax: "read_json_auto('path')", doc: 'Automatically infers schema and reads a JSON file.', example: "SELECT * FROM read_json_auto('data.json');", exampleResult: "Table data" },
    { name: 'st_read', category: 'Input/Output', insertText: "st_read('${1:path/to/file.xlsx}', layer='${2:Sheet1}')", syntax: "st_read('path/to/file.xlsx', layer='sheet_name')", doc: 'Reads Excel (XLSX) or spatial files directly.', example: "SELECT * FROM st_read('data.xlsx', layer='Sheet1');", exampleResult: "Table data" },
    
    // ── String Functions ──
    { name: 'CONCAT', category: 'String Functions', insertText: "CONCAT(${1:str1}, ${2:str2})", syntax: "CONCAT('A', 'B')", doc: 'Concatenates two or more strings.', example: "SELECT CONCAT('Hello', ' ', 'World');", exampleResult: "'Hello World'" },
    { name: 'LENGTH', category: 'String Functions', insertText: 'LENGTH(${1:string})', syntax: "LENGTH(string)", doc: 'Returns the number of characters in a string.', example: "SELECT LENGTH('Hello');", exampleResult: "5" },
    { name: 'LOWER', category: 'String Functions', insertText: 'LOWER(${1:string})', syntax: "LOWER(string)", doc: 'Converts string to lower case.', example: "SELECT LOWER('HELLO');", exampleResult: "'hello'" },
    { name: 'UPPER', category: 'String Functions', insertText: 'UPPER(${1:string})', syntax: "UPPER(string)", doc: 'Converts string to upper case.', example: "SELECT UPPER('hello');", exampleResult: "'HELLO'" },
    { name: 'REGEXP_EXTRACT', category: 'String Functions', insertText: "REGEXP_EXTRACT(${1:string}, ${2:pattern})", syntax: "REGEXP_EXTRACT(string, pattern)", doc: 'Extracts the first substring matching a regular expression.', example: "SELECT REGEXP_EXTRACT('abc123def', '[0-9]+');", exampleResult: "'123'" },

    // ── Numeric Functions ──
    { name: 'ABS', category: 'Numeric Functions', insertText: 'ABS(${1:value})', syntax: "ABS(numeric)", doc: 'Absolute value.', example: "SELECT ABS(-17.4);", exampleResult: "17.4" },
    { name: 'ROUND', category: 'Numeric Functions', insertText: 'ROUND(${1:value}, ${2:decimals})', syntax: "ROUND(numeric, decimals)", doc: 'Rounds to given decimal places.', example: "SELECT ROUND(42.4382, 2);", exampleResult: "42.44" },
    { name: 'RANDOM', category: 'Numeric Functions', insertText: 'RANDOM()', syntax: "RANDOM()", doc: 'Returns a random value between 0.0 and 1.0.', example: "SELECT RANDOM();", exampleResult: "0.3571... (random float between 0 and 1)" },

    // ── Date/Time Functions ──
    { name: 'NOW', category: 'Date/Time Functions', insertText: 'NOW()', syntax: "NOW()", doc: 'Returns the current date and time.', example: "SELECT NOW();", exampleResult: "2026-05-25 15:00:31.123+05" },
    { name: 'CURRENT_DATE', category: 'Date/Time Functions', insertText: 'CURRENT_DATE', syntax: "CURRENT_DATE", doc: 'Returns the current date.', example: "SELECT CURRENT_DATE;", exampleResult: "2026-05-25" },
    { name: 'DATE_TRUNC', category: 'Date/Time Functions', insertText: "DATE_TRUNC('${1:month}', ${2:column})", syntax: "DATE_TRUNC('month', timestamp)", doc: 'Truncates timestamp to specified precision.', example: "SELECT DATE_TRUNC('month', TIMESTAMP '2026-05-21 14:30:00');", exampleResult: "2026-05-01 00:00:00" },
    { name: 'EPOCH_MS', category: 'Date/Time Functions', insertText: 'EPOCH_MS(${1:ms})', syntax: "EPOCH_MS(ms)", doc: 'Converts milliseconds since epoch to timestamp.', example: "SELECT EPOCH_MS(1685000000000);", exampleResult: "2023-05-25 07:33:20" },

    // ── List/Array Functions ──
    { name: 'LIST_FILTER', category: 'List/Array Functions', insertText: "LIST_FILTER(${1:list}, ${2:x -> x > 0})", syntax: "LIST_FILTER(list, lambda)", doc: 'Filters elements of a list according to a lambda function.', example: "SELECT LIST_FILTER([1, 2, 3], x -> x > 1);", exampleResult: "[2, 3]" },
    { name: 'LIST_TRANSFORM', category: 'List/Array Functions', insertText: "LIST_TRANSFORM(${1:list}, ${2:x -> x * 2})", syntax: "LIST_TRANSFORM(list, lambda)", doc: 'Applies a lambda function to all elements of a list.', example: "SELECT LIST_TRANSFORM([1, 2, 3], x -> x * 2);", exampleResult: "[2, 4, 6]" },
    { name: 'UNNEST', category: 'List/Array Functions', insertText: 'UNNEST(${1:list})', syntax: "UNNEST(list)", doc: 'Expands array elements into individual rows.', example: "SELECT * FROM UNNEST([1, 2]);", exampleResult: "1\n2" },

    // ── Aggregations ──
    { name: 'COUNT', category: 'Aggregations', insertText: 'COUNT(${1:*})', syntax: "COUNT(*)", doc: 'Returns the number of input rows.', example: "SELECT COUNT(*) FROM users;", exampleResult: "5 (if 5 rows match)" },
    { name: 'SUM', category: 'Aggregations', insertText: 'SUM(${1:column})', syntax: "SUM(column)", doc: 'Returns the sum of all input values.', example: "SELECT SUM(salary) FROM employees;", exampleResult: "500000" },
    { name: 'AVG', category: 'Aggregations', insertText: 'AVG(${1:column})', syntax: "AVG(column)", doc: 'Returns the average of all input values.', example: "SELECT AVG(age) FROM users;", exampleResult: "34.5" },
    { name: 'STRING_AGG', category: 'Aggregations', insertText: "STRING_AGG(${1:column}, ${2:', '})", syntax: "STRING_AGG(column, ', ')", doc: 'Concatenates values into a string with delimiter.', example: "SELECT STRING_AGG(name, ', ') FROM users;", exampleResult: "'Alice, Bob, Charlie'" },
    { name: 'LIST', category: 'Aggregations', insertText: 'LIST(${1:column})', syntax: "LIST(column)", doc: 'Collects values into a list (DuckDB alias for array_agg).', example: "SELECT LIST(id) FROM users;", exampleResult: "[1, 2, 3]" },

    // ── Window Functions ──
    { name: 'ROW_NUMBER', category: 'Window Functions', insertText: 'ROW_NUMBER() OVER (${1:ORDER BY column})', syntax: "ROW_NUMBER() OVER (...)", doc: 'Sequential row number within partition.', example: "SELECT name, ROW_NUMBER() OVER (ORDER BY name) FROM users;", exampleResult: "Alice: 1, Bob: 2, Charlie: 3" },
    { name: 'RANK', category: 'Window Functions', insertText: 'RANK() OVER (${1:ORDER BY column})', syntax: "RANK() OVER (...)", doc: 'Rank with gaps for ties.', example: "SELECT score, RANK() OVER (ORDER BY score DESC) FROM tests;", exampleResult: "100: 1, 95: 2, 95: 2, 90: 4" },
    
    // ── DuckDB Utility ──
    { name: 'INSTALL', category: 'Utility', insertText: "INSTALL ${1:spatial};", syntax: "INSTALL extension_name", doc: 'Downloads and installs a DuckDB extension.', example: "INSTALL spatial;", exampleResult: "Extension installed" },
    { name: 'LOAD', category: 'Utility', insertText: "LOAD ${1:spatial};", syntax: "LOAD extension_name", doc: 'Loads a previously installed DuckDB extension.', example: "LOAD spatial;", exampleResult: "Extension loaded" }
];

export function getSqlFunctions(dialect: 'postgresql' | 'duckdb' = 'postgresql'): SqlFunctionDef[] {
    if (dialect === 'duckdb') {
        return DUCKDB_FUNCTIONS;
    }
    return POSTGRESQL_FUNCTIONS;
}

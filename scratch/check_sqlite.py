import sqlite3

db_path = "/Users/didi/Desktop/personal/projects/sql_notebook_web/backend/connections.db"

try:
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    
    print("--- Listing tables in connections.db ---")
    cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
    tables = cur.fetchall()
    print("Tables:", tables)
    
    for table_tuple in tables:
        table = table_tuple[0]
        print(f"\n--- Content of table {table} ---")
        cur.execute(f"SELECT * FROM {table}")
        print("Rows:")
        for r in cur.fetchall():
            print(r)
            
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

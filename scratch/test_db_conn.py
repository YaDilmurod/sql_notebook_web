import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"
print("Attempting to connect with psycopg2...")
try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("\n--- Testing table count ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.expenses_goods")
    print("Total rows in expenses_goods:", cur.fetchone()[0])
    
    print("\n--- Testing distinct protocol ids ---")
    cur.execute("SELECT DISTINCT exec_protocol_id FROM akfa_medline.expenses_goods WHERE exec_protocol_id IS NOT NULL LIMIT 10")
    print("Sample exec_protocol_ids:", cur.fetchall())
    
    print("\n--- Testing specific protocol ID 23692 ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.expenses_goods WHERE exec_protocol_id = 23692")
    print("Rows with exec_protocol_id = 23692:", cur.fetchone()[0])
    
    cur.close()
    conn.close()
except Exception as e:
    print("Failed with error:", e)

import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

def get_columns(cur, table_name):
    cur.execute(f"SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'akfa_medline' AND table_name = '{table_name}'")
    return cur.fetchall()

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Columns of exec_protocols ---")
    print(get_columns(cur, "exec_protocols"))
    
    print("\n--- Columns of amb_services ---")
    print(get_columns(cur, "amb_services"))
    
    print("\n--- Columns of expenses_goods ---")
    print(get_columns(cur, "expenses_goods"))
    
    print("\n--- Check exec_protocols for 23692 ---")
    cur.execute("SELECT * FROM akfa_medline.exec_protocols WHERE exec_protocol_id = 23692")
    row = cur.fetchone()
    print("exec_protocol row:", row)
    
    print("\n--- Check amb_services for 23692 (first 5 rows) ---")
    cur.execute("SELECT * FROM akfa_medline.amb_services WHERE exec_protocol_id = 23692 LIMIT 5")
    for r in cur.fetchall():
        print(r)
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

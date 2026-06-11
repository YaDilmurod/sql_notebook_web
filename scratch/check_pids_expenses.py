import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    for pid in [19918, 19928, 23692]:
        cur.execute("SELECT COUNT(*) FROM akfa_medline.expenses_goods WHERE exec_protocol_id = %s", (pid,))
        count = cur.fetchone()[0]
        print(f"exec_protocol_id = {pid} in expenses_goods: {count} rows")
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

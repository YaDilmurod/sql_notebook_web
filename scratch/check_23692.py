import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Exec protocol IDs in 2026 ---")
    cur.execute("SELECT DISTINCT exec_protocol_id FROM akfa_medline.expenses_goods WHERE EXTRACT(YEAR FROM docum_date) = 2026")
    print("Protocol IDs:", cur.fetchall())
    
    print("\n--- Any records with exec_protocol_id IS NULL in 2026? ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.expenses_goods WHERE EXTRACT(YEAR FROM docum_date) = 2026 AND exec_protocol_id IS NULL")
    print("NULL protocol count:", cur.fetchone()[0])
    
    print("\n--- Distinct years for exec_protocol_id = 23692 ---")
    cur.execute("SELECT DISTINCT EXTRACT(YEAR FROM docum_date) FROM akfa_medline.expenses_goods WHERE exec_protocol_id = 23692")
    print("Years for 23692:", cur.fetchall())
    
    print("\n--- Check total count for exec_protocol_id = 23692 overall ---")
    cur.execute("SELECT COUNT(*) FROM akfa_medline.expenses_goods WHERE exec_protocol_id = 23692")
    print("Total count for 23692:", cur.fetchone()[0])

    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching akfa_medline.payments for exec_protocol_id ---")
    cur.execute("SELECT DISTINCT patient_id, visit_id, exec_protocol_id, invoice_numb FROM akfa_medline.payments WHERE exec_protocol_id IS NOT NULL LIMIT 20")
    for row in cur.fetchall():
        print(row)
        
    print("\n--- Check count of distinct exec_protocol_ids in payments ---")
    cur.execute("SELECT COUNT(DISTINCT exec_protocol_id) FROM akfa_medline.payments")
    print("Distinct exec_protocol_ids in payments:", cur.fetchone()[0])
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- 2026 records in expenses_goods (first 10 rows) ---")
    cur.execute("""
        SELECT docum_date, material_name, qty_units, price, amount, exec_protocol_id, patient_id 
        FROM akfa_medline.expenses_goods 
        WHERE EXTRACT(YEAR FROM docum_date) = 2026 
        LIMIT 10
    """)
    for row in cur.fetchall():
        print(row)
        
    print("\n--- Summary of patient_ids in expenses_goods for 2026 ---")
    cur.execute("""
        SELECT patient_id, COUNT(*) 
        FROM akfa_medline.expenses_goods 
        WHERE EXTRACT(YEAR FROM docum_date) = 2026 
        GROUP BY patient_id
    """)
    print(cur.fetchall())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

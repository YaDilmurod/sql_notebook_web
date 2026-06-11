import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching expenses_goods for patient_id = 244415 ---")
    cur.execute("SELECT docum_date, material_name, qty_units, price, amount, exec_protocol_id FROM akfa_medline.expenses_goods WHERE patient_id = 244415")
    rows = cur.fetchall()
    print(f"Found {len(rows)} rows for patient_id = 244415 in expenses_goods:")
    for row in rows[:10]:
        print(row)
        
    print("\n--- Listing distinct exec_protocol_ids for patient_id = 244415 in expenses_goods ---")
    cur.execute("SELECT DISTINCT exec_protocol_id FROM akfa_medline.expenses_goods WHERE patient_id = 244415")
    print("Distinct protocol IDs:", cur.fetchall())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

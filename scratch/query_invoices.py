import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching in payments for invoice_numb ---")
    cur.execute("SELECT patient_id, visit_id, exec_protocol_id, invoice_numb, invoice_sum FROM akfa_medline.payments WHERE invoice_numb IN ('MH_Inv_2049/26', 'MH_Inv_940/26')")
    rows = cur.fetchall()
    print("Payments rows:", rows)
    
    print("\n--- Searching in payments for invoice_numb LIKE '%2049/26%' or '%940/26%' ---")
    cur.execute("SELECT patient_id, visit_id, exec_protocol_id, invoice_numb, invoice_sum FROM akfa_medline.payments WHERE invoice_numb LIKE '%2049/26%' OR invoice_numb LIKE '%940/26%'")
    rows_like = cur.fetchall()
    print("Payments rows LIKE:", rows_like)
    
    print("\n--- Searching in mart_services for exec_protocol_id in year 2026 ---")
    cur.execute("SELECT exec_protocol_id, clinic_card_id, service_name, quantity, date_start_origin FROM akfa_medline.mart_services WHERE EXTRACT(YEAR FROM date_start_origin) = 2026 LIMIT 5")
    print("mart_services 2026 rows:")
    for r in cur.fetchall():
        print(r)
        
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

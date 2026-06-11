import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching for exec_protocol_id = 23692 in payments ---")
    cur.execute("SELECT patient_id, visit_id, exec_protocol_id, invoice_numb, invoice_sum FROM akfa_medline.payments WHERE exec_protocol_id = 23692")
    rows = cur.fetchall()
    print("Rows in payments:", rows)
    
    if rows:
        patient_id = rows[0][0]
        print(f"\n--- Searching for patient_id = {patient_id} in mart_services ---")
        cur.execute("SELECT exec_protocol_id, clinic_card_id, service_name, quantity, date_start_origin FROM akfa_medline.mart_services WHERE clinic_card_id = %s LIMIT 10", (patient_id,))
        print("Sample mart_services rows:")
        for r in cur.fetchall():
            print(r)
            
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

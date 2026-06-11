import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Columns of patients ---")
    cur.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'akfa_medline' AND table_name = 'patients'")
    print(cur.fetchall())
    
    print("\n--- Searching patients for patient_id = 244415 ---")
    cur.execute("SELECT * FROM akfa_medline.patients WHERE patient_id = 244415")
    print("Patient row:", cur.fetchall())
    
    print("\n--- Searching clinic_cards for clinic_card_id = 18350 ---")
    # Wait, in amb_services, the clinic_card_id was 18350
    cur.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'akfa_medline' AND table_name = 'clinic_cards'")
    print("clinic_cards cols:", cur.fetchall())
    
    cur.execute("SELECT * FROM akfa_medline.clinic_cards WHERE clinic_card_id = 18350")
    print("clinic_cards row:", cur.fetchall())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)

import psycopg2

conn_str = "postgres://analyticuser:TYD50N8dufz(@10.7.9.41:5432/analytic_db"

try:
    conn = psycopg2.connect(conn_str)
    cur = conn.cursor()
    
    print("--- Searching patients for PINFL '30811420264025' ---")
    cur.execute("SELECT patient_id, first_name, last_name, patronymic, pinfl FROM akfa_medline.patients WHERE pinfl = '30811420264025'")
    print(cur.fetchall())
    
    print("\n--- Searching patients for name LIKE '%Садиков%Шавкат%' ---")
    cur.execute("SELECT patient_id, first_name, last_name, patronymic, pinfl FROM akfa_medline.patients WHERE last_name LIKE '%Садиков%' AND first_name LIKE '%Шавкат%'")
    print(cur.fetchall())
    
    cur.close()
    conn.close()
except Exception as e:
    print("Error:", e)
